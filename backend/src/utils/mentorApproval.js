import { operationError } from './operationError.js';

// Profiles survive role changes for booking history and later reinstatement.
export const mentorAccount = { role: 'MENTOR', deletedAt: null };
export const activeMentorAccount = { ...mentorAccount, isActive: true };

export function getMentorApprovalStatus(user) {
  if (user.role !== 'MENTOR') return null;
  if (user.mentorProfile) return user.mentorProfile.approvalStatus ?? null;
  return user.autoApproveMentorProfile ? 'APPROVED' : null;
}

export function getRoleProfileState(user) {
  const mentor = user.role === 'MENTOR' ? user.mentorProfile : null;
  return {
    mentorApprovalStatus: getMentorApprovalStatus(user),
    mentorIsVerified: Boolean(mentor?.isVerified),
    mentorProfileId: mentor?.id ?? null,
    menteeProfileId: user.role === 'MENTEE' ? user.menteeProfile?.id ?? null : null,
  };
}

// Lock the account as well as the application so a role change and a review
// cannot commit against different versions of the same user.
export async function lockMentorForReview(tx, profileId) {
  const [profile] = await tx.$queryRaw`
    SELECT p."approvalStatus"::text, p."isVerified"
    FROM "MentorProfile" p
    JOIN "User" u ON u.id = p."userId"
    WHERE p.id = ${profileId} AND u.role = 'MENTOR' AND u."deletedAt" IS NULL AND u."isActive"
    FOR UPDATE OF u, p
  `;
  if (!profile) throw operationError(404, 'Mentor profile not found');
  return profile;
}
