import { requestRefund } from './cashfree/refunds.js';
/**
 * Admin Payment Service
 *
 * Revenue overview & payment management:
 * - List all payments with filters
 * - Revenue summary (monthly, total, breakdown)
 * - Admin-initiated refund
 */

import { prisma } from '../config/database.js';
import { cashfreeEnabled } from '../config/cashfree.js';
import { razorpayInstance } from '../config/razorpay.js';
import { calculateMentorEarning } from '../utils/financialCalculator.js';
import { Prisma } from '@prisma/client';
import { dashboardWindow } from './AdminDashboardService.js';

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class AdminPaymentService {
  async getFinanceCandles({ from, to, period, kind = 'payments' } = {}) {
    if (!['payments', 'payouts'].includes(kind)) throw createServiceError(400, 'Choose payments or payouts.');
    const { current } = dashboardWindow(from, to, period);
    const days = current.gte ? (+current.lt - +current.gte) / 86_400_000 : Infinity;
    const interval = days <= 90 ? 'day' : days <= 365 ? 'week' : 'month';
    const payments = kind === 'payments';
    const dateFilter = (column) => Prisma.sql`
      ${column} < ${current.lt}
      ${current.gte ? Prisma.sql`AND ${column} >= ${current.gte}` : Prisma.empty}
    `;
    const candles = await prisma.$queryRaw`
      WITH events AS (
        SELECT id, 0 AS event_type, "paidAt" AS happened_at,
          COALESCE("amountMinor", ROUND(amount::numeric * 100)) AS delta
        FROM "Payment"
        WHERE ${payments} AND currency = 'INR'
          AND "paymentStatus" IN ('SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED')
          AND ${dateFilter(Prisma.sql`"paidAt"`)}
        UNION ALL
        SELECT r.id, 1, r."updatedAt", -r."amountMinor"::numeric
        FROM "PaymentRefund" r
        JOIN "Payment" p ON p.id = r."paymentId"
        WHERE ${payments} AND r.status = 'SUCCEEDED' AND p.currency = 'INR'
          AND ${dateFilter(Prisma.sql`r."updatedAt"`)}
        UNION ALL
        SELECT id, 2, "processedAt", ROUND("netAmount"::numeric * 100)
        FROM "Payout"
        WHERE ${!payments} AND status = 'COMPLETED'
          AND ${dateFilter(Prisma.sql`"processedAt"`)}
      ), balances AS (
        SELECT *, date_trunc(${interval}::text, happened_at + interval '5 hours 30 minutes') AS bucket,
          SUM(delta) OVER (ORDER BY happened_at, event_type, id ROWS UNBOUNDED PRECEDING) AS balance
        FROM events
      ), periods AS (
        SELECT bucket, balance, balance - delta AS before,
          ROW_NUMBER() OVER (PARTITION BY bucket ORDER BY happened_at, event_type, id) AS first_event,
          ROW_NUMBER() OVER (PARTITION BY bucket ORDER BY happened_at DESC, event_type DESC, id DESC) AS last_event
        FROM balances
      )
      SELECT TO_CHAR(bucket, 'YYYY-MM-DD') AS date,
        (MAX(before) FILTER (WHERE first_event = 1) / 100)::float8 AS open,
        (MAX(GREATEST(before, balance)) / 100)::float8 AS high,
        (MIN(LEAST(before, balance)) / 100)::float8 AS low,
        (MAX(balance) FILTER (WHERE last_event = 1) / 100)::float8 AS close
      FROM periods GROUP BY bucket ORDER BY bucket
    `;
    return { candles, interval };
  }

  /**
   * List all payments with pagination and filters.
   */
  async listPayments({ page = 1, limit = 20, status, from, to, refundReview, search } = {}) {
    const where = {};
    const refundSubmissionEnabled = cashfreeEnabled('refund') &&
      Boolean(process.env.CASHFREE_PG_CLIENT_ID && process.env.CASHFREE_PG_CLIENT_SECRET);

    if (status) where.paymentStatus = status;
    if (refundReview) {
      const reviewCutoff = new Date(Date.now() - 24 * 3600000);
      where.OR = [
        { needsRefundReview: true },
        { refunds: { some: { providerStatus: 'DETAILS_MISMATCH' } } },
        { refunds: { some: { status: 'REQUESTED', providerStatus: { startsWith: 'SUBMISSION_ERROR:' } } } },
        ...(!refundSubmissionEnabled ? [{ refunds: { some: { status: 'REQUESTED' } } }] : []),
        { refunds: { some: { status: { in: ['REQUESTED', 'PENDING'] }, createdAt: { lt: reviewCutoff } } } },
      ];
    }

    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    if (search) {
      const match = { contains: search, mode: 'insensitive' };
      where.AND = [{ OR: [
        { id: match }, { bookingId: match }, { providerPaymentId: match }, { razorpayPaymentId: match },
        { booking: { mentee: { OR: [{ name: match }, { email: match }] } } },
        { booking: { mentorProfile: { user: { OR: [{ name: match }, { email: match }] } } } },
      ] }];
    }

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          refunds: { orderBy: { createdAt: 'desc' }, take: 1 },
          booking: {
            select: {
              id: true,
              status: true,
              startTime: true,
              mentee: { select: { name: true, email: true } },
              mentorProfile: {
                select: { user: { select: { name: true, email: true } } },
              },
              mentorService: { select: { title: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.payment.count({ where }),
    ]);

    return {
      payments: payments.map((p) => ({
        id: p.id,
        bookingId: p.bookingId,
        amount: p.amount,
        platformFee: p.platformFee,
        mentorAmount: p.mentorAmount,
        currency: p.currency,
        paymentStatus: p.paymentStatus,
        needsRefundReview: p.needsRefundReview,
        provider: p.provider,
        providerPaymentId: p.providerPaymentId || p.razorpayPaymentId,
        disputed: p.disputed,
        latestRefund: p.refunds[0] ? {
          id: p.refunds[0].id, amount: p.refunds[0].amountMinor / 100, status: p.refunds[0].status,
          createdAt: p.refunds[0].createdAt, reason: p.refunds[0].reason,
          providerRefundId: p.refunds[0].providerRefundId,
          requestedSpeed: p.refunds[0].requestedSpeed,
          acceptedSpeed: p.refunds[0].acceptedSpeed,
          processedSpeed: p.refunds[0].processedSpeed,
          providerStatus: p.refunds[0].providerStatus, recovery: p.refunds[0].recoveryMinor / 100,
          submissionDisabled: p.refunds[0].status === 'REQUESTED' && !refundSubmissionEnabled,
          overdue: ['REQUESTED', 'PENDING'].includes(p.refunds[0].status) && Date.now() - +p.refunds[0].createdAt > 24 * 3600000,
        } : null,
        paidAt: p.paidAt,
        refundedAmount: p.refundedAmount,
        refundReason: p.refundReason,
        razorpayPaymentId: p.razorpayPaymentId,
        createdAt: p.createdAt,
        booking: p.booking
          ? {
              id: p.booking.id,
              status: p.booking.status,
              startTime: p.booking.startTime,
              menteeName: p.booking.mentee?.name || 'Unknown',
              menteeEmail: p.booking.mentee?.email || '',
              mentorName: p.booking.mentorProfile?.user?.name || 'Unknown',
              mentorEmail: p.booking.mentorProfile?.user?.email || '',
              serviceName: p.booking.mentorService?.title || 'Session',
            }
          : null,
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Revenue summary with monthly breakdown.
   */
  async getRevenueSummary() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const captured = { in: ['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED'] };
    const [
      allTimeAgg,
      thisMonthAgg,
      lastMonthAgg,
      refundAgg,
      payoutAgg,
      pendingPayoutAgg,
    ] = await Promise.all([
      // All-time
      prisma.payment.aggregate({
        where: { paymentStatus: captured },
        _sum: { amount: true, platformFee: true, mentorAmount: true },
        _count: { id: true },
      }),
      // This month
      prisma.payment.aggregate({
        where: { paymentStatus: captured, paidAt: { gte: monthStart } },
        _sum: { amount: true, platformFee: true, mentorAmount: true },
        _count: { id: true },
      }),
      // Last month
      prisma.payment.aggregate({
        where: {
          paymentStatus: captured,
          paidAt: { gte: lastMonthStart, lte: lastMonthEnd },
        },
        _sum: { amount: true, platformFee: true },
        _count: { id: true },
      }),
      // Refunds
      prisma.payment.aggregate({
        where: { paymentStatus: { in: ['REFUNDED', 'PARTIALLY_REFUNDED'] } },
        _sum: { refundedAmount: true },
        _count: { id: true },
      }),
      // Completed payouts
      prisma.payout.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { netAmount: true },
        _count: { id: true },
      }),
      // Pending payouts
      prisma.payout.aggregate({
        where: { status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } },
        _sum: { netAmount: true },
        _count: { id: true },
      }),
    ]);

    return {
      allTime: {
        totalCollected: allTimeAgg._sum.amount ?? 0,
        platformEarnings: allTimeAgg._sum.platformFee ?? 0,
        mentorEarnings: allTimeAgg._sum.mentorAmount ?? 0,
        transactionCount: allTimeAgg._count.id,
      },
      thisMonth: {
        totalCollected: thisMonthAgg._sum.amount ?? 0,
        platformEarnings: thisMonthAgg._sum.platformFee ?? 0,
        mentorEarnings: thisMonthAgg._sum.mentorAmount ?? 0,
        transactionCount: thisMonthAgg._count.id,
      },
      lastMonth: {
        totalCollected: lastMonthAgg._sum.amount ?? 0,
        platformEarnings: lastMonthAgg._sum.platformFee ?? 0,
        transactionCount: lastMonthAgg._count.id,
      },
      refunds: {
        totalRefunded: refundAgg._sum.refundedAmount ?? 0,
        refundCount: refundAgg._count.id,
      },
      payouts: {
        completedTotal: payoutAgg._sum.netAmount ?? 0,
        completedCount: payoutAgg._count.id,
        pendingTotal: pendingPayoutAgg._sum.netAmount ?? 0,
        pendingCount: pendingPayoutAgg._count.id,
      },
    };
  }

  /**
   * Admin-initiated refund.
   */
  async adminRefund(paymentId, { amount, reason, requestId } = {}) {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          select: { id: true, mentorProfileId: true },
        },
      },
    });

    if (!payment) throw createServiceError(404, 'Payment not found');

    if (payment.provider === 'CASHFREE') return requestRefund(paymentId, { amount, reason, requestId });
    if (!razorpayInstance) throw createServiceError(503, 'Razorpay is unavailable for this legacy payment');

    if (payment.paymentStatus !== 'SUCCESS') {
      throw createServiceError(400, `Cannot refund payment with status: ${payment.paymentStatus}`);
    }

    const refundAmount = amount || payment.amount;

    if (refundAmount > payment.amount) {
      throw createServiceError(400, 'Refund amount exceeds payment amount');
    }

    const isFullRefund = refundAmount === payment.amount;

    // Update payment + reverse wallet in transaction
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: paymentId },
        data: {
          paymentStatus: isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          refundedAmount: refundAmount,
          refundReason: reason || 'Admin-initiated refund',
        },
      });

      if (isFullRefund) {
        await tx.booking.update({
          where: { id: payment.bookingId },
          data: { status: 'REFUND_INITIATED' },
        });
      }

      // Reverse mentor wallet credit
      const wallet = await tx.mentorWallet.findUnique({
        where: { mentorProfileId: payment.booking.mentorProfileId },
      });

      if (wallet) {
        const mentorAmount = payment.mentorAmount || calculateMentorEarning(refundAmount);
        const fromPending = Math.min(wallet.pendingBalance, mentorAmount);
        const fromAvailable = mentorAmount - fromPending;

        const updateData = {};
        if (fromPending > 0) updateData.pendingBalance = { decrement: fromPending };
        if (fromAvailable > 0) updateData.availableBalance = { decrement: fromAvailable };

        if (fromPending > 0 || fromAvailable > 0) {
          await tx.mentorWallet.update({ where: { id: wallet.id }, data: updateData });
          await tx.walletTransaction.create({
            data: {
              walletId: wallet.id,
              bookingId: payment.bookingId,
              type: 'REFUND_DEBIT',
              amount: -mentorAmount,
              description: `Admin refund — ${reason || 'No reason'}`,
              balanceBefore: wallet.availableBalance,
              balanceAfter: wallet.availableBalance - fromAvailable,
            },
          });
        }
      }
    });

    // Fire-and-forget: Razorpay refund
    if (payment.razorpayPaymentId) {
      try {
        const refund = await razorpayInstance.payments.refund(payment.razorpayPaymentId, {
          amount: refundAmount * 100,
          notes: { bookingId: payment.bookingId, reason: reason || 'Admin refund' },
        });
        await prisma.payment.update({
          where: { id: paymentId },
          data: { razorpayRefundId: refund.id },
        });
      } catch (err) {
        console.error('[AdminPaymentService] Razorpay refund failed:', err.message);
      }
    }

    return {
      paymentId,
      refundAmount,
      isFullRefund,
      message: `Refund of ₹${refundAmount} processed`,
    };
  }
}

export default new AdminPaymentService();
