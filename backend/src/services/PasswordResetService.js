import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/database.js';
import { operationError } from '../utils/operationError.js';
import notifications from './NotificationService.js';

const lifetime = 30 * 60_000;
const cooldown = 60_000;
const activeLocal = { provider: 'LOCAL', isActive: true, deletedAt: null };
const invalidLink = () => operationError(400, 'This reset link is invalid or has expired. Request a new link.');
const hashToken = token => createHash('sha256').update(token).digest('hex');

export async function requestPasswordReset(email) {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  await prisma.$transaction(async tx => {
    // Lock User first to serialize requests, password changes and account deletion.
    const [user] = await tx.$queryRaw`
      SELECT id FROM "User" WHERE email = ${email} AND provider = 'LOCAL'
        AND "isActive" AND "deletedAt" IS NULL AND password IS NOT NULL FOR UPDATE
    `;
    if (!user) return;
    const existing = await tx.passwordReset.findUnique({ where: { userId: user.id } });
    if (existing && +existing.expiresAt - lifetime + cooldown > Date.now()) return;
    const reset = { tokenHash, expiresAt: new Date(Date.now() + lifetime) };
    await tx.passwordReset.upsert({ where: { userId: user.id }, create: { userId: user.id, ...reset }, update: reset });
    await clearResetEmails(tx, email);
    const url = new URL('/auth/reset-password', process.env.FRONTEND_URL || 'http://localhost:3000');
    url.hash = token;
    await notifications.enqueue('PASSWORD_RESET', {
      dedupeKey: tokenHash,
      includeAdditional: false,
      participants: [{ email, message: {
        subject: 'Reset your PeerSupport password',
        text: `Use this link within 30 minutes to choose a new password:\n\n${url}\n\nIf you did not request a reset, you can ignore this email.`,
      } }],
    }, tx);
  });
}

function clearResetEmails(tx, email) {
  return tx.emailDelivery.deleteMany({
    where: { event: 'PASSWORD_RESET', recipient: email, status: { in: ['PENDING', 'PROCESSING'] } },
  });
}

export async function replacePassword(user, passwordHash, resetTokenHash) {
  return prisma.$transaction(async tx => {
    const [updated] = await tx.user.updateManyAndReturn({
      where: { id: user.id, ...activeLocal, password: user.password, sessionVersion: user.sessionVersion },
      data: { password: passwordHash, sessionVersion: { increment: 1 } },
      select: { sessionVersion: true },
    });
    if (!updated) throw resetTokenHash ? invalidLink() : operationError(409, 'Your password changed. Sign in again.');
    const removed = await tx.passwordReset.deleteMany({
      where: { userId: user.id, ...(resetTokenHash && { tokenHash: resetTokenHash, expiresAt: { gt: new Date() } }) },
    });
    if (resetTokenHash && !removed.count) throw invalidLink(); // Rolls back the password write.
    await clearResetEmails(tx, user.email);
    return updated;
  });
}

export async function resetPassword(token, password) {
  const tokenHash = hashToken(token);
  const reset = await prisma.passwordReset.findUnique({ where: { tokenHash }, include: { user: true } });
  const user = reset?.user;
  if (!user?.password || user.provider !== 'LOCAL' || !user.isActive || user.deletedAt || reset.expiresAt <= new Date()) {
    throw invalidLink();
  }
  await replacePassword(user, await bcrypt.hash(password, 12), tokenHash);
}
