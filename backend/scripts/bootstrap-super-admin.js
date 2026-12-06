import 'dotenv/config';
import { prisma } from '../src/config/database.js';
import { recordStaffAudit } from '../src/services/StaffAuditService.js';

const email = process.argv[2]?.trim().toLowerCase();
try {
  if (!email) throw new Error('Usage: node scripts/bootstrap-super-admin.js <existing-admin-email>');
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.isActive || user.deletedAt || (!user.password && !user.googleId) ||
      !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
    throw new Error('Choose an existing active Admin with working sign-in credentials');
  }
  await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findFirst({
      where: { role: 'SUPER_ADMIN', isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (existing?.id === user.id) return;
    if (existing) throw new Error('A Super Admin already exists. Use the admin workspace to manage roles.');
    await tx.user.update({ where: { id: user.id, role: 'ADMIN', isActive: true, deletedAt: null },
      data: { role: 'SUPER_ADMIN', isVerified: true } });
    await recordStaffAudit(tx, user.id, {
      action: 'SUPER_ADMIN_BOOTSTRAPPED', targetType: 'User', targetId: user.id,
    });
  }, { isolationLevel: 'Serializable' });
  console.log('The Super Admin account is ready.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
