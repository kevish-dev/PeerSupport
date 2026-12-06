export function getMentorApprovalStatus(user) {
  if (user.mentorProfile) return user.mentorProfile.approvalStatus ?? null;
  return user.role === 'MENTOR' && user.autoApproveMentorProfile ? 'APPROVED' : null;
}
