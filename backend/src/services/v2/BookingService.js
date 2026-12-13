/**
 * Booking Service (v2)
 *
 * POST   /bookings          — create a booking with conflict guard
 * PATCH  /bookings/:id/cancel    — cancel a booking
 * PATCH  /bookings/:id/reschedule — reschedule with conflict guard
 * GET    /bookings/:id      — get a single booking
 */

import { prisma } from '../../config/database.js';
import {
  createBookingSchema,
  cancelBookingSchema,
  rescheduleBookingSchema,
  bookingIdParamSchema,
} from '../../validators/v2.validator.js';
import { checkConflictWithLock } from '../../utils/conflictGuard.js';
import { istToUtc, utcToIst, utcToIstDateString } from '../../utils/timezoneUtils.js';
import { emitSlotUpdate } from '../../config/socket.js';
import { beginCashfreeCheckout } from '../cashfree/checkout.js';
import cancellationService from '../CancellationService.js';
import emailService from '../EmailService.js';
import { assertCheckoutAvailable } from '../MaintenanceService.js';
import slotQueryService from './SlotQueryService.js';

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

async function getCalendarRevision(tx, booking) {
  if (!booking.parentBookingId) return { inviteBookingId: booking.id, sequence: 1 };

  const history = await tx.$queryRaw`
    WITH RECURSIVE history AS (
      SELECT id, "parentBookingId", "createdAt", 0 AS depth
      FROM "Booking" WHERE id = ${booking.id}
      UNION ALL
      SELECT parent.id, parent."parentBookingId", parent."createdAt", history.depth + 1
      FROM "Booking" parent JOIN history ON parent.id = history."parentBookingId"
    )
    SELECT id, "createdAt", depth FROM history ORDER BY depth
  `;
  // Legacy unpaid bookings could move before payment. Their first invite used
  // the booking ID that was active when payment was confirmed.
  const paidAt = booking.payment?.paidAt;
  const original = (paidAt && history.find(({ createdAt }) => createdAt <= paidAt)) || history.at(-1);
  return { inviteBookingId: original.id, sequence: original.depth + 1 };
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
  mentorService: {
    select: { id: true, title: true, price: true, durationMinutes: true },
  },
    payment: {
    select: { id: true, amount: true, paymentStatus: true, paidAt: true, currency: true },
  },
};

function mapBooking(b) {
  return {
    id: b.id,
    startTime: utcToIst(b.startTime),
    endTime: utcToIst(b.endTime),
    status: b.status,
    paymentId: b.paymentId,
    meetingLink: b.meetingLink,
    purposeOfCall: b.purposeOfCall,
    notes: b.notes,
    cancelledReason: b.cancelledReason,
    menteePhone: b.menteePhone,
    menteeEmail: b.menteeEmail,
    discussionTopic: b.discussionTopic,
    specificQuestions: b.specificQuestions,
    service: b.mentorService
      ? {
          id: b.mentorService.id,
          serviceName: b.mentorService.title,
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
    payment: b.payment || null,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

class BookingServiceV2 {
  /**
   * POST /bookings
   *
   * Creates a booking with SELECT FOR UPDATE conflict guard.
   * Times are received in IST, converted to UTC for storage.
   */
  async createBooking(menteeId, payload) {
    const data = createBookingSchema.parse(payload);

    // Convert IST → UTC
    const startTimeUtc = istToUtc(data.startTime);
    const endTimeUtc = istToUtc(data.endTime);

    // Validate time is in the future
    const now = new Date();
    if (startTimeUtc <= now) {
      throw createServiceError(400, 'Cannot book a slot in the past');
    }

    // Verify mentor service exists and is active
    const mentorService = await prisma.mentorService.findFirst({
      where: {
        id: data.mentorServiceId,
        mentorProfileId: data.mentorProfileId,
        isActive: true,
      },
          });

    if (!mentorService) {
      throw createServiceError(404, 'Service not found or inactive for this mentor');
    }

    // Verify the slot duration matches the service config
    const expectedDuration = mentorService.durationMinutes * 60 * 1000;
    const actualDuration = endTimeUtc.getTime() - startTimeUtc.getTime();
    if (actualDuration !== expectedDuration) {
      throw createServiceError(
        400,
        `Slot duration must be ${mentorService.durationMinutes} minutes for this service`
      );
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

    const checkout = await beginCashfreeCheckout({
      ...data, menteeId, startTime: startTimeUtc, endTime: endTimeUtc,
    }, mentorService.price, data.checkoutRequestId, () => this.assertSlotAvailable({
      mentorProfileId: data.mentorProfileId, mentorService, startTimeUtc, endTimeUtc,
    }));
    const booking = await prisma.booking.findUnique({ where: { id: checkout.bookingId }, include: bookingInclude });
    return { ...checkout, booking: mapBooking(booking) };
  }

  /**
   * PATCH /bookings/:id/cancel
   * Both mentor and mentee can cancel — delegates to CancellationService.
   */
  async cancelBooking(userId, bookingId, payload = {}) {
    const { id: validId } = bookingIdParamSchema.parse({ id: bookingId });
    const { cancelledReason } = cancelBookingSchema.parse(payload);

    return cancellationService.cancelBooking(userId, validId, {
      reason: cancelledReason,
    });
  }

  /**
   * PATCH /bookings/:id/reschedule
   * Creates a child booking instead of mutating the original.
   * Original booking is marked RESCHEDULE_ACCEPTED.
   */
  async rescheduleBooking(userId, bookingId, payload) {
    const { id: validId } = bookingIdParamSchema.parse({ id: bookingId });
    const { startTime, endTime } = rescheduleBookingSchema.parse(payload);

    // Convert IST → UTC
    const newStartUtc = istToUtc(startTime);
    const newEndUtc = istToUtc(endTime);

    // Validate future time
    if (newStartUtc <= new Date()) {
      throw createServiceError(400, 'Cannot reschedule to a past time');
    }

    // Verify user is authorized (mentee or mentor)
    const existing = await prisma.booking.findUnique({
      where: { id: validId },
      include: {
        mentee: { select: { name: true, email: true } },
        mentorProfile: { select: { userId: true, user: { select: { name: true, email: true } } } },
        mentorService: {
          select: {
            id: true,
            title: true,
            durationMinutes: true,
            bufferMinutes: true,
            price: true,
          },
        },
        sharedDocuments: { select: { documentId: true } },
        payment: true,
      },
    });

    if (!existing) throw createServiceError(404, 'Booking not found');

    const isMentee = existing.menteeId === userId;
    const isMentor = existing.mentorProfile.userId === userId;
    if (!isMentee && !isMentor) {
      throw createServiceError(403, 'Not authorized to reschedule this booking');
    }

    if (existing.payment?.provider === 'CASHFREE' && existing.status === 'PAYMENT_PENDING') {
      throw createServiceError(409, 'Complete or cancel the pending checkout before rescheduling');
    }

    // Only CONFIRMED and PAYMENT_PENDING can be rescheduled
    if (!['PAYMENT_PENDING', 'CONFIRMED'].includes(existing.status)) {
      throw createServiceError(400, `Cannot reschedule a booking with status: ${existing.status}`);
    }

    if (!existing.mentorService) {
      throw createServiceError(404, 'Mentor service not found for this booking');
    }

    const expectedDuration = existing.mentorService.durationMinutes * 60 * 1000;
    const actualDuration = newEndUtc.getTime() - newStartUtc.getTime();
    if (actualDuration !== expectedDuration) {
      throw createServiceError(
        400,
        `Slot duration must be ${existing.mentorService.durationMinutes} minutes for this service`
      );
    }

    await this.assertSlotAvailable({
      mentorProfileId: existing.mentorProfileId,
      mentorService: existing.mentorService,
      startTimeUtc: newStartUtc,
      endTimeUtc: newEndUtc,
      excludeBookingId: validId,
    });

    // Create child booking + mark original as rescheduled (atomic, with conflict guard)
    const childBooking = await prisma.$transaction(async (tx) => {
      // 0. SELECT FOR UPDATE conflict guard — prevents race-condition double-bookings
      const conflicts = await checkConflictWithLock(
        tx,
        existing.mentorProfileId,
        newStartUtc,
        newEndUtc,
        validId // exclude original booking
      );

      if (conflicts.length > 0) {
        const err = new Error('New time slot conflicts with an existing booking');
        err.statusCode = 409;
        err.conflicts = conflicts.map((c) => ({
          bookingId: c.id,
          startTime: c.startTime,
          endTime: c.endTime,
          status: c.status,
        }));
        throw err;
      }

      // 1. Mark original as RESCHEDULE_ACCEPTED
      const updated = await tx.booking.updateMany({
        where: { id: validId, status: existing.status },
        data: { status: 'RESCHEDULE_ACCEPTED' },
      });
      if (!updated.count) throw createServiceError(409, 'Booking status changed. Refresh and try again.');

      // 2. Create the replacement booking with the existing session details.
      const child = await tx.booking.create({
        data: {
          menteeId: existing.menteeId,
          mentorProfileId: existing.mentorProfileId,
          mentorServiceId: existing.mentorServiceId,
          startTime: newStartUtc,
          endTime: newEndUtc,
          status: existing.status, // Keep same status (CONFIRMED or PAYMENT_PENDING)
          paymentId: existing.paymentId,
          purposeOfCall: existing.purposeOfCall,
          notes: existing.notes,
          menteePhone: existing.menteePhone,
          menteeEmail: existing.menteeEmail,
          discussionTopic: existing.discussionTopic,
          specificQuestions: existing.specificQuestions,
          shareProfile: existing.shareProfile,
          sharedFeedbackBookingId: existing.sharedFeedbackBookingId,
          ...(existing.sharedDocuments.length > 0 && {
            sharedDocuments: { createMany: { data: existing.sharedDocuments } },
          }),
          parentBookingId: validId,
        },
      });

      // 3. Transfer payment reference to child if it exists
      if (existing.payment) {
        await tx.payment.update({
          where: { id: existing.payment.id },
          data: { bookingId: child.id },
        });
      }

      const meetingLink = `/meeting/${child.id}`;
      await tx.booking.update({
        where: { id: child.id },
        data: { meetingLink },
      });

      if (child.status === 'CONFIRMED') {
        const calendarRevision = await getCalendarRevision(tx, existing);
        await emailService.sendBookingRescheduledEmails({
          ...calendarRevision,
          bookingId: child.id,
          mentee: { ...existing.mentee, email: child.menteeEmail || existing.mentee?.email },
          mentor: existing.mentorProfile.user,
          serviceName: existing.mentorService.title,
          previousStartTime: existing.startTime,
          startTime: child.startTime,
          endTime: child.endTime,
          meetingLink,
        }, tx);
      }

      return child;
    }, { isolationLevel: 'Serializable' }).catch((error) => {
      if (error.code === 'P2034' || error.meta?.code === '40001') {
        throw createServiceError(409, 'The slot or booking changed. Refresh and choose an available time.');
      }
      throw error;
    });

    // Emit slot updates
    emitSlotUpdate(existing.mentorProfileId, {
      startTime: utcToIst(existing.startTime),
      endTime: utcToIst(existing.endTime),
      serviceId: existing.mentorServiceId,
      action: 'released',
    });

    emitSlotUpdate(existing.mentorProfileId, {
      startTime: utcToIst(newStartUtc),
      endTime: utcToIst(newEndUtc),
      serviceId: existing.mentorServiceId,
      action: 'taken',
    });

    // Fetch full child booking
    const fullBooking = await prisma.booking.findUnique({
      where: { id: childBooking.id },
      include: bookingInclude,
    });

    return mapBooking(fullBooking);
  }

  async assertSlotAvailable({ mentorProfileId, mentorService, startTimeUtc, endTimeUtc, excludeBookingId = null }) {
    const date = utcToIstDateString(startTimeUtc);
    const { slots, message } = await slotQueryService.findAvailableSlots(
      mentorProfileId, mentorService, date, { excludeBookingId },
    );
    const match = slots.some((slot) =>
      Date.parse(slot.startTime) === +startTimeUtc && Date.parse(slot.endTime) === +endTimeUtc,
    );

    if (!match) {
      throw createServiceError(400, message || 'Selected slot is not available');
    }
  }

  /**
   * GET /bookings/:id
   */
  async getBookingById(userId, bookingId) {
    const { id: validId } = bookingIdParamSchema.parse({ id: bookingId });

    const booking = await prisma.booking.findUnique({
      where: { id: validId },
      include: bookingInclude,
    });

    if (!booking) throw createServiceError(404, 'Booking not found');

    const isMentee = booking.menteeId === userId;
    const isMentor = booking.mentorProfile?.userId === userId;
    if (!isMentee && !isMentor) {
      throw createServiceError(403, 'Not authorized to view this booking');
    }

    return mapBooking(booking);
  }
}

export default new BookingServiceV2();
