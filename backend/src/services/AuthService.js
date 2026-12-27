import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import emailService from './EmailService.js';
import { recordOnboardingSignup } from '../observability/posthogOnboarding.js';
import { shouldAutoApproveNewMentor } from './MentorApprovalSettingsService.js';
import { getRoleProfileState } from '../utils/mentorApproval.js';
import { ADMIN_ROLES, STAFF_ROLES } from '../utils/staffRoles.js';
import { operationError } from '../utils/operationError.js';
import { purgeAccount } from './AccountDeletionService.js';
import { replacePassword } from './PasswordResetService.js';
import { notifyMentorIndex } from './SearchIndexService.js';
import { registerSchema, loginSchema, changePasswordSchema } from '../validators/auth.validator.js';

const selectRoleSchema = z.object({
  role: z.enum(['MENTEE', 'MENTOR']),
});

export async function createRegisteredUser(data, previouslyDeleted) {
  try {
    const { user, removed } = await prisma.$transaction(async (tx) => {
      const removed = previouslyDeleted && await purgeAccount(tx, previouslyDeleted.id, {
        legacyEmail: previouslyDeleted.email,
      });
      const user = await tx.user.create({
        data: { ...data, autoApproveMentorProfile: await shouldAutoApproveNewMentor(data.role, tx) },
        include: {
          menteeProfile: { select: { id: true } },
          mentorProfile: { select: { id: true, approvalStatus: true, isVerified: true } },
        },
      });
      await emailService.sendWelcomeEmail(user, tx);
      return { user, removed };
    }, previouslyDeleted ? { isolationLevel: 'Serializable', timeout: 15000 } : undefined);
    if (removed?.searchProfileId) notifyMentorIndex(removed.searchProfileId);
    return user;
  } catch (error) {
    if (error.code === 'P2002') throw operationError(409, 'Email already registered');
    if (error.code === 'P2034') throw operationError(409, 'This account changed concurrently. Please try again.');
    if (previouslyDeleted && error.statusCode === 409) {
      throw operationError(409, 'The previous account is awaiting permanent deletion. Contact support for help.');
    }
    throw error;
  }
}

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

class AuthService {
  // Generate JWT Token
  generateToken(mappedUser, sessionVersion = mappedUser.sessionVersion) {
    return jwt.sign(
      { ...mappedUser, sessionVersion },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
  }

  async getPostAuthRedirectPath(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        mentorProfile: {
          select: {
            id: true,
            isVerified: true,
          },
        },
        menteeProfile: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!user) {
      return '/auth?mode=login';
    }

    if (user.role === 'MENTEE' && !user.menteeProfile) {
      return '/onboarding';
    }

    if (user.role === 'MENTOR' && !user.mentorProfile) {
      return '/onboarding';
    }

    if (user.role === 'MENTOR') {
      return user.mentorProfile?.isVerified ? '/mentor/dashboard' : '/mentor/profile';
    }

    if (user.role === 'MENTEE') {
      return '/mentee/dashboard';
    }

    if (user.role === 'SUPPORT') return '/admin/support';

    if (ADMIN_ROLES.includes(user.role)) {
      return '/admin/dashboard';
    }

    return '/onboarding';
  }

  // Register with Email/Password
  async register(data) {
    // Validate input using Zod
    const { email, password, name, role } = registerSchema.parse(data);

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, provider: true, isActive: true, deletedAt: true },
    });
    const previouslyDeleted = existingUser?.deletedAt && !existingUser.isActive ? existingUser : undefined;

    if (existingUser && !previouslyDeleted) {
      if (existingUser.provider === 'GOOGLE') {
        throw operationError(409, 'Email already registered with Google. Please sign in with Google');
      }
      throw operationError(409, 'Email already registered');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await createRegisteredUser({
      email,
      password: hashedPassword,
      name: name || null,
      provider: 'LOCAL',
      role,
    }, previouslyDeleted);

    const mappedUser = mapUserWithOnboardingState(user);
    const token = this.generateToken(mappedUser);

    await recordOnboardingSignup(user.id, user.role, 'email');

    return {
      user: mappedUser,
      token,
    };
  }

  // Login with Email/Password
  async login(data) {
    // Validate input using Zod
    const { email, password } = loginSchema.parse(data);

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        mentorProfile: {
          select: {
            approvalStatus: true,
            id: true,
            isVerified: true,
          },
        },
        menteeProfile: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!user?.isActive || user.deletedAt) {
      throw new Error('Invalid email or password');
    }

    // Check if user registered with Google
    if (user.provider === 'GOOGLE' || !user.password) {
      throw new Error('Please sign in with Google');
    }

    // Verify password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new Error('Invalid email or password');
    }

    // Return user without password
    const { password: _, ...userWithoutPassword } = user;
    const mappedUser = mapUserWithOnboardingState(userWithoutPassword);
    const token = this.generateToken(mappedUser);

    return {
      user: mappedUser,
      token,
    };
  }

  async selectRole(userId, data, sessionVersion) {
    const { role } = selectRoleSchema.parse(data);

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        menteeProfile: { select: { id: true } },
        mentorProfile: { select: { id: true } },
        _count: { select: { menteeBookings: true } },
      },
    });
    if (!currentUser) throw operationError(404, 'User not found');
    if (STAFF_ROLES.includes(currentUser.role)) throw operationError(403, 'Only a Super Admin can change staff roles');

    // Role selection belongs to onboarding. Allowing it after profile or
    // booking creation leaves orphaned records and used to make stale tokens
    // retain the previous role's privileges.
    if (
      currentUser.role !== role &&
      (currentUser.menteeProfile || currentUser.mentorProfile || currentUser._count.menteeBookings > 0)
    ) {
      const error = new Error('Role cannot be changed after onboarding has started');
      error.statusCode = 409;
      throw error;
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId, role: currentUser.role, isActive: true, deletedAt: null },
      data: { role, ...(role !== currentUser.role && { autoApproveMentorProfile: false }) },
      include: {
        mentorProfile: {
          select: {
            approvalStatus: true,
            id: true,
            isVerified: true,
          },
        },
        menteeProfile: {
          select: {
            id: true,
          },
        },
      },
    });

    if (updatedUser.role !== currentUser.role) {
      await recordOnboardingSignup(userId, updatedUser.role, 'role_selection');
    }
    const mappedUser = mapUserWithOnboardingState(updatedUser);
    const token = this.generateToken(mappedUser, sessionVersion);

    return {
      user: mappedUser,
      token,
    };
  }

  // Change password (for local users only)
  async changePassword(userId, data, sessionVersion) {
    // Validate input using Zod
    const { currentPassword, newPassword } = changePasswordSchema.parse(data);
    
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.isActive || user.deletedAt || user.sessionVersion !== sessionVersion) {
      throw operationError(401, 'Sign in to change your password');
    }

    if (user.provider !== 'LOCAL' || !user.password) {
      throw operationError(403, 'Password changes are available for email sign-in accounts');
    }

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      throw operationError(400, 'Current password is incorrect');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    return replacePassword(user, hashedPassword);
  }
}

export default new AuthService();
