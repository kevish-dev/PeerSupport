import { createHmac } from 'node:crypto';
import { ACTIVE_STATUSES } from '../utils/bookingStateMachine.js';
import { operationError } from '../utils/operationError.js';
import { queueAccountCloudinaryErasure } from './CloudinaryErasureService.js';

const activePayout = { status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } };

async function ensureAccountCanBeDeleted(tx, user, bookings) {
  if (await tx.checkoutHold.findFirst({
    where: { ...bookings, payment: { OR: [
      { paymentStatus: 'PENDING' }, { needsRefundReview: true }, { disputed: true },
      { refunds: { some: { status: { in: ['REQUESTED', 'PENDING'] } } } },
    ] } },
    select: { id: true },
  })) {
    throw operationError(409, 'Resolve this user’s outstanding checkout or refund before deleting the account');
  }
  if (await tx.booking.findFirst({
    where: { ...bookings, status: { in: ACTIVE_STATUSES } }, select: { id: true },
  })) {
    throw operationError(409, 'Resolve this user’s active bookings before deleting the account');
  }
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
  const profile = user.mentorProfile;
  const wallet = profile?.wallet;
  const openBalance = wallet && [
    wallet.pendingMinor ?? wallet.pendingBalance,
    wallet.availableMinor ?? wallet.availableBalance,
    wallet.reservedMinor, wallet.refundHoldMinor,
  ].some(amount => amount > 0);
  const openPayout = profile && await tx.payout.findFirst({
    where: { mentorProfileId: profile.id, ...activePayout }, select: { id: true },
  });
  if (unsettledPayment || openBalance || openPayout) {
    throw operationError(409, 'Settle this user’s outstanding payments, refunds, or mentor payouts before deleting the account');
  }
}

async function deleteBookingHistory(tx, bookings, profileId, email) {
  // Preserve provider references for later refund reconciliation, without
  // keeping the deleted account linked to abandoned checkout attempts.
  await tx.checkoutHold.deleteMany({ where: bookings });
  const sessions = await tx.booking.findMany({
    where: bookings,
    select: {
      id: true,
      payment: { select: {
        id: true, providerOrderId: true, providerPaymentId: true,
        refunds: { select: { id: true, providerRefundId: true } },
      } },
    },
  });
  const bookingIds = sessions.map(({ id }) => id);
  const payments = sessions.flatMap(({ payment }) => payment ? [payment] : []);
  const refunds = payments.flatMap(({ refunds: rows }) => rows);
  const payouts = profileId ? await tx.payout.findMany({
    where: { mentorProfileId: profileId }, select: { id: true, cashfreeTransferId: true },
  }) : [];
  const orderIds = payments.map(({ providerOrderId }) => providerOrderId).filter(Boolean);
  const providerReferences = [
    ...orderIds,
    ...payments.map(({ providerPaymentId }) => providerPaymentId),
    ...refunds.flatMap(({ id, providerRefundId }) => [id.replaceAll('-', ''), providerRefundId]),
    ...payouts.map(({ cashfreeTransferId }) => cashfreeTransferId),
  ].filter(Boolean);

  await tx.cashfreeEvent.deleteMany({
    where: { OR: [{ reference: { in: providerReferences } }, { orderReference: { in: orderIds } }] },
  });
  // These wallet links predate foreign keys and can point into another user's wallet.
  await tx.walletTransaction.deleteMany({
    where: { OR: [
      { bookingId: { in: bookingIds } },
      { refundId: { in: refunds.map(({ id }) => id) } },
      { payoutId: { in: payouts.map(({ id }) => id) } },
    ] },
  });
  // Match queued and sent copies for both participants by booking ID. Earlier
  // mail has the ID in the body, while reminders also use it in the dedupe key.
  await tx.$executeRaw`
    DELETE FROM "EmailDelivery" AS delivery
    WHERE lower(delivery.recipient) = lower(${email})
      OR EXISTS (
        SELECT 1 FROM unnest(${bookingIds}::text[]) AS booking(id)
        WHERE position(booking.id in delivery.payload::text) > 0
           OR split_part(split_part(delivery."dedupeKey", ':', 2), '|', 1) = booking.id
      )
  `;
  // Delete bookings before their mentor services, whose FK is restrictive.
  await tx.booking.deleteMany({ where: { id: { in: bookingIds } } });
  return [...bookingIds, ...payments.map(({ id }) => id), ...refunds.map(({ id }) => id), ...payouts.map(({ id }) => id)];
}

// Both entry points call this within a serializable transaction. Signup can
// complete an earlier admin deletion only for the same inactive, deleted account.
export async function purgeAccount(tx, userId, { legacyEmail } = {}) {
  const user = await tx.user.findFirst({
    where: {
      id: userId,
      ...(legacyEmail && { email: legacyEmail, isActive: false, deletedAt: { not: null } }),
    },
    select: {
      email: true, role: true, isActive: true, deletedAt: true,
      menteeProfile: { select: { id: true } },
      mentorProfile: { select: { id: true, searchProfileEnabled: true, wallet: true } },
    },
  });
  if (!user) {
    if (legacyEmail) return null;
    throw operationError(404, 'User not found');
  }
  if (user.role === 'SUPER_ADMIN' && user.isActive && !user.deletedAt) {
    const remaining = await tx.user.count({
      where: { id: { not: userId }, role: 'SUPER_ADMIN', isActive: true, deletedAt: null, isVerified: true },
    });
    if (!remaining) throw operationError(409, 'At least one verified Super Admin must remain active');
  }

  const profile = user.mentorProfile;
  const bookings = { OR: [{ menteeId: userId }, ...(profile ? [{ mentorProfileId: profile.id }] : [])] };
  await ensureAccountCanBeDeleted(tx, user, bookings);
  const affectedRatings = await tx.review.findMany({
    where: {
      ...(profile && { mentorProfileId: { not: profile.id } }),
      OR: [{ authorId: userId }, { booking: bookings }],
    },
    select: { mentorProfileId: true }, distinct: ['mentorProfileId'],
  });
  const tickets = await tx.supportTicket.findMany({ where: { userId }, select: { id: true } });
  const relatedIds = await deleteBookingHistory(tx, bookings, profile?.id, user.email);
  await tx.adminAuditLog.deleteMany({
    where: { OR: [
      { actorId: userId },
      { targetId: { in: [
        userId, profile?.id, user.menteeProfile?.id, ...relatedIds, ...tickets.map(({ id }) => id),
      ].filter(Boolean) } },
    ] },
  });
  await tx.$executeRaw`
    UPDATE "EmailNotificationRule"
    SET "userIds" = array_remove("userIds", ${userId}), "updatedAt" = now()
    WHERE ${userId} = ANY("userIds")
  `;
  const analyticsKey = process.env.POSTHOG_ONBOARDING_ID_SECRET;
  if (analyticsKey?.length >= 32) {
    const ids = ['mentor', 'mentee'].map(role =>
      createHmac('sha256', analyticsKey).update(JSON.stringify([role, userId])).digest('hex'));
    await tx.mentorOnboardingEvent.deleteMany({ where: { distinctId: { in: ids } } });
  }
  await queueAccountCloudinaryErasure(tx, userId);
  await tx.user.delete({ where: { id: userId } });

  for (const { mentorProfileId } of affectedRatings) {
    const { _avg } = await tx.review.aggregate({ where: { mentorProfileId }, _avg: { rating: true } });
    await tx.mentorProfile.update({
      where: { id: mentorProfileId }, data: { averageRating: Math.round((_avg.rating ?? 0) * 100) / 100 },
    });
  }
  return { role: user.role, searchProfileId: profile?.searchProfileEnabled ? profile.id : null };
}
