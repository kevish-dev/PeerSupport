import { prisma } from '../config/database.js';
import { ACTIVE_STATUSES } from './bookingStateMachine.js';

// A hold loses exclusivity at its deadline, even if the provider is unreachable.
// A released order remains in the payment ledger for late-capture reconciliation.
export function activeHolds(mentorProfileId, now = new Date()) {
  return {
    mentorProfileId,
    payment: { paymentStatus: 'PENDING', bookingId: null, checkoutExpiresAt: { gt: now } },
  };
}

// All callers run in serializable transactions. Check both tables, across
// services, so a new hold, reschedule and payment confirmation cannot overlap.
export async function checkConflictWithLock(tx, mentorProfileId, startTime, endTime, excludeBookingId, excludeHoldId) {
  const overlap = { startTime: { lt: endTime }, endTime: { gt: startTime } };
  const booked = await tx.booking.findFirst({
    where: {
      mentorProfileId, status: { in: ACTIVE_STATUSES }, ...overlap,
      ...(excludeBookingId && { id: { not: excludeBookingId } }),
    },
    select: { id: true },
  });
  if (booked) return true;
  return Boolean(await tx.checkoutHold.findFirst({
    where: {
      ...activeHolds(mentorProfileId), ...overlap,
      ...(excludeHoldId && { id: { not: excludeHoldId } }),
    },
    select: { id: true },
  }));
}

export async function createHoldWithGuard(params, checkSlot) {
  const {
    menteeId,
    mentorProfileId,
    mentorServiceId,
    startTime,
    endTime,
    purposeOfCall,
    notes,
    menteePhone,
    menteeEmail,
    discussionTopic,
    specificQuestions,
    sharedDocumentIds = [],
    sharedFeedbackBookingId,
    paymentData,
  } = params;

  return prisma.$transaction(async (tx) => {
    if (await checkConflictWithLock(tx, mentorProfileId, startTime, endTime)) {
      throw Object.assign(new Error('This slot is unavailable.'), { statusCode: 409 });
    }

    if (checkSlot) await checkSlot(tx);

    const documentIds = [...new Set(sharedDocumentIds)];
    if (documentIds.length) {
      const ownedCount = await tx.menteeDocument.count({
        where: { id: { in: documentIds }, menteeProfile: { userId: menteeId } },
      });
      if (ownedCount !== documentIds.length) {
        throw Object.assign(new Error('One or more selected documents are no longer available to share.'), { statusCode: 400 });
      }
    }
    if (sharedFeedbackBookingId) {
      const previous = await tx.booking.findFirst({
        where: { id: sharedFeedbackBookingId, menteeId, mentorProfileId, status: 'COMPLETED', feedback: { isNot: null } },
        select: { id: true },
      });
      if (!previous) throw Object.assign(new Error('The selected feedback is no longer available to share.'), { statusCode: 400 });
    }

    return tx.checkoutHold.create({
      include: { payment: true },
      data: {
        menteeId, mentorProfileId, mentorServiceId, startTime, endTime,
        payment: { create: paymentData },
        details: {
          purposeOfCall, notes, menteePhone, menteeEmail, discussionTopic,
          specificQuestions, sharedDocumentIds: documentIds, sharedFeedbackBookingId,
        },
      },
    });
  }, { isolationLevel: 'Serializable' });
}
