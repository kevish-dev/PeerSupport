import { istToUtc, utcToIstDateString } from '../utils/timezoneUtils.js';
import { cashfreeMode } from "../config/cashfree.js";
import { prisma } from "../config/database.js";
import { CANCELLED_STATUSES } from "../utils/bookingStateMachine.js";
import { capturedPayment, paidBookingWhere } from "../utils/paidBooking.js";
import { calculateMentorEarning, calculatePlatformFee, RATES } from "../utils/financialCalculator.js";
import { latestPublicRefund } from "./cashfree/refunds.js";

const upcomingSessionQuery = (mentorProfileId, now) => ({
  where: {
    mentorProfileId,
    ...paidBookingWhere,
    status: { in: ["CONFIRMED", "IN_PROGRESS"] },
    endTime: { gte: now },
  },
  orderBy: { startTime: "asc" },
  take: 10,
});

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const mapBooking = (b) => ({
  id: b.id,
  mentorProfileId: b.mentorProfileId,
  mentorServiceId: b.mentorServiceId,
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
  discussionTopic: b.discussionTopic,
  specificQuestions: b.specificQuestions,
  menteeEmail: b.menteeEmail || b.mentee?.email,
  menteePhone: b.menteePhone,
  // Normalize fields for SessionDetailsModal
  mentorName: b.mentorProfile?.user?.name || "Mentor",
  mentorPicture: b.mentorProfile?.user?.profilePicture,
  serviceName:
    b.mentorService?.label ||
    b.mentorService?.serviceName ||
    "Mentoring Session",
  price: b.payment?.amount ?? b.mentorService?.price ?? 0,
  durationMinutes: (+b.endTime - +b.startTime) / 60000,
});

const bookingInclude = {
  mentee: {
    select: { id: true, name: true, email: true, profilePicture: true },
  },
  payment: {
    select: {
      id: true,
      amount: true,
      paymentStatus: true,
      paidAt: true,
      currency: true,
    },
  },
  mentorService: true,
  mentorProfile: {
    include: {
      user: {
        select: { name: true, profilePicture: true },
      },
    },
  },
};

class MentorBookingService {
  /**
   * Dashboard stats: total sessions, earnings, active mentees, avg rating.
   */
  async getDashboardStats(mentorProfileId) {
    if (!mentorProfileId)
      throw createServiceError(404, "Mentor profile not found");

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [totalSessions, completedPayments, activeBookingMentees, profile, monthSessions, monthEarnings] =
      await Promise.all([
        prisma.booking.count({
          where: {
            mentorProfileId,
            ...paidBookingWhere,
            status: { in: ["COMPLETED", "CONFIRMED"] },
          },
        }),
        prisma.payment.aggregate({
          where: {
            paymentStatus: "SUCCESS",
            lateCharge: false,
            booking: { mentorProfileId },
          },
          _sum: { amount: true },
        }),
        prisma.booking.findMany({
          where: { mentorProfileId, ...paidBookingWhere, status: { notIn: CANCELLED_STATUSES } },
          distinct: ["menteeId"],
          select: { menteeId: true },
        }),
        prisma.mentorProfile.findUnique({
          where: { id: mentorProfileId },
          select: { averageRating: true },
        }),
        prisma.booking.count({
          where: {
            mentorProfileId,
            ...paidBookingWhere,
            status: { in: ["COMPLETED", "CONFIRMED"] },
            startTime: { gte: monthStart },
          },
        }),
        prisma.payment.aggregate({
          where: {
            paymentStatus: "SUCCESS",
            lateCharge: false,
            booking: { mentorProfileId, startTime: { gte: monthStart } },
          },
          _sum: { amount: true },
        }),
      ]);

    return {
      totalSessions,
      totalEarnings: completedPayments._sum.amount ?? 0,
      activeMentees: activeBookingMentees.length,
      averageRating: profile?.averageRating || 0,
      monthSessions,
      monthEarnings: monthEarnings._sum.amount ?? 0,
    };
  }

  /**
   * List all unique mentees who have booked this mentor.
   */
  async listMentees(mentorProfileId) {
    if (!mentorProfileId)
      throw createServiceError(404, "Mentor profile not found");
    
    const bookings = await prisma.booking.findMany({
      where: { mentorProfileId, ...paidBookingWhere, status: { notIn: CANCELLED_STATUSES } },
      distinct: ["menteeId"],
      select: {
        menteeId: true,
        mentee: {
          select: { id: true, name: true, email: true, profilePicture: true },
        },
      },
    });

    return bookings.map((b) => ({
      id: b.mentee.id,
      name: b.mentee.name,
      email: b.mentee.email,
      profilePicture: b.mentee.profilePicture,
    }));
  }

  /**
   * List bookings for a specific mentee under this mentor, ordered newest first.
   */
  async listBookingsForMentee(mentorProfileId, menteeId) {
    if (!mentorProfileId)
      throw createServiceError(404, "Mentor profile not found");

    const bookings = await prisma.booking.findMany({
      where: { mentorProfileId, menteeId, ...paidBookingWhere, status: { notIn: CANCELLED_STATUSES } },
      select: {
        id: true,
        status: true,
        startTime: true,
        endTime: true,
        mentorServiceId: true,
        menteeId: true,
        purposeOfCall: true,
        feedback: true,
      },
      orderBy: { startTime: "desc" },
    });

    // we need to get the service name, duration from the mentorServiceId
    const mentorServices = await prisma.mentorService.findMany({
      where: { id: { in: bookings.map((b) => b.mentorServiceId) } },
      select: { id: true, title: true, durationMinutes: true },
    });

    const mentorServicesMap = new Map(mentorServices.map((s) => [s.id, s]));

    return bookings.map((b) => {
      const mentorService = mentorServicesMap.get(b.mentorServiceId);
      return {
        ...b,
        serviceName: mentorService?.title,
        durationMinutes: mentorService?.durationMinutes,
      };
    });
  }

  /**
   * Earnings/payment overview for the payments page.
   */
  async getEarnings(mentorProfileId) {
    if (!mentorProfileId)
      throw createServiceError(404, "Mentor profile not found");

    const payments = await prisma.payment.findMany({
      where: {
        booking: { mentorProfileId }, ...capturedPayment,
        OR: [{ provider: 'RAZORPAY' }, { providerMode: cashfreeMode() }],
      },
      include: {
        refunds: latestPublicRefund,
        booking: {
          select: {
            mentee: { select: { name: true } },
            mentorService: { select: { title: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const transactions = payments.map((p) => {
      const gross = p.amount;
      const platformFee = p.platformFee || calculatePlatformFee(gross);
      const mentorNet = p.mentorAmount || calculateMentorEarning(gross);
      return {
        id: p.id,
        transactionRef: p.id.substring(0, 13).toUpperCase(),
        mentee: p.booking.mentee?.name ?? "mentee not found",
        service: p.booking.mentorService?.title || "Session",
        date: p.paidAt ?? p.createdAt,
        grossAmount: gross,
        refundedAmount: p.refundedAmount ?? (p.paymentStatus === "REFUNDED" ? gross : null),
        platformFee,
        amount: mentorNet,
        currency: p.currency,
        status: p.paymentStatus,
        latestRefund: p.refunds[0] ?? null,
      };
    }).sort((a, b) => b.date - a.date);

    const successful = transactions.filter((p) => p.status === "SUCCESS");
    const totalNetEarnings = +successful.reduce((sum, p) => sum + p.amount, 0).toFixed(2);

    return {
      totalEarnings: totalNetEarnings,
      completedTransactions: successful.length,
      platformFeeRate: RATES.PLATFORM_FEE_RATE,
      transactions,
    };
  }

  async getUpcomingSessions(mentorProfileId) {
    if (!mentorProfileId) throw createServiceError(404, "Mentor profile not found");

    const bookings = await prisma.booking.findMany({
      ...upcomingSessionQuery(mentorProfileId, new Date()),
      select: {
        id: true, startTime: true, status: true, meetingLink: true,
        mentee: { select: { name: true } },
        mentorService: { select: { title: true } },
      },
    });
    return bookings.map(({ mentorService, ...session }) => ({
      ...session, serviceName: mentorService?.title || "Mentoring Session",
    }));
  }

  /**
   * Sessions page: calendar entries for the mentor within a given month,
   * plus upcoming sessions (from today onward, regardless of month).
   * Used to power the calendar + sidebar + day-detail panels.
   */
  async getSessions(mentorProfileId, { month, year } = {}) {
    if (!mentorProfileId)
      throw createServiceError(404, "Mentor profile not found");

    const now = new Date();
    const [istYear, istMonth] = utcToIstDateString(now).split('-').map(Number);
    const targetMonth = month ? parseInt(month, 10) - 1 : istMonth - 1;
    const targetYear = year ? parseInt(year, 10) : istYear;

    // The calendar groups sessions by the same IST dates as the slot picker.
    const monthBoundary = (offset) => istToUtc(new Date(Date.UTC(targetYear, targetMonth + offset, 1)).toISOString().slice(0, 10) + 'T00:00:00');
    const monthStart = monthBoundary(0);
    const monthEnd = monthBoundary(1);

    const sessionInclude = {
      feedback: { select: { id: true } },
      mentee: {
        select: { id: true, name: true, email: true, profilePicture: true },
      },
      mentorService: {
        select: { id: true, title: true, description: true, price: true, durationMinutes: true },
      },
      payment: {
        select: { amount: true, paymentStatus: true, needsRefundReview: true, disputed: true, refunds: latestPublicRefund },
      },
    };

    // Use one snapshot for the calendar and upcoming list during a reschedule.
    const [calendarSessions, upcomingSessions] = await prisma.$transaction([
      prisma.booking.findMany({
        where: {
          mentorProfileId,
          ...paidBookingWhere,
          status: { notIn: [...CANCELLED_STATUSES, "RESCHEDULE_ACCEPTED"] },
          startTime: { gte: monthStart, lt: monthEnd },
        },
        include: sessionInclude,
        orderBy: { startTime: "asc" },
      }),
      prisma.booking.findMany({
        ...upcomingSessionQuery(mentorProfileId, now),
        include: sessionInclude,
      }),
    ], { isolationLevel: "RepeatableRead" });

    const mapSession = (b) => ({
      id: b.id,
      mentorProfileId: b.mentorProfileId,
      mentorServiceId: b.mentorServiceId,
      status: b.status,
      startTime: b.startTime,
      endTime: b.endTime,
      meetingLink: b.meetingLink,
      purposeOfCall: b.purposeOfCall,
      notes: b.notes,
      discussionTopic: b.discussionTopic,
      specificQuestions: b.specificQuestions,
      mentee: b.mentee
        ? {
            id: b.mentee.id,
            name: b.mentee.name,
            email: b.mentee.email,
            profilePicture: b.mentee.profilePicture,
          }
        : null,
      serviceName: b.mentorService?.title || "Mentoring Session",
      durationMinutes: (+b.endTime - +b.startTime) / 60000,
      price: b.payment?.amount ?? b.mentorService?.price ?? 0,
      latestRefund: b.payment?.refunds[0] ?? null,
      paymentUnderReview: Boolean(b.payment?.needsRefundReview || b.payment?.disputed || b.payment?.paymentStatus === 'REFUNDED'),
      feedbackSubmitted: Boolean(b.feedback),
      menteeEmail: b.menteeEmail || b.mentee?.email,
      menteePhone: b.menteePhone,
    });

    // Build a set of dates (YYYY-MM-DD) that have sessions for the calendar dots
    const datesWithSessions = [
      ...new Set(
        calendarSessions.filter((b) => !["REFUND_INITIATED", "REFUND_COMPLETED"].includes(b.status)).map((b) => utcToIstDateString(b.startTime))
      ),
    ];

    return {
      calendarSessions: calendarSessions.map(mapSession),
      upcomingSessions: upcomingSessions.map(mapSession),
      datesWithSessions,
      month: targetMonth + 1,
      year: targetYear,
    };
  }
}

export default new MentorBookingService();
