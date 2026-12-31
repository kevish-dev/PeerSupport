import { z } from 'zod';
import { rupees, serviceError, toMinor } from '../config/cashfree.js';
import { assertTransition, CANCELLED_STATUSES } from '../utils/bookingStateMachine.js';
import { visibleBookingWhere } from '../utils/paidBooking.js';
import { bookingParticipants, notifyBookingSlot, queueCancellationEmail } from './bookingCalendar.js';
import { financialTransaction } from './cashfree/ledger.js';
import { activeRefundStatuses, queueRefund, startRefundSubmission } from './cashfree/refunds.js';

const cancellationReason = z.string().trim().max(500).nullish();

export function getCancellationRefundPercentage(startTime, role, now = new Date()) {
  if (role !== 'mentee') return 100;
  const hoursUntil = (+startTime - +now) / 3600000;
  return hoursUntil > 24 ? 100 : hoursUntil >= 12 ? 50 : 0;
}

class CancellationService {
  cancelBooking(userId, bookingId, { reason } = {}) {
    return this._cancel(bookingId, { userId, reason });
  }

  cancelByAdmin(bookingId, reason) {
    return this._cancel(bookingId, { admin: true, reason });
  }

  async _cancel(bookingId, { userId, admin, reason }) {
    const explanation = cancellationReason.parse(reason) || null;
    const { booking, role, request, percentage, changed } = await financialTransaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId, ...(admin ? {} : visibleBookingWhere(userId)) },
        include: {
          ...bookingParticipants,
          payment: { include: { refunds: { orderBy: { createdAt: 'desc' }, take: 1 } } },
        },
      });
      if (!booking) throw serviceError(404, 'Booking not found');
      const role = admin ? 'admin' : booking.mentorProfile.userId === userId ? 'mentor' : 'mentee';
      if (role === 'mentee' && booking.menteeId !== userId) {
        throw serviceError(403, 'Not authorized to cancel this booking');
      }

      const actorId = admin ? 'ADMIN' : userId;
      const payment = booking.payment;
      const latestRefund = payment?.refunds[0];
      const targetStatus = role === 'mentor' ? 'CANCELLED_BY_MENTOR' : 'CANCELLED_BY_MENTEE';
      if (booking.cancelledBy === actorId &&
          [...CANCELLED_STATUSES, 'REFUND_INITIATED', 'REFUND_COMPLETED'].includes(booking.status)) {
        return { booking, role, request: latestRefund, percentage: latestRefund ?
          getCancellationRefundPercentage(booking.startTime, role, latestRefund.createdAt) : 0, changed: false };
      }
      if (!(admin && booking.status === 'IN_PROGRESS')) assertTransition(booking.status, targetStatus);
      if (activeRefundStatuses.includes(latestRefund?.status)) {
        throw serviceError(409, 'A refund is already in progress for this booking');
      }

      const captured = ['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment?.paymentStatus);
      const percentage = captured ? getCancellationRefundPercentage(booking.startTime, role) : 0;
      const paidMinor = payment?.amountMinor ?? toMinor(payment?.amount || 0);
      const refundedMinor = payment?.refundedMinor ?? toMinor(payment?.refundedAmount ?? (payment?.paymentStatus === 'REFUNDED' ? payment.amount : 0));
      const amountMinor = Math.max(0, Math.round(paidMinor * percentage / 100) - refundedMinor);
      let request;

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: targetStatus, cancelledReason: explanation, cancelledBy: actorId },
      });
      if (amountMinor > 0) {
        request = await queueRefund(tx, { ...payment, booking }, {
          key: 'cancel:' + bookingId, amountMinor, mentorDebitMinor: payment.mentorAmountMinor ?? toMinor(payment.mentorAmount),
          reason: explanation, cancelBooking: true,
        });
      } else if (captured && (payment.earningPendingMinor > 0 || payment.provider === 'RAZORPAY' && payment.mentorAmount > 0)) {
        // Existing policy does not specify how to distribute a retained late-cancellation charge.
        await tx.payment.update({ where: { id: payment.id }, data: { needsRefundReview: true } });
      } else if (payment?.provider === 'RAZORPAY' && payment.paymentStatus === 'PENDING') {
        await tx.payment.update({ where: { id: payment.id }, data: { paymentStatus: 'FAILED' } });
      }
      if (role === 'mentor') {
        const lastCancelledAt = new Date();
        const year = lastCancelledAt.getFullYear();
        // One counter per mentor. Reset the existing row on the first cancellation of the year.
        await tx.$executeRaw`
          INSERT INTO "MentorCancellationStat" (id, "mentorProfileId", year, "cancellationCount", "lastCancelledAt", "updatedAt")
          VALUES (${bookingId}, ${booking.mentorProfileId}, ${year}, 1, ${lastCancelledAt}, ${lastCancelledAt})
          ON CONFLICT ("mentorProfileId") DO UPDATE
          SET year = EXCLUDED.year, "lastCancelledAt" = EXCLUDED."lastCancelledAt", "updatedAt" = EXCLUDED."updatedAt",
              "cancellationCount" = CASE WHEN "MentorCancellationStat".year = EXCLUDED.year
                THEN "MentorCancellationStat"."cancellationCount" + 1 ELSE 1 END
        `;
      }
      await queueCancellationEmail(tx, booking, role, explanation);

      return { booking: { ...booking, status: request ? 'REFUND_INITIATED' : targetStatus }, role, request, percentage, changed: true };
    });

    if (changed) notifyBookingSlot(booking, 'released');
    startRefundSubmission(request?.id);
    return {
      bookingId, status: booking.status, cancelledBy: role,
      refund: {
        eligible: Boolean(request), status: request?.status, percentage,
        amount: request ? rupees(request.amountMinor) : 0, currency: booking.payment?.currency || 'INR',
      },
    };
  }
}

export default new CancellationService();
