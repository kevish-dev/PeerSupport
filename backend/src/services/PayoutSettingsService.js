import { prisma } from '../config/database.js';
import { recordStaffAudit } from './StaffAuditService.js';

const SETTINGS_ID = 1;

export async function getPayoutSettings(db = prisma) {
  const settings = await db.payoutSettings.findUnique({
    where: { id: SETTINGS_ID },
    select: { autoApprovePayouts: true },
  });
  return settings ?? { autoApprovePayouts: false };
}

export async function updatePayoutSettings(actorId, autoApprovePayouts) {
  return prisma.$transaction(async (tx) => {
    const settings = { autoApprovePayouts };
    await tx.payoutSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...settings },
      update: settings,
    });
    await recordStaffAudit(tx, actorId, {
      action: 'PAYOUT_APPROVAL_SETTINGS_UPDATED',
      targetType: 'Setting',
      targetId: 'payout-approval',
      details: settings,
    });
    return settings;
  });
}
