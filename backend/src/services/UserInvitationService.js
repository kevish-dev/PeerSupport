import { recordMentorOnboarding } from '../observability/posthogOnboarding.js';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/database.js';
import { operationError } from '../utils/operationError.js';
import notifications from './NotificationService.js';
import emailService from './EmailService.js';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export async function sendInvitation(tx, user) {
  const token = randomBytes(32).toString('base64url');
  const invitation = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 48 * 60 * 60_000) };
  await tx.userInvitation.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...invitation },
    update: invitation,
  });
  await tx.emailDelivery.updateMany({
    where: { event: 'ACCOUNT_INVITATION', recipient: user.email, status: 'PENDING' },
    data: { status: 'FAILED', lastError: 'Replaced by a newer invitation', payload: null },
  });
  const url = new URL('/auth/invitation', process.env.FRONTEND_URL || 'http://localhost:3000');
  // The fragment stays out of access logs and Referer headers.
  url.hash = token;
  await notifications.enqueue('ACCOUNT_INVITATION', {
    participants: [{
      email: user.email,
      message: {
        subject: 'Set up your PeerSupport account',
        text: `A PeerSupport account has been created for you. Choose your password within 48 hours:\n\n${url}`,
      },
    }],
  }, tx);
}

export async function acceptInvitation(token, password) {
  const tokenHash = hashToken(token);
  const candidate = await prisma.userInvitation.findUnique({ where: { tokenHash } });
  if (!candidate || candidate.expiresAt <= new Date()) throw operationError(400, 'This invitation is invalid or has expired');
  const passwordHash = await bcrypt.hash(password, 12);

  const activatedRole = await prisma.$transaction(async (tx) => {
    // Use the same lock order as account edits, which update User before UserInvitation.
    const [updated] = await tx.user.updateManyAndReturn({
      where: {
        id: candidate.userId, provider: 'LOCAL', password: null, isActive: true, deletedAt: null,
      },
      data: { password: passwordHash, isVerified: true },
      select: { role: true, name: true, email: true },
    });
    if (!updated) throw operationError(400, 'This invitation is invalid or has expired');
    const consumed = await tx.userInvitation.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date() } } });
    if (!consumed.count) throw operationError(400, 'This invitation is invalid or has expired');
    await emailService.sendWelcomeEmail(updated, tx);
    return updated.role;
  });
  if (activatedRole === 'MENTOR') {
    await recordMentorOnboarding(candidate.userId, 'mentor_signup_completed', { method: 'invitation' });
  }
}
