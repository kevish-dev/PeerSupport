import { prisma } from '../config/database.js';
import { recordStaffAudit } from './StaffAuditService.js';

const SETTINGS_ID = 1;

export async function getMentorVerificationSettings(db = prisma) {
  const settings = await db.mentorVerificationSettings.findUnique({
    where: { id: SETTINGS_ID },
    select: { autoApproveNewMentors: true },
  });
  return settings ?? { autoApproveNewMentors: false };
}

export async function shouldAutoApproveNewMentor(role, db = prisma) {
  if (role !== 'MENTOR') return false;
  return (await getMentorVerificationSettings(db)).autoApproveNewMentors;
}

export async function updateMentorVerificationSettings(actorId, autoApproveNewMentors) {
  return prisma.$transaction(async (tx) => {
    const settings = { autoApproveNewMentors };
    await tx.mentorVerificationSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...settings },
      update: settings,
    });
    await recordStaffAudit(tx, actorId, {
      action: 'MENTOR_VERIFICATION_SETTINGS_UPDATED', targetType: 'Setting',
      targetId: 'mentor-verification', details: settings,
    });
    return settings;
  });
}
