import { notifyMentorIndex } from './SearchIndexService.js';
/**
 * Admin User Service
 *
 * Manage all users on the platform:
 * - List with search, filter, pagination
 * - View detail
 * - Deactivate / reactivate
 */

import { prisma } from '../config/database.js';
import { operationError } from '../utils/operationError.js';
import { sendInvitation } from './UserInvitationService.js';
import { shouldAutoApproveNewMentor } from './MentorApprovalSettingsService.js';
import { getMentorApprovalStatus } from '../utils/mentorApproval.js';
import { getStaffAuditActor, recordStaffAudit } from './StaffAuditService.js';

const accountSelect = { id: true, name: true, email: true, role: true, isActive: true };
const activePayout = { status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } };
const audit = (tx, actorId, action, targetId, details) =>
  recordStaffAudit(tx, actorId, { action, targetId, targetType: 'User', details });

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class AdminUserService {
  /**
   * List all users with pagination, search, and filters.
   */
  async listUsers({ page = 1, limit = 20, search, role, isActive, provider } = {}) {
    const where = { deletedAt: null };

    if (role) where.role = role;
    if (typeof isActive === 'boolean') where.isActive = isActive;
    if (provider) where.provider = provider;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          autoApproveMentorProfile: true,
          provider: true,
          isActive: true,
          isVerified: true,
          profilePicture: true,
          lastLoginAt: true,
          createdAt: true,
          invitation: { select: { expiresAt: true } },
          menteeProfile: { select: { id: true } },
          mentorProfile: {
            select: {
              id: true,
              approvalStatus: true,
              isVerified: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        provider: u.provider,
        isActive: u.isActive,
        isVerified: u.isVerified,
        profilePicture: u.profilePicture,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        invitationExpiresAt: u.invitation?.expiresAt ?? null,
        hasProfile: u.role === 'MENTOR' ? !!u.mentorProfile : u.role === 'MENTEE' && !!u.menteeProfile,
        mentorApprovalStatus: getMentorApprovalStatus(u),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get detailed user view.
   */
  async getUserDetail(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        menteeProfile: true,
        mentorProfile: {
          include: {
            wallet: true,
            cancellationStat: true,
            _count: {
              select: {
                mentorBookings: true,
                reviews: true,
                mentorServices: true,
              },
            },
          },
        },
      },
    });

    if (!user || user.deletedAt) throw createServiceError(404, 'User not found');

    // Get booking & payment stats
    const [bookingCount, paymentTotal] = await Promise.all([
      prisma.booking.count({
        where: user.role === 'MENTOR'
          ? { mentorProfileId: user.mentorProfile?.id ?? userId }
          : { menteeId: userId },
      }),
      prisma.payment.aggregate({
        where: {
          paymentStatus: 'SUCCESS',
          booking: user.role === 'MENTOR'
            ? { mentorProfileId: user.mentorProfile?.id ?? userId }
            : { menteeId: userId },
        },
        _sum: { amount: true },
      }),
    ]);

    const { password, ...safeUser } = user;

    return {
      ...safeUser,
      mentorProfile: user.role === 'MENTOR' ? user.mentorProfile : null,
      menteeProfile: user.role === 'MENTEE' ? user.menteeProfile : null,
      stats: {
        bookingCount,
        paymentTotal: paymentTotal._sum.amount ?? 0,
      },
    };
  }

  async inviteUser(actorId, { name, email, role }) {
    try {
      return await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { name, email, role, autoApproveMentorProfile: await shouldAutoApproveNewMentor(role, tx) },
          select: accountSelect,
        });
        await sendInvitation(tx, user);
        await audit(tx, actorId, 'USER_INVITED', user.id, { role });
        return user;
      });
    } catch (error) {
      if (error.code === 'P2002') throw operationError(409, 'An account already uses this email');
      throw error;
    }
  }

  async resendInvitation(actorId, userId) {
    return prisma.$transaction(async (tx) => {
      const locked = await tx.user.updateMany({
        where: { id: userId, isActive: true, deletedAt: null, provider: 'LOCAL', password: null },
        data: { updatedAt: new Date() },
      });
      if (!locked.count) throw operationError(409, 'This account cannot receive a new invitation');
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: accountSelect });
      await sendInvitation(tx, user);
      await audit(tx, actorId, 'INVITATION_RESENT', userId, {});
      return user;
    });
  }

  async deleteAccount(actorId, userId) {
    try {
      const searchProfileId = await prisma.$transaction(async (tx) => {
        if (actorId === userId) throw operationError(409, 'Another Super Admin must delete your account');
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: {
            email: true, role: true, isActive: true, deletedAt: true,
            mentorProfile: { select: { id: true, searchProfileEnabled: true, wallet: true } },
          },
        });
        if (!user) throw operationError(404, 'User not found');
        if (user.role === 'SUPER_ADMIN' && user.isActive && !user.deletedAt) {
          const otherSuperAdmins = await tx.user.count({
            where: { id: { not: userId }, role: 'SUPER_ADMIN', isActive: true, deletedAt: null, isVerified: true },
          });
          if (!otherSuperAdmins) throw operationError(409, 'At least one verified Super Admin must remain active');
        }

        const profile = user.mentorProfile;
        const bookings = { OR: [{ menteeId: userId }, ...(profile ? [{ mentorProfileId: profile.id }] : [])] };
        const activeBooking = await tx.booking.findFirst({
          where: { ...bookings, status: { in: ['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS'] } },
          select: { id: true },
        });
        if (activeBooking) throw operationError(409, 'Resolve this user’s active bookings before deleting the account');

        const unsettledPayment = await tx.payment.findFirst({
          where: {
            booking: bookings,
            OR: [
              { earningPendingMinor: { gt: 0 } }, { earningAvailableMinor: { gt: 0 } },
              { needsRefundReview: true }, { disputed: true },
              { refunds: { some: { status: { in: ['REQUESTED', 'PENDING'] } } } },
              { payoutAllocations: { some: { payout: activePayout } } },
            ],
          },
          select: { id: true },
        });
        const wallet = profile?.wallet;
        const openBalance = wallet && [wallet.pendingMinor ?? wallet.pendingBalance,
          wallet.availableMinor ?? wallet.availableBalance, wallet.reservedMinor, wallet.refundHoldMinor].some((amount) => amount > 0);
        const openPayout = profile && await tx.payout.findFirst({
          where: { mentorProfileId: profile.id, ...activePayout }, select: { id: true },
        });
        if (unsettledPayment || openBalance || openPayout) {
          throw operationError(409, 'Settle this user’s outstanding payments, refunds, or mentor payouts before deleting the account');
        }

        const affectedRatings = await tx.review.findMany({
          where: {
            ...(profile && { mentorProfileId: { not: profile.id } }),
            OR: [{ authorId: userId }, { booking: bookings }],
          },
          select: { mentorProfileId: true }, distinct: ['mentorProfileId'],
        });

        // Booking links on the wallet ledger predate the foreign keys.
        await tx.$executeRaw`
          DELETE FROM "WalletTransaction" AS wallet_entry
          USING "Booking" AS booking
          WHERE wallet_entry."bookingId" = booking.id
            AND (booking."menteeId" = ${userId} OR booking."mentorProfileId" = ${profile?.id ?? null})
        `;

        // Keep the service FK restrictive for ordinary service deletion. Remove
        // the account's bookings first so service and profile cascades can run.
        await tx.booking.deleteMany({ where: bookings });
        await tx.emailDelivery.deleteMany({ where: { recipient: user.email.toLowerCase() } });
        await tx.$executeRaw`
          UPDATE "EmailNotificationRule"
          SET "userIds" = array_remove("userIds", ${userId}), "updatedAt" = now()
          WHERE ${userId} = ANY("userIds")
        `;
        await tx.user.delete({ where: { id: userId } });

        for (const { mentorProfileId } of affectedRatings) {
          const { _avg } = await tx.review.aggregate({ where: { mentorProfileId }, _avg: { rating: true } });
          await tx.mentorProfile.update({
            where: { id: mentorProfileId }, data: { averageRating: Math.round((_avg.rating ?? 0) * 100) / 100 },
          });
        }
        await audit(tx, actorId, 'USER_DELETED', userId, { role: user.role, permanent: true });
        return profile?.searchProfileEnabled ? profile.id : null;
      }, { isolationLevel: 'Serializable', timeout: 15000 });
      if (searchProfileId) notifyMentorIndex(searchProfileId);
      return { id: userId, deleted: true };
    } catch (error) {
      if (error.code === 'P2034') throw operationError(409, 'This account changed concurrently. Refresh and try again.');
      throw error;
    }
  }

  async updateAccount(actorId, userId, changes) {
    try {
      const { updated, searchProfileId } = await prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: { ...accountSelect, deletedAt: true, mentorProfile: { select: { id: true, searchProfileEnabled: true } } },
        });
        if (!user || user.deletedAt) throw operationError(404, 'User not found');

        const role = changes.role ?? user.role;
        const isActive = changes.isActive ?? user.isActive;
        if (user.id === actorId && (role !== user.role || !isActive)) {
          throw operationError(409, 'Another Super Admin must change your role or account access');
        }
        if (user.role === 'SUPER_ADMIN' && user.isActive && (!isActive || role !== user.role)) {
          const otherSuperAdmins = await tx.user.count({
            where: { id: { not: userId }, role: 'SUPER_ADMIN', isActive: true, deletedAt: null, isVerified: true },
          });
          if (!otherSuperAdmins) throw operationError(409, 'At least one verified Super Admin must remain active');
        }

        if ((role !== user.role || !isActive) && user.isActive &&
            (user.role === 'MENTOR' || user.role === 'MENTEE')) {
          const activeBooking = await tx.booking.findFirst({
            where: {
              ...(user.role === 'MENTOR'
                ? { mentorProfileId: user.mentorProfile?.id ?? userId }
                : { menteeId: userId }),
              status: { in: ['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS'] },
            },
            select: { id: true },
          });
          if (activeBooking) throw operationError(409, 'Resolve this user’s active bookings before changing account access');
        }

        const updated = await tx.user.update({
          where: { id: userId },
          data: {
            ...changes,
            role,
            isActive,
            ...(role !== user.role && { autoApproveMentorProfile: false }),
          },
          select: accountSelect,
        });
        if (!isActive || role !== 'SUPPORT') {
          const tickets = await tx.supportTicket.findMany({ where: { assigneeId: userId }, select: { id: true } });
          if (tickets.length) {
            await tx.supportTicket.updateMany({ where: { assigneeId: userId }, data: { assigneeId: null } });
            const actor = await getStaffAuditActor(tx, actorId);
            const completedAt = new Date();
            await tx.adminAuditLog.createMany({ data: tickets.map(({ id }) => ({
              ...actor, completedAt, action: 'TICKET_ASSIGNED', targetId: id, targetType: 'Support ticket',
              details: { previousAssigneeId: userId, assigneeId: null },
            })) });
          }
        }
        await audit(tx, actorId, 'USER_UPDATED', userId, {
          before: { role: user.role, isActive: user.isActive, name: user.name },
          after: { role, isActive, name: updated.name },
        });
        return { updated, searchProfileId: user.mentorProfile?.searchProfileEnabled ? user.mentorProfile.id : null };
      }, { isolationLevel: 'Serializable' });
      if (searchProfileId) notifyMentorIndex(searchProfileId);
      return updated;
    } catch (error) {
      if (error.code === 'P2034') throw operationError(409, 'This account changed concurrently. Refresh and try again.');
      throw error;
    }
  }
}

export default new AdminUserService();
