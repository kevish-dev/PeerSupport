/**
 * SlotQuery Service (v2)
 *
 * GET /mentors/:id/slots?serviceId=&date=
 *
 * Generates available slots on-demand:
 * 1. Find the mentor's availability windows for the given date.
 * 2. Filter windows that offer the requested service.
 * 3. Get the service's duration and buffer config.
 * 4. Fetch all PENDING/CONFIRMED bookings for the mentor on that date.
 * 5. Run the slot generation algorithm.
 * 6. Return slots in IST.
 */

import { prisma } from '../../config/database.js';
import { visibleBookingWhere } from '../../utils/paidBooking.js';
import { activeMentorAccount } from '../../utils/mentorApproval.js';
import { activeRefundStatuses } from '../cashfree/refunds.js';
import { CASHFREE_CHECKOUT_MINUTES } from '../../config/cashfree.js';
import { slotsQuerySchema, mentorIdParamSchema } from '../../validators/v2.validator.js';
import { generateSlots } from '../../utils/slotGenerator.js';
import { ACTIVE_STATUSES } from '../../utils/bookingStateMachine.js';
import { activeHolds } from '../../utils/conflictGuard.js';
import { dateTimeToTimeString, getDayOfWeekFromDate } from '../../utils/timeUtils.js';
import { istTimeAndDateToUtc, istToUtc, utcToIst } from '../../utils/timezoneUtils.js';

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class SlotQueryService {
  /**
   * Generate available slots for a mentor + service + date.
   *
   * @param {string} mentorProfileId
   * @param {Object} query - { serviceId, date }
   * @returns {Promise<{ slots: Array<{ startTime: string, endTime: string }>, service: Object }>}
   */
  async getSlots(mentorProfileId, query, userId) {
    const { id: validMentorId } = mentorIdParamSchema.parse({ id: mentorProfileId });
    const { serviceId, date, rescheduleBookingId } = slotsQuerySchema.parse(query);
    if (rescheduleBookingId) {
      const booking = await this.getReschedulableBooking(userId, rescheduleBookingId);
      if (booking.mentorProfileId !== validMentorId || booking.mentorServiceId !== serviceId) {
        throw createServiceError(400, 'Choose a slot for the mentor and service on this booking');
      }
      return this.findAvailableSlots(validMentorId, this.rescheduleService(booking), date, {
        excludeBookingId: booking.id, reschedule: true,
      });
    }

    // 1. Verify the mentor profile exists
    const mentorProfile = await prisma.mentorProfile.findUnique({
      where: { id: validMentorId, user: activeMentorAccount },
      select: { id: true, approvalStatus: true, isVerified: true },
    });

    if (!mentorProfile || mentorProfile.approvalStatus !== 'APPROVED' || !mentorProfile.isVerified) {
      throw createServiceError(404, 'Mentor not found');
    }

    // 2. Find the mentor's service config for the requested service
    const mentorService = await prisma.mentorService.findFirst({
      where: {
        mentorProfileId: validMentorId,
        id: serviceId,
        isActive: true,
      },
          });

    if (!mentorService) {
      throw createServiceError(404, 'This mentor does not offer this service or it is inactive');
    }

    return this.findAvailableSlots(validMentorId, mentorService, date);
  }

  async getReschedulableBooking(userId, bookingId, db = prisma) {
    const booking = await db.booking.findUnique({
      where: { id: bookingId, ...visibleBookingWhere(userId) },
      include: {
        mentee: { select: { name: true, email: true } },
        mentorProfile: { select: { userId: true, user: { select: { name: true, email: true } } } },
        mentorService: true,
        sharedDocuments: { select: { documentId: true } },
        payment: { include: { refunds: { where: { status: { in: activeRefundStatuses } }, select: { status: true } } } },
      },
    });
    if (!booking) throw createServiceError(404, 'Booking not found');
    if (booking.menteeId !== userId && booking.mentorProfile.userId !== userId) {
      throw createServiceError(403, 'Not authorized to reschedule this booking');
    }
    if (booking.status !== 'CONFIRMED' || booking.startTime <= new Date()) {
      throw createServiceError(409, 'Only confirmed sessions that have not started can be rescheduled');
    }
    const { payment } = booking;
    if (!payment || payment.lateCharge || payment.refunds.length || payment.disputed || payment.needsRefundReview ||
        !['SUCCESS', 'PARTIALLY_REFUNDED'].includes(payment.paymentStatus)) {
      throw createServiceError(409, 'Resolve the payment or refund before rescheduling this session');
    }
    return booking;
  }

  rescheduleService(booking) {
    return { ...booking.mentorService, durationMinutes: (+booking.endTime - +booking.startTime) / 60000 };
  }

  async findAvailableSlots(mentorProfileId, mentorService, date, { excludeBookingId, db = prisma, reschedule = false } = {}) {
    const requestedDate = new Date(date + 'T00:00:00.000Z');

    // 4. Find matching availability windows.
    //    A date-specific window overrides the weekly schedule for that date, so
    //    the recurring fallback only applies when the date has no override at all.
    const dateOverrides = await db.availabilityWindow.findMany({
      where: { mentorProfileId, specificDate: requestedDate },
      orderBy: { startTime: 'asc' },
      include: { windowServices: { select: { mentorServiceId: true } } },
    });

    let windows;
    if (dateOverrides.length > 0) {
      windows = dateOverrides;
    } else {
      windows = await db.availabilityWindow.findMany({
        where: {
          mentorProfileId,
          dayOfWeek: getDayOfWeekFromDate(requestedDate),
          specificDate: null,
        },
        orderBy: { startTime: 'asc' },
        include: { windowServices: { select: { mentorServiceId: true } } },
      });
    }

    windows = windows.filter((w) =>
      w.windowServices.some((ws) => ws.mentorServiceId === mentorService.id)
    );

    if (windows.length === 0) {
      return {
        slots: [],
        service: this._mapService(mentorService),
        date,
        message: 'No availability windows found for this service on this date',
      };
    }

    // 5. Fetch ALL PENDING/CONFIRMED bookings for this mentor on this date
    //    (cross-service — any booking blocks the mentor's time)
    const dateStart = istToUtc(`${date}T00:00:00`);
    const dateEnd = new Date(dateStart.getTime() + 24 * 60 * 60 * 1000);

    const overlap = { startTime: { lt: dateEnd }, endTime: { gt: dateStart } };
    const times = { startTime: true, endTime: true };
    const [existingBookings, holds] = await Promise.all([
      db.booking.findMany({
        where: {
          mentorProfileId, status: { in: ACTIVE_STATUSES }, ...overlap,
          ...(excludeBookingId && { id: { not: excludeBookingId } }),
        },
        select: times,
      }),
      db.checkoutHold.findMany({
        where: { ...activeHolds(mentorProfileId), ...overlap },
        select: times,
      }),
    ]);
    const unavailable = [...existingBookings, ...holds];

    // 6. Generate slots from each window
    const allSlots = [];
    const now = new Date();

    for (const window of windows) {
      // Combine window's canonical time with the requested date
      const windowStart = istTimeAndDateToUtc(
        date,
        dateTimeToTimeString(window.startTime)
      );
      const windowEnd = istTimeAndDateToUtc(
        date,
        dateTimeToTimeString(window.endTime)
      );

      const slots = generateSlots(
        { startTime: windowStart, endTime: windowEnd },
        mentorService.durationMinutes,
        unavailable,
        {
          bufferMinutes: mentorService.bufferMinutes,
          now,
          minLeadMinutes: reschedule ? 0 : CASHFREE_CHECKOUT_MINUTES,
        }
      );

      allSlots.push(...slots);
    }

    // 7. Sort and deduplicate by startTime
    allSlots.sort((a, b) => a.startTime - b.startTime);

    // 8. Convert to IST for output
    const uniqueSlots = new Map(allSlots.map((slot) => [+slot.startTime, slot]));
    const slotsIST = [...uniqueSlots.values()].filter((slot) => slot.startTime > now).map((s) => ({
      startTime: utcToIst(s.startTime),
      endTime: utcToIst(s.endTime),
    }));

    return {
      slots: slotsIST,
      service: this._mapService(mentorService),
      date,
    };
  }

  _mapService(ms) {
    return {
      id: ms.id,
      serviceId: ms.id,
      serviceName: ms.title,
      serviceSlug: ms.title?.toLowerCase().replace(/\s+/g, '-'),
      price: ms.price,
      durationMinutes: ms.durationMinutes,
      bufferMinutes: ms.bufferMinutes,
    };
  }
}

export default new SlotQueryService();
