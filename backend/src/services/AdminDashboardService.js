import { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { activeMentorAccount } from '../utils/mentorApproval.js';

const DAY_MS = 86_400_000;
const dateInIndia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
const successfulBookingStatuses = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'RESCHEDULE_REQUESTED', 'RESCHEDULE_REJECTED'];

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00+05:30');
  return Number.isFinite(+date) && dateInIndia.format(date) === value ? date : null;
}

export function dashboardWindow(from, to, period) {
  const today = dateInIndia.format(new Date());
  if (period === 'lifetime' && from === undefined && to === undefined) {
    return { current: { lt: new Date(+parseDate(today) + DAY_MS) }, previous: null };
  }
  if (from === undefined && to === undefined) {
    to = today;
    from = dateInIndia.format(new Date(+parseDate(today) - 29 * DAY_MS));
  }
  const start = parseDate(from);
  const lastDay = parseDate(to);
  if (!start || !lastDay || start > lastDay || to > today) {
    throw Object.assign(new Error('Choose a valid date range ending today or earlier.'), { statusCode: 400 });
  }
  const end = new Date(+lastDay + DAY_MS);
  return {
    current: { gte: start, lt: end },
    previous: { gte: new Date(+start - (+end - +start)), lt: start },
  };
}

async function getMetrics(window) {
  const from = window.gte ? Prisma.sql`AND p."paidAt" >= ${window.gte}` : Prisma.empty;
  const [users, successfulBookings, [finance]] = await Promise.all([
    prisma.user.count({ where: { createdAt: window, deletedAt: null, role: { in: ['MENTOR', 'MENTEE'] } } }),
    prisma.booking.count({
      where: {
        status: { in: successfulBookingStatuses },
        payment: { paymentStatus: { in: ['SUCCESS', 'PARTIALLY_REFUNDED'] }, lateCharge: false, paidAt: window },
      },
    }),
    prisma.$queryRaw`
      SELECT
        COALESCE(SUM(p.amount), 0)::float8 AS revenue,
        COALESCE(SUM(
          CASE WHEN refund.total IS NOT NULL THEN
            p."platformFee" - refund.total + LEAST(p."mentorAmount", refund."mentorDebit")
          WHEN p.amount > 0 THEN
            p."platformFee" * GREATEST(0, 1 - COALESCE(
              p."refundedAmount", CASE WHEN p."paymentStatus" = 'REFUNDED' THEN p.amount ELSE 0 END
            ) / p.amount)
          ELSE 0 END
        ), 0)::float8 AS "platformProfit"
      FROM "Payment" p
      LEFT JOIN LATERAL (
        SELECT SUM(r."amountMinor") / 100.0 AS total, SUM(r."mentorDebitMinor") / 100.0 AS "mentorDebit"
        FROM "PaymentRefund" r
        WHERE r."paymentId" = p.id AND r.status = 'SUCCEEDED'
      ) refund ON TRUE
      WHERE p."paymentStatus" IN ('SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED')
        ${from} AND p."paidAt" < ${window.lt} AND p."lateCharge" = FALSE
    `,
  ]);
  return { users, successfulBookings, ...finance };
}

class AdminDashboardService {
  async getStats({ from, to, period } = {}) {
    const { current, previous } = dashboardWindow(from, to, period);
    const [metrics, comparison, recentBookings, recentApplications, supportTickets] = await Promise.all([
      getMetrics(current),
      previous ? getMetrics(previous) : null,
      prisma.booking.findMany({
        where: { createdAt: current },
        take: 5,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true, status: true, startTime: true,
          mentee: { select: { name: true } },
          mentorProfile: { select: { user: { select: { name: true } } } },
          mentorService: { select: { title: true } },
        },
      }),
      prisma.mentorProfile.findMany({
        where: {
          approvalStatus: 'PENDING',
          user: activeMentorAccount,
          OR: [{ onboardingSubmittedAt: current }, { onboardingSubmittedAt: null, createdAt: current }],
        },
        take: 5,
        orderBy: [
          { onboardingSubmittedAt: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        select: {
          id: true, createdAt: true, onboardingSubmittedAt: true,
          user: { select: { name: true, email: true, profilePicture: true } },
        },
      }),
      prisma.supportTicket.findMany({
        where: { createdAt: current },
        take: 5,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true, subject: true, category: true, status: true, createdAt: true,
          user: { select: { name: true } },
          assignee: { select: { name: true } },
        },
      }),
    ]);

    return {
      ...(previous === null && { period: 'lifetime' }),
      metrics,
      comparison,
      recentBookings: recentBookings.map((booking) => ({
        id: booking.id,
        status: booking.status,
        startTime: booking.startTime,
        menteeName: booking.mentee.name,
        mentorName: booking.mentorProfile.user.name,
        serviceName: booking.mentorService?.title || 'Session',
      })),
      recentApplications: recentApplications.map((profile) => ({
        id: profile.id,
        name: profile.user.name,
        email: profile.user.email,
        profilePicture: profile.user.profilePicture,
        submittedAt: profile.onboardingSubmittedAt || profile.createdAt,
      })),
      supportTickets: supportTickets.map(({ user, assignee, ...ticket }) => ({
        ...ticket,
        requester: user.name,
        assignee: assignee?.name ?? null,
      })),
    };
  }
}

export default new AdminDashboardService();
