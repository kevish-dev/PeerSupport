import cancellationService from './CancellationService.js';
/**
 * Admin Booking Service
 *
 * View and manage all bookings:
 * - List with filters (status, mentor, mentee, date range)
 * - Booking detail with full context
 * - Admin status override
 * - Admin-initiated cancellation with refund
 */

import { prisma } from '../config/database.js';
import { razorpayInstance } from '../config/razorpay.js';
import { cashfreeMode, requireCashfree, toMinor } from '../config/cashfree.js';
import { canTransition } from '../utils/bookingStateMachine.js';
import walletService from '../services/WalletService.js';
import emailService from './EmailService.js';

const overrideStatuses = [
  'CONFIRMED', 'COMPLETED', 'CANCELLED_BY_MENTOR', 'CANCELLED_BY_MENTEE',
  'NO_SHOW_MENTOR', 'NO_SHOW_MENTEE', 'REFUND_INITIATED', 'REFUND_COMPLETED',
];
const attendanceStatuses = ['COMPLETED', 'NO_SHOW_MENTOR', 'NO_SHOW_MENTEE'];
const activeRefundStatuses = ['REQUESTED', 'PENDING'];
const capturedStatuses = ['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED'];

function canSetCashfreeAttendanceStatus(booking) {
  return Boolean(booking.payment?.providerPaymentId) && ['CONFIRMED', 'IN_PROGRESS'].includes(booking.status) &&
    !booking.payment.needsRefundReview && !booking.payment.disputed && booking.endTime <= new Date();
}

function refundPolicy(payment, remainingMinor, refundProcessing) {
  if (!payment || !capturedStatuses.includes(payment.paymentStatus)) return 'There is no captured payment to refund.';
  if (!remainingMinor) return 'This payment has been fully refunded.';
  if (refundProcessing) return 'A refund is already in progress.';
  if (payment.provider === 'CASHFREE') {
    if (payment.disputed) return 'Resolve the payment dispute before requesting a refund.';
    if (!payment.providerPaymentId || !payment.providerOrderId) return 'Cashfree has not verified this payment.';
    if (payment.payoutAllocations?.length) return 'Resolve the mentor withdrawal for this booking before requesting a refund.';
    try {
      requireCashfree('refund');
      if (payment.providerMode !== cashfreeMode()) return 'This payment belongs to a different Cashfree environment.';
    } catch (error) {
      return error.message;
    }
  } else if (!razorpayInstance || !payment.razorpayPaymentId) {
    return 'This legacy payment is unavailable for another refund here.';
  }
  return null;
}

const paymentSummarySelect = {
  id: true, provider: true, amount: true, amountMinor: true, paymentStatus: true,
  platformFee: true, mentorAmount: true, paidAt: true, currency: true,
  refundedAmount: true, refundedMinor: true, disputed: true, needsRefundReview: true,
};

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class AdminBookingService {
  /**
   * List all bookings with pagination, filters, and search.
   */
  async listBookings({ page = 1, limit = 20, status, mentorProfileId, menteeId, from, to, search, sort } = {}) {
    const where = {};

    if (status) where.status = status;
    if (mentorProfileId) where.mentorProfileId = mentorProfileId;
    if (menteeId) where.menteeId = menteeId;

    if (from || to) {
      where.startTime = {};
      if (from) where.startTime.gte = new Date(from);
      if (to) where.startTime.lte = new Date(to);
    }

    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { mentee: { name: { contains: search, mode: 'insensitive' } } },
        { mentorProfile: { user: { name: { contains: search, mode: 'insensitive' } } } },
      ];
    }

    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          mentee: { select: { id: true, name: true, email: true, profilePicture: true } },
          mentorProfile: {
            select: { id: true, user: { select: { name: true, email: true, profilePicture: true } } },
          },
          mentorService: { select: { title: true, price: true, durationMinutes: true } },
          payment: {
            select: {
              ...paymentSummarySelect,
              refunds: { where: { status: { in: activeRefundStatuses } }, take: 1, select: { status: true } },
            },
          },
        },
        orderBy: sort === 'schedule' ? [{ startTime: 'desc' }, { id: 'desc' }] : { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);

    return {
      bookings: bookings.map(this._mapBooking),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Full booking detail with payment, attendance, review, feedback.
   */
  async getBookingDetail(bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        mentee: { select: { id: true, name: true, email: true, profilePicture: true, role: true, menteeProfile: { select: { id: true } } } },
        mentorProfile: {
          include: { user: { select: { id: true, name: true, email: true, profilePicture: true, role: true, isActive: true, deletedAt: true } } },
        },
        mentorService: { select: { title: true, price: true, durationMinutes: true } },
        payment: {
          select: {
            ...paymentSummarySelect,
            providerMode: true, providerOrderId: true, providerPaymentId: true, providerCheckedAt: true,
            razorpayOrderId: true, razorpayPaymentId: true, razorpayRefundId: true, refundReason: true,
            refunds: {
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              select: {
                id: true, providerRefundId: true, amountMinor: true, reason: true, status: true,
                providerStatus: true, requestedSpeed: true, acceptedSpeed: true, processedSpeed: true,
                createdAt: true, updatedAt: true,
              },
            },
            payoutAllocations: {
              where: { payout: { status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } } },
              take: 1,
              select: { payoutId: true },
            },
          },
        },
        sharedDocuments: {
          orderBy: { createdAt: 'asc' },
          select: { document: { select: { id: true, name: true, type: true, targetCollege: true, fileUrl: true } } },
        },
        review: {
          include: { author: { select: { name: true } } },
        },
        feedback: true,
        attendance: true,
        parentBooking: { select: { id: true, status: true, startTime: true } },
        rescheduledBookings: { select: { id: true, status: true, startTime: true } },
      },
    });

    if (!booking) throw createServiceError(404, 'Booking not found');

    const sharedFeedback = booking.sharedFeedbackBookingId ? await prisma.sessionFeedback.findFirst({
      where: {
        bookingId: booking.sharedFeedbackBookingId,
        booking: { menteeId: booking.menteeId, mentorProfileId: booking.mentorProfileId },
      },
      select: { strengths: true, weaknesses: true, recommendations: true, createdAt: true },
    }) : null;
    return this._mapBookingDetail(booking, sharedFeedback);
  }

  /**
   * Admin override booking status.
   */
  async overrideStatus(bookingId, { status, adminNote }) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, status: true, notes: true, endTime: true, payment: true },
    });

    if (!booking) throw createServiceError(404, 'Booking not found');

    if (!overrideStatuses.includes(status)) {
      throw createServiceError(400, `Invalid target status: ${status}`);
    }

    if (['CANCELLED_BY_MENTOR', 'CANCELLED_BY_MENTEE'].includes(status)) {
      throw createServiceError(409, 'Use the cancellation action to apply the booking refund');
    }
    if (['REFUND_INITIATED', 'REFUND_COMPLETED'].includes(status) ||
        (status === 'CONFIRMED' && booking.payment)) {
      throw createServiceError(409, 'This status requires payment provider verification');
    }
    if (!['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS'].includes(booking.status)) {
      throw createServiceError(409, 'This booking can no longer be changed');
    }
    if (booking.payment?.provider === 'CASHFREE') {
      if (!canSetCashfreeAttendanceStatus(booking)) {
        throw createServiceError(409, 'Only verified bookings that have ended can be marked complete or as a no-show');
      }
    }

    const newlyCompleted = status === 'COMPLETED' && booking.status !== 'COMPLETED';
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.booking.update({
        where: { id: bookingId, status: booking.status },
        data: {
          status,
          notes: adminNote ? `[Admin Override] ${adminNote} (was: ${booking.status})` : booking.notes,
        },
        select: { id: true, status: true },
      });
      if (newlyCompleted) await emailService.sendSessionCompletedEmails(bookingId, tx);
      return result;
    });

    if (newlyCompleted) {
      await walletService.releaseEarningsForCompletedBooking(bookingId);
    }

    return {
      id: updated.id,
      previousStatus: booking.status,
      newStatus: updated.status,
      adminNote: adminNote || null,
      message: `Booking status changed from ${booking.status} to ${status}`,
    };
  }

  /**
   * Admin-initiated cancellation with full refund processing.
   */
  async adminCancel(bookingId, { reason } = {}) {
    const result = await cancellationService.cancelByAdmin(bookingId, reason);
    return {
      ...result, message: 'Booking cancelled by admin',
      refundInitiated: result.refund.eligible, refundStatus: result.refund.status,
    };
  }

  _mapBooking(b) {
    const payment = b.payment;
    return {
      id: b.id,
      status: b.status,
      startTime: b.startTime,
      endTime: b.endTime,
      meetingLink: b.meetingLink,
      purposeOfCall: b.purposeOfCall,
      cancelledReason: b.cancelledReason,
      cancelledBy: b.cancelledBy,
      createdAt: b.createdAt,
      mentee: b.mentee ? { id: b.mentee.id, name: b.mentee.name, email: b.mentee.email, profilePicture: b.mentee.profilePicture } : null,
      mentor: b.mentorProfile
        ? { id: b.mentorProfile.id, name: b.mentorProfile.user?.name, email: b.mentorProfile.user?.email, profilePicture: b.mentorProfile.user?.profilePicture }
        : null,
      service: b.mentorService
        ? { title: b.mentorService.title, price: payment?.amount ?? b.mentorService.price, duration: (+b.endTime - +b.startTime) / 60000 }
        : null,
      payment: payment
        ? {
            id: payment.id,
            amount: payment.amount,
            amountMinor: payment.amountMinor ?? toMinor(payment.amount),
            status: payment.paymentStatus,
            provider: payment.provider,
            currency: payment.currency,
            platformFee: payment.platformFee,
            mentorAmount: payment.mentorAmount,
            paidAt: payment.paidAt,
            refundedAmount: payment.refundedAmount,
            refundedMinor: payment.refundedMinor,
            refundProcessing: Boolean(payment.refunds?.some(({ status }) => activeRefundStatuses.includes(status))),
            needsRefundReview: payment.needsRefundReview,
            disputed: payment.disputed,
          }
        : null,
    };
  }

  _mapBookingDetail(b, sharedFeedback) {
    const summary = this._mapBooking(b);
    const payment = b.payment;
    const paidMinor = capturedStatuses.includes(payment?.paymentStatus) ? summary.payment.amountMinor : 0;
    const legacy = payment?.provider === 'RAZORPAY';
    const refundedMinor = Math.min(paidMinor, Math.max(0, legacy
      ? toMinor(payment.refundedAmount ?? (payment.paymentStatus === 'REFUNDED' ? payment.amount : 0))
      : payment?.refundedMinor ?? (payment?.refunds ?? []).reduce((total, refund) => total + (refund.status === 'SUCCEEDED' ? refund.amountMinor : 0), 0)));
    const remainingMinor = paidMinor - refundedMinor;
    const refundProcessing = Boolean(summary.payment?.refundProcessing);
    const refundBlockedReason = refundPolicy(payment, remainingMinor, refundProcessing);
    const cashfree = payment?.provider === 'CASHFREE';
    const cancelRefundMinor = remainingMinor;
    const canCancel = b.status === 'IN_PROGRESS' || canTransition(b.status, 'CANCELLED_BY_MENTEE');
    const cancelBlockedReason = !canCancel && b.cancelledBy !== 'ADMIN'
      ? 'This booking can no longer be cancelled.'
      : refundProcessing ? 'A refund is already in progress.'
      : payment?.disputed && remainingMinor > 0 ? refundBlockedReason : null;
    return {
      ...summary,
      notes: b.notes,
      updatedAt: b.updatedAt,
      menteePhone: b.menteePhone,
      menteeEmail: b.menteeEmail,
      discussionTopic: b.discussionTopic,
      specificQuestions: b.specificQuestions,
      shareProfile: b.shareProfile,
      menteeProfileAvailable: b.mentee?.role === 'MENTEE' && Boolean(b.mentee?.menteeProfile),
      mentorProfilePublic: b.mentorProfile?.searchProfileEnabled && b.mentorProfile.isVerified &&
        b.mentorProfile.approvalStatus === 'APPROVED' && b.mentorProfile.user?.role === 'MENTOR' &&
        b.mentorProfile.user.isActive && !b.mentorProfile.user.deletedAt,
      mentorUserId: b.mentorProfile?.user?.id,
      mentorServiceId: b.mentorServiceId,
      sharedDocuments: b.sharedDocuments.map(({ document }) => document),
      sharedFeedback,
      payment: payment ? {
        ...summary.payment,
        paymentStatus: payment.paymentStatus,
        providerMode: payment.providerMode,
        providerOrderId: payment.providerOrderId || payment.razorpayOrderId,
        providerPaymentId: payment.providerPaymentId || payment.razorpayPaymentId,
        providerCheckedAt: payment.providerCheckedAt,
        legacyRefundId: payment.razorpayRefundId,
        legacyRefundReason: legacy ? payment.refundReason : null,
        refunds: payment.refunds,
        paidMinor, refundedMinor, remainingMinor,
      } : null,
      actions: {
        statusOptions: cashfree ? (canSetCashfreeAttendanceStatus(b) ? attendanceStatuses : [])
          : ['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status)
            ? [...attendanceStatuses, ...(!payment ? ['CONFIRMED'] : [])].filter((status) => status !== b.status) : [],
        cancel: { blockedReason: cancelBlockedReason, refundMinor: cancelRefundMinor },
        refund: { blockedReason: refundBlockedReason, maxMinor: refundBlockedReason ? 0 : remainingMinor },
      },
      review: b.review
        ? {
            id: b.review.id,
            rating: b.review.rating,
            review: b.review.review,
            author: b.review.author?.name,
            createdAt: b.review.createdAt,
          }
        : null,
      feedback: b.feedback || null,
      attendance: b.attendance || null,
      parentBooking: b.parentBooking || null,
      rescheduledBookings: b.rescheduledBookings || [],
    };
  }
}

export default new AdminBookingService();
