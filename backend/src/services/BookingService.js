import { beginCashfreeCheckout } from './cashfree/checkout.js';
import { latestPublicRefund } from './cashfree/refunds.js';
import cancellationService from './CancellationService.js';
import bookingServiceV2 from './v2/BookingService.js';
import { prisma } from '../config/database.js';
import { paidBookingWhere, visibleBookingWhere } from '../utils/paidBooking.js';
import {
  createBookingSchema,
  cancelBookingSchema,
  availableSlotsQuerySchema,
  bookingIdParamSchema,
  mentorIdParamSchema,
} from '../validators/booking.validator.js';
import slotQueryService from './v2/SlotQueryService.js';
import { utcToIst } from '../utils/timezoneUtils.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Map a raw Booking record to a clean API shape.
 */
function mapBooking(b) {
  return {
    id: b.id,
    status: b.status,
    startTime: b.startTime,
    endTime: b.endTime,
    meetingLink: b.meetingLink,
    purposeOfCall: b.purposeOfCall,
    notes: b.notes,
    cancelledReason: b.cancelledReason,
    service: b.mentorService
      ? {
          id: b.mentorService.id,
          serviceName: b.mentorService.service?.name,
          serviceSlug: b.mentorService.service?.slug,
          price: b.mentorService.price,
          durationMinutes: b.mentorService.durationMinutes,
        }
      : null,
    mentee: b.mentee
      ? {
          id: b.mentee.id,
          name: b.mentee.name,
          email: b.mentee.email,
          profilePicture: b.mentee.profilePicture,
        }
      : null,
    mentor: b.mentorProfile
      ? {
          id: b.mentorProfile.id,
          name: b.mentorProfile.user?.name,
          profilePicture: b.mentorProfile.user?.profilePicture,
        }
      : null,
    payment: b.payment
      ? {
          id: b.payment.id,
          amount: b.payment.amount,
          paymentStatus: b.payment.paymentStatus,
          paidAt: b.payment.paidAt,
          currency: b.payment.currency,
        }
      : null,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

const bookingInclude = {
  mentee: {
    select: { id: true, name: true, email: true, profilePicture: true },
  },
  mentorProfile: {
    include: {
      user: { select: { name: true, profilePicture: true } },
    },
  },
    payment: {
    select: { id: true, amount: true, paymentStatus: true, paidAt: true, currency: true },
  },
};

// ─── Service ─────────────────────────────────────────────────────────────────

class BookingService {
  /**
   * PUBLIC — Get available slots for a mentor, filtered by service and date.
   *
   * Uses the new on-demand slot generation from AvailabilityWindows.
   */
  async getAvailableSlots(mentorId, query) {
    const { mentorId: validMentorId } = mentorIdParamSchema.parse({ mentorId });
    const { serviceType: serviceSlug, date } = availableSlotsQuerySchema.parse(query);

    const services = await prisma.mentorService.findMany({
      where: { mentorProfileId: validMentorId, isActive: true },
    });
    const mentorService = services.find(({ id, title }) =>
      id === serviceSlug || title?.toLowerCase().replace(/\s+/g, '-') === serviceSlug,
    );
    if (!mentorService) throw createServiceError(404, 'This mentor does not offer this service');
    const result = await slotQueryService.getSlots(validMentorId, { serviceId: mentorService.id, date });
    return { ...result, slots: result.slots.map((slot) => ({ ...slot, isAvailable: true })) };
  }

  /**
   * POST — Initiate a booking with payment.
   */
  async initiateBooking(menteeId, payload) {
    const data = createBookingSchema.parse(payload);

    const startTimeUtc = new Date(data.startTime);
    const endTimeUtc = new Date(data.endTime);

    if (Number.isNaN(startTimeUtc.getTime()) || Number.isNaN(endTimeUtc.getTime()) || startTimeUtc <= new Date()) {
      throw createServiceError(400, 'Cannot book a slot in the past');
    }

    // Verify mentor service exists
    const service = await prisma.mentorService.findFirst({
      where: {
        id: data.mentorServiceId,
        mentorProfileId: data.mentorProfileId,
        isActive: true,
      },
          });

    if (!service) {
      throw createServiceError(404, 'Service not found or inactive');
    }

    // Prevent self-booking
    const mentorProfile = await prisma.mentorProfile.findUnique({
      where: { id: data.mentorProfileId, user: { role: 'MENTOR', isActive: true, deletedAt: null } },
      select: { userId: true, approvalStatus: true, isVerified: true },
    });

    if (!mentorProfile || mentorProfile.approvalStatus !== 'APPROVED' || !mentorProfile.isVerified) {
      throw createServiceError(404, 'Mentor is not available for booking');
    }

    if (mentorProfile?.userId === menteeId) {
      throw createServiceError(400, 'You cannot book your own session');
    }

    if (endTimeUtc.getTime() - startTimeUtc.getTime() !== service.durationMinutes * 60 * 1000) {
      throw createServiceError(400, `Slot duration must be ${service.durationMinutes} minutes for this service`);
    }

    return beginCashfreeCheckout({
      ...data, menteeId, startTime: startTimeUtc, endTime: endTimeUtc,
    }, service.price, data.checkoutRequestId, (db) => bookingServiceV2.assertSlotAvailable({
      mentorProfileId: data.mentorProfileId, mentorService: service, startTimeUtc, endTimeUtc, db,
    }));
  }

  /**
   * POST — Cancel a booking.
   * Only PENDING or CONFIRMED bookings can be cancelled.
   */
  async cancelBooking(userId, bookingId, payload) {
    const { bookingId: validId } = bookingIdParamSchema.parse({ bookingId });
    const { cancelledReason } = cancelBookingSchema.parse(payload);

    await cancellationService.cancelBooking(userId, validId, { reason: cancelledReason });
    const updated = await prisma.booking.findUnique({ where: { id: validId }, include: bookingInclude });
    return mapBooking(updated);
  }

  /**
   * GET — Get mentee's sessions (upcoming + past).
   * Return sessions separately from the private checkout refresh signal.
   * Uses select (not include) to pull only what the frontend needs.
   */
  async getMenteeSessions(menteeId) {
    const now = new Date();

    const sessionSelect = {
      id: true,
      status: true,
      startTime: true,
      endTime: true,
      meetingLink: true,
      purposeOfCall: true,
      notes: true,
      menteePhone: true,
      menteeEmail: true,
      discussionTopic: true,
      specificQuestions: true,
      cancelledReason: true,
      createdAt: true,
      mentorService: {
        select: { id: true, title: true, durationMinutes: true, price: true },
      },
      mentorProfile: {
        select: {
          id: true,
          user: { select: { name: true, profilePicture: true } },
        },
      },
      payment: {
        select: {
          id: true, amount: true, paymentStatus: true, paidAt: true, currency: true,
          provider: true, checkoutExpiresAt: true, needsRefundReview: true, refundedAmount: true,
          refunds: latestPublicRefund,
        },
      },
      review: {
        select: { id: true, rating: true, review: true, createdAt: true },
      },
      feedback: {
        select: { id: true, strengths: true, weaknesses: true, recommendations: true, createdAt: true },
      },
    };

    const [upcomingRaw, pastRaw, holds] = await prisma.$transaction([
      // Upcoming: confirmed + future, ascending
      prisma.booking.findMany({
        where: {
          menteeId,
          ...paidBookingWhere,
          status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
          endTime: { gt: now },
        },
        select: sessionSelect,
        orderBy: { startTime: 'asc' },
      }),
      // Past: completed/cancelled or past confirmed, descending
      prisma.booking.findMany({
        where: {
          menteeId,
          ...paidBookingWhere,
          OR: [
            { status: { in: [
              'COMPLETED', 'CANCELLED_BY_MENTOR', 'CANCELLED_BY_MENTEE',
              'REFUND_INITIATED', 'REFUND_COMPLETED', 'NO_SHOW_MENTOR', 'NO_SHOW_MENTEE',
            ] } },
            { status: { in: ['CONFIRMED', 'IN_PROGRESS'] }, endTime: { lte: now } },
          ],
        },
        select: sessionSelect,
        orderBy: { startTime: 'desc' },
      }),
      // Even a first-time mentee with an empty list needs confirmation updates.
      prisma.checkoutHold.findMany({
        where: { menteeId, payment: { paymentStatus: 'PENDING', checkoutExpiresAt: { gt: now } } },
        select: { mentorProfileId: true }, distinct: ['mentorProfileId'],
      }),
    ], { isolationLevel: 'RepeatableRead' });

    const mapSession = (b) => ({
      id: b.id,
      status: b.status,
      mentorName: b.mentorProfile?.user?.name || 'Mentor',
      mentorPicture: b.mentorProfile?.user?.profilePicture || null,
      mentorProfileId: b.mentorProfile?.id || null,
      mentorServiceId: b.mentorService?.id || null,
      serviceType: b.mentorService?.title || 'Session',
      durationMinutes: (+b.endTime - +b.startTime) / 60000,
      price: b.payment?.amount ?? b.mentorService?.price ?? 0,
      startTime: b.startTime,
      endTime: b.endTime,
      meetingLink: b.meetingLink,
      purposeOfCall: b.purposeOfCall,
      notes: b.notes,
      menteePhone: b.menteePhone,
      menteeEmail: b.menteeEmail,
      discussionTopic: b.discussionTopic,
      specificQuestions: b.specificQuestions,
      cancelledReason: b.cancelledReason,
      payment: b.payment || null,
      review: b.review || null,
      feedback: b.feedback || null,
      createdAt: b.createdAt,
    });

    return {
      upcoming: upcomingRaw.map(mapSession),
      past: pastRaw.map(mapSession),
      checkoutMentorIds: holds.map(h => h.mentorProfileId),
    };
  }

  /**
   * GET — Get a single booking by ID (for mentee or mentor).
   */
  async getBookingById(userId, bookingId) {
    const { bookingId: validId } = bookingIdParamSchema.parse({ bookingId });

    const booking = await prisma.booking.findUnique({
      where: { id: validId, ...visibleBookingWhere(userId) },
      include: bookingInclude,
    });

    if (!booking) throw createServiceError(404, 'Booking not found');

    // Verify access: must be the mentee or the mentor
    const isMentee = booking.menteeId === userId;
    const isMentor = booking.mentorProfile?.userId === userId;
    if (!isMentee && !isMentor) {
      throw createServiceError(403, 'Not authorized to view this booking');
    }

    return mapBooking(booking);
  }
}

export default new BookingService();
