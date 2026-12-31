import { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { getRoleProfileState } from '../utils/mentorApproval.js';
import { STAFF_ROLES } from '../utils/staffRoles.js';

// Read the account and both optional one-to-one profiles in a single snapshot.
// Only the email sign-in path needs the password hash.
async function lookup(condition, password = Prisma.empty) {
  const [user] = await prisma.$queryRaw`
    SELECT u.id, u.email, u.name, u."profilePicture", u.provider::text, u.role::text,
           u."isActive", u."deletedAt", u."sessionVersion", u."isVerified", u."createdAt",
           u."autoApproveMentorProfile", ${password}
           CASE WHEN m.id IS NOT NULL THEN json_build_object(
             'id', m.id, 'approvalStatus', m."approvalStatus", 'isVerified', m."isVerified"
           ) END AS "mentorProfile",
           CASE WHEN a.id IS NOT NULL THEN json_build_object('id', a.id) END AS "menteeProfile"
      FROM "User" u
      LEFT JOIN "MentorProfile" m ON m."userId" = u.id
      LEFT JOIN "MenteeProfile" a ON a."userId" = u.id
     WHERE ${condition}`;
  return user;
}

export const sessionAccount = id => lookup(Prisma.sql`u.id = ${id}`);
export const passwordAccount = email => lookup(Prisma.sql`u.email = ${email}`, Prisma.sql`u.password,`);

export const mapUserWithOnboardingState = (user) => {
  const hasMenteeProfile = Boolean(user.menteeProfile);
  const hasMentorProfile = Boolean(user.mentorProfile);

  const onboardingCompleted =
    (user.role === 'MENTEE' && hasMenteeProfile) ||
    (user.role === 'MENTOR' && hasMentorProfile) ||
    STAFF_ROLES.includes(user.role);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    profilePicture: user.profilePicture || null,
    provider: user.provider,
    sessionVersion: user.sessionVersion,
    role: user.role,
    isVerified: user.isVerified,
    isActive: user.isActive !== false,
    createdAt: user.createdAt,
    onboardingCompleted,
    ...getRoleProfileState(user),
  };
};
