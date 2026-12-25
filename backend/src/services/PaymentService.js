import { prisma } from '../config/database.js';
import { razorpayInstance } from '../config/razorpay.js';
import { emitSlotUpdate } from '../config/socket.js';
import { utcToIst } from '../utils/timezoneUtils.js';
import { financialTransaction } from './cashfree/ledger.js';
import { queueRefund, startRefundSubmission } from './cashfree/refunds.js';
import emailService from './EmailService.js';
import { calculatePlatformFee, calculateMentorEarning } from '../utils/financialCalculator.js';
import crypto from 'crypto';

const matchesOrder = (item, payment) =>
  item?.order_id === payment.razorpayOrderId &&
  item.amount === Math.round(payment.amount * 100) && item.currency === payment.currency;

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class PaymentService {
  /**
   * Verify and confirm a Razorpay payment.
   *
   * Flow:
   * 1. Verify the signature using HMAC SHA256.
   * 2. Update the Payment record (razorpayPaymentId, razorpaySignature, status → SUCCESS).
   * 3. Update the Booking status to CONFIRMED.
   *
   * This is the ONLY path that creates a confirmed booking.
   */
  async verifyPayment(userId, payload) {
    if (!razorpayInstance) throw createServiceError(503, 'Razorpay is unavailable for this legacy payment');
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId } = payload;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !bookingId) {
      throw createServiceError(400, 'Missing payment verification data');
    }

    const payment = await this._findOrderPayment(razorpay_order_id);
    if (!payment) {
      throw createServiceError(404, 'Payment not found for this order');
    }

    if (payment.booking.id !== bookingId) {
      throw createServiceError(400, 'Payment order does not belong to this booking');
    }

    if (payment.booking.menteeId !== userId) {
      throw createServiceError(403, 'Unauthorized');
    }

    if (payment.needsRefundReview || payment.lateCharge) {
      throw createServiceError(409, 'Check My Sessions for the refund status of this payment');
    }
    if (payment.paymentStatus === 'SUCCESS') {
      return { message: 'Payment already verified', bookingId: payment.booking.id };
    }

    // 2. Verify Razorpay signature
    const generatedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const signatureIsValid =
      typeof razorpay_signature === 'string' && /^[0-9a-f]{64}$/.test(razorpay_signature) &&
      crypto.timingSafeEqual(Buffer.from(generatedSignature), Buffer.from(razorpay_signature));

    if (!signatureIsValid) {
      throw createServiceError(400, 'Payment verification failed — invalid signature');
    }

    let result = await this._applyVerifiedPayment(payment, razorpay_payment_id, razorpay_signature);
    if (result.checkCapture) {
      const providerPayment = await razorpayInstance.payments.fetch(razorpay_payment_id);
      if (providerPayment.status !== 'captured' || !matchesOrder(providerPayment, payment)) {
        throw createServiceError(409, 'Booking is no longer awaiting payment');
      }
      result = await this._applyVerifiedPayment(payment, razorpay_payment_id, razorpay_signature, true);
    }
    if (result.needsRefundReview) {
      throw createServiceError(409, 'Payment received for an unavailable booking. A refund review has been opened.');
    }
    if (result.paymentStatus !== 'SUCCESS') throw createServiceError(409, 'This payment has already been refunded');
    return result;
  }

  async _findOrderPayment(razorpayOrderId) {
    return prisma.payment.findFirst({
      where: { provider: 'RAZORPAY', razorpayOrderId },
      include: {
        booking: {
          select: {
            id: true,
            menteeId: true,
            status: true,
            startTime: true,
            endTime: true,
            purposeOfCall: true,
            mentorProfileId: true,
            mentorServiceId: true,
          },
        },
      },
    });
  }

  async _applyVerifiedPayment(payment, providerPaymentId, signature, captureConfirmed = false) {
    // 3. Update payment and booking in a transaction
    const amount = payment.amount;
    const platformFee = calculatePlatformFee(amount);
    const mentorAmount = calculateMentorEarning(amount);

    const { updatedPayment, newlyConfirmed, refundId } = await financialTransaction(async (tx) => {
      // A cancelled/expired slot must never be revived by a delayed callback.
      const claimedBooking = await tx.booking.updateMany({
        where: { id: payment.booking.id, status: 'PAYMENT_PENDING', startTime: { gt: new Date() } },
        data: { status: 'CONFIRMED', meetingLink: `/meeting/${payment.booking.id}` },
      });
      if (claimedBooking.count !== 1) {
        const current = await tx.payment.findUnique({ where: { id: payment.id } });
        if (['SUCCESS', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(current?.paymentStatus)) {
          return { updatedPayment: current, newlyConfirmed: false };
        }
        if (current?.razorpayPaymentId) return { updatedPayment: current, newlyConfirmed: false };
        if (!captureConfirmed) return { updatedPayment: null, newlyConfirmed: false };
        if (current.bookingId !== payment.booking.id) {
          throw createServiceError(409, 'Booking changed during payment verification');
        }
        const booking = await tx.booking.findUniqueOrThrow({ where: { id: current.bookingId } });
        await tx.booking.updateMany({
          where: { id: booking.id, status: 'PAYMENT_PENDING' },
          data: { status: 'CANCELLED_BY_MENTEE' },
        });
        const reviewed = await tx.payment.update({
          where: { id: payment.id },
          data: { razorpayPaymentId: providerPaymentId, razorpaySignature: signature,
            paymentStatus: 'SUCCESS', lateCharge: true, needsRefundReview: true, paidAt: current?.paidAt ?? new Date() },
        });
        const refund = current.disputed ? null : await queueRefund(tx, { ...reviewed, booking }, {
          key: 'late-charge:' + current.id, reason: 'Payment received for an unavailable booking', cancelBooking: true,
        });
        return { updatedPayment: reviewed, newlyConfirmed: false, refundId: refund?.id };
      }

      const claimedPayment = await tx.payment.updateMany({
        where: { id: payment.id, paymentStatus: 'PENDING' },
        data: {
          razorpayPaymentId: providerPaymentId,
          razorpaySignature: signature,
          paymentStatus: 'SUCCESS',
          platformFee,
          mentorAmount,
          earningPendingMinor: Math.round(mentorAmount * 100),
          paidAt: new Date(),
        },
      });
      if (claimedPayment.count !== 1) {
        throw createServiceError(409, 'Payment has already been processed');
      }

      const wallet = await tx.mentorWallet.upsert({
        where: { mentorProfileId: payment.booking.mentorProfileId },
        create: { mentorProfileId: payment.booking.mentorProfileId },
        update: {},
      });
      await tx.mentorWallet.update({
        where: { id: wallet.id },
        data: { pendingBalance: { increment: mentorAmount } },
      });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          bookingId: payment.booking.id,
          type: 'EARNING',
          amount: mentorAmount,
          description: 'Session earning (net after 13% platform fee)',
          idempotencyKey: `payment-credit:${payment.booking.id}`,
          balanceBefore: wallet.pendingBalance,
          balanceAfter: wallet.pendingBalance + mentorAmount,
        },
      });
      const updatedPayment = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
      await this._sendPaymentSuccessEmails(updatedPayment, payment.booking, tx);
      return { updatedPayment, newlyConfirmed: true };
    });
    startRefundSubmission(refundId);

    if (!updatedPayment) return { checkCapture: true };
    if (updatedPayment.needsRefundReview) return { needsRefundReview: true };

    return {
      message: newlyConfirmed ? 'Payment verified successfully' : 'Payment already processed',
      bookingId: payment.booking.id,
      paymentId: updatedPayment.id,
      paymentStatus: updatedPayment.paymentStatus,
    };
  }

  async reconcileOrder(orderId) {
    if (!razorpayInstance) throw createServiceError(503, 'Razorpay is unavailable for this legacy payment');
    const payment = await this._findOrderPayment(orderId);
    if (!payment || !['PENDING', 'FAILED'].includes(payment.paymentStatus)) return;
    const response = await razorpayInstance.orders.fetchPayments(orderId);
    const matched = response.items?.find((item) =>
      matchesOrder(item, payment) && ['captured', 'refunded'].includes(item.status)
    );
    if (matched?.status === 'captured') {
      await this._applyVerifiedPayment(payment, matched.id, null, true);
    } else if (matched?.status === 'refunded') {
      await prisma.payment.updateMany({
        where: { id: payment.id, paymentStatus: 'FAILED', needsRefundReview: true },
        data: { needsRefundReview: false, paymentStatus: 'REFUNDED',
          refundedAmount: payment.amount, refundReason: 'Unfulfilled booking charge refunded through Razorpay' },
      });
    }
  }

  async reconcileRecentOrders() {
    if (!razorpayInstance) return;
    const now = Date.now();
    const cutoff = new Date(now - 24 * 60 * 60_000);
    const lastCheckCutoff = new Date(now - 5 * 60_000);
    const orders = await prisma.payment.findMany({
      where: {
        paymentStatus: { in: ['PENDING', 'FAILED'] },
        razorpayOrderId: { not: null },
        AND: [
          { OR: [{ createdAt: { gt: cutoff } }, { needsRefundReview: true }] },
          { OR: [{ providerCheckedAt: null }, { providerCheckedAt: { lt: lastCheckCutoff } }] },
        ],
      },
      select: { id: true, razorpayOrderId: true, providerCheckedAt: true },
      orderBy: { providerCheckedAt: { sort: 'asc', nulls: 'first' } },
      take: 15,
    });
    for (const order of orders) {
      const claimed = await prisma.payment.updateMany({
        where: { id: order.id, providerCheckedAt: order.providerCheckedAt },
        data: { providerCheckedAt: new Date() },
      });
      if (!claimed.count) continue;
      try {
        await this.reconcileOrder(order.razorpayOrderId);
      } catch (error) {
        console.error('[PaymentService] Reconciliation check failed:', error.message);
      }
    }
  }

  /**
   * Fire-and-forget email notifications after a successful payment.
   * Fetches full participant details and sends:
   * - Booking confirmation to mentee
   * - New booking alert to mentor
   * - Payment receipt to mentee
   */
  async _sendPaymentSuccessEmails(payment, booking, tx) {
    try {
      // Fetch full booking details with participants
      const fullBooking = await (tx || prisma).booking.findUnique({
        where: { id: booking.id },
        include: {
          mentee: { select: { id: true, name: true, email: true } },
          mentorProfile: {
            include: {
              user: { select: { name: true, email: true } },
            },
          },
          mentorService: {
            select: { title: true, durationMinutes: true, price: true },
          },
        },
      });

      if (!fullBooking) return;

      const menteeName = fullBooking.mentee?.name || 'Mentee';
      const menteeEmail = fullBooking.menteeEmail || fullBooking.mentee?.email;
      const mentorName = fullBooking.mentorProfile?.user?.name || 'Mentor';
      const mentorEmail = fullBooking.mentorProfile?.user?.email;
      const serviceName = fullBooking.mentorService?.title || 'Mentoring Session';

      const emailData = {
        menteeName,
        menteeEmail,
        mentorName,
        mentorEmail,
        serviceName,
        startTime: fullBooking.startTime,
        endTime: fullBooking.endTime,
        amount: payment.amount,
        currency: payment.currency || 'INR',
        purposeOfCall: fullBooking.purposeOfCall,
        bookingId: fullBooking.id,
        paymentId: payment.id,
        paidAt: payment.paidAt || new Date(),
        meetingLink: fullBooking.meetingLink,
      };

      const emails = [
        // Booking confirmed → mentee (carries the .ics invite)
        () => menteeEmail && emailService.sendBookingConfirmedToMentee(emailData, tx),
        // New booking alert → mentor (carries the .ics invite)
        () => mentorEmail && emailService.sendNewBookingToMentor(emailData, tx),
        // Payment receipt → mentee
        () => menteeEmail && emailService.sendPaymentReceipt(emailData, tx),
      ];
      if (tx) {
        for (const enqueue of emails) await enqueue();
      } else {
        await Promise.allSettled(emails.map((enqueue) => enqueue()));
      }
    } catch (err) {
      if (tx) throw err;
      console.error('[PaymentService] Failed to send payment success emails:', err.message);
    }
  }

  /**
   * Handle payment failure / dismissal — IMMEDIATELY release the slot.
   *
   * Marks the payment as FAILED and booking as CANCELLED so the slot
   * becomes available for other mentees instantly. No 10-minute hold.
   */
  async handlePaymentFailure(userId, payload) {
    const { razorpay_order_id, bookingId } = payload;

    if (!bookingId) {
      throw createServiceError(400, 'Missing booking ID');
    }

    const payment = await prisma.payment.findFirst({
      where: {
        booking: { id: bookingId, menteeId: userId },
      },
      include: {
        booking: { select: { id: true, status: true } },
      },
    });

    if (!payment) {
      throw createServiceError(404, 'Payment not found');
    }

    if (payment.provider !== 'RAZORPAY') throw createServiceError(400, 'Cashfree verifies this payment automatically');

    // If payment is already successful, don't touch it
    if (payment.paymentStatus === 'SUCCESS') {
      return { message: 'Payment already succeeded', bookingId };
    }

    // If booking is already cancelled, just acknowledge
    if (payment.booking.status === 'CANCELLED_BY_MENTOR' || payment.booking.status === 'CANCELLED_BY_MENTEE') {
      return { message: 'Booking already released', bookingId };
    }

    // Claim both pending records atomically. A browser dismissal must never
    // cancel a payment callback that has already confirmed the booking.
    const updatedBooking = await prisma.$transaction(async (tx) => {
      const bookingUpdate = await tx.booking.updateMany({
        where: { id: payment.booking.id, status: 'PAYMENT_PENDING' },
        data: { status: 'CANCELLED_BY_MENTEE' },
      });
      if (bookingUpdate.count !== 1) return null;

      const paymentUpdate = await tx.payment.updateMany({
        where: { id: payment.id, paymentStatus: 'PENDING' },
        data: { paymentStatus: 'FAILED' },
      });
      if (paymentUpdate.count !== 1) {
        throw createServiceError(409, 'Payment has already been processed');
      }

      return tx.booking.findUnique({
        where: { id: payment.booking.id },
        select: { mentorProfileId: true, mentorServiceId: true, startTime: true, endTime: true },
      });
    }, { isolationLevel: 'Serializable' });

    if (!updatedBooking) {
      return { message: 'Booking is no longer awaiting payment', bookingId };
    }

    emitSlotUpdate(updatedBooking.mentorProfileId, {
      startTime: utcToIst(updatedBooking.startTime),
      endTime: utcToIst(updatedBooking.endTime),
      serviceId: updatedBooking.mentorServiceId,
      action: 'released',
    });

    return { message: 'Payment failure recorded — slot released', bookingId };
  }
}

export default new PaymentService();
