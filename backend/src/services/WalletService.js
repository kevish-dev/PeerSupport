import { cashfreeMode, cashfreeEnabled, rupees, toMinor } from '../config/cashfree.js';
import { eligibleEarnings, releaseCashfreeEarnings, scheduleCashfreeEarnings } from './cashfree/earnings.js';
import { financialTransaction } from './cashfree/ledger.js';
/**
 * Wallet Service
 *
 * Manages mentor wallets: pending/available/withdrawn balances
 * and the immutable transaction ledger.
 */

import { prisma } from '../config/database.js';

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class WalletService {
  /**
   * Get or create a mentor's wallet.
   */
  async getOrCreateWallet(mentorProfileId) {
    const existing = await prisma.mentorWallet.findUnique({ where: { mentorProfileId } });
    if (existing) return existing;
    // The earnings and history panels often open the same new wallet concurrently.
    return prisma.mentorWallet.upsert({
      where: { mentorProfileId },
      create: { mentorProfileId },
      update: { mentorProfileId },
    });
  }

  /**
   * Get wallet summary for a mentor.
   */
  async getWallet(userId) {
    const profile = await prisma.mentorProfile.findUnique({
      where: { userId },
      select: { id: true, cashfreeBeneficiaryId: true, cashfreeBeneficiaryMode: true },
    });

    if (!profile) throw createServiceError(404, 'Mentor profile not found');

    const wallet = await this.getOrCreateWallet(profile.id);

    // Wallet rows predate Cashfree modes. Exclude the other environment's
    // balances from the display without rewriting the historical ledger.
    const otherMode = cashfreeMode() === 'production' ? 'sandbox' : 'production';
    const otherPayments = { provider: 'CASHFREE', providerMode: otherMode, booking: { mentorProfileId: profile.id } };
    const [eligible, awaitingFeedback, nextRelease, other, otherPayouts, otherHolds] = await Promise.all([
      prisma.payment.aggregate({
        where: {
          ...eligibleEarnings(profile.id), earningAvailableMinor: { gt: 0 },
        },
        _sum: { earningAvailableMinor: true },
      }),
      prisma.payment.aggregate({
        where: {
          provider: 'CASHFREE', providerMode: cashfreeMode(),
          booking: { mentorProfileId: profile.id, status: 'COMPLETED', feedback: { is: null } },
        },
        _sum: { earningPendingMinor: true, earningAvailableMinor: true },
      }),
      prisma.payment.findFirst({
        where: {
          ...eligibleEarnings(profile.id), releaseAfter: { gt: new Date() }, earningPendingMinor: { gt: 0 },
        },
        orderBy: { releaseAfter: 'asc' },
        select: { releaseAfter: true, earningPendingMinor: true },
      }),
      prisma.payment.aggregate({
        where: otherPayments, _sum: { earningPendingMinor: true, earningAvailableMinor: true },
      }),
      prisma.payout.groupBy({
        by: ['status'], where: { mentorProfileId: profile.id, cashfreeMode: otherMode },
        _sum: { amountMinor: true },
      }),
      prisma.paymentRefund.aggregate({
        where: { payment: otherPayments, status: { in: ['REQUESTED', 'PENDING'] } },
        _sum: { heldMinor: true },
      }),
    ]);
    const excludePayouts = (...statuses) => otherPayouts.reduce((sum, p) =>
      sum + (statuses.includes(p.status) ? p._sum.amountMinor ?? 0 : 0), 0);
    const previouslyReleased = awaitingFeedback._sum.earningAvailableMinor ?? 0;
    const pending = (wallet.pendingMinor ?? toMinor(wallet.pendingBalance)) - (other._sum.earningPendingMinor ?? 0) + previouslyReleased;
    const available = (wallet.availableMinor ?? toMinor(wallet.availableBalance)) - (other._sum.earningAvailableMinor ?? 0) - previouslyReleased;
    const withdrawn = (wallet.paidMinor ?? toMinor(wallet.withdrawnBalance)) - excludePayouts('COMPLETED');
    const reserved = wallet.reservedMinor - excludePayouts('REQUESTED', 'APPROVED', 'PROCESSING');
    const refundHold = wallet.refundHoldMinor - (otherHolds._sum.heldMinor ?? 0);
    return {
      id: wallet.id,
      paymentMode: cashfreeMode(),
      nextReleaseAt: nextRelease?.releaseAfter ?? null,
      nextReleaseAmount: rupees(nextRelease?.earningPendingMinor ?? 0),
      pendingBalance: rupees(Math.max(0, pending)),
      availableBalance: rupees(Math.max(0, available)),
      feedbackHoldBalance: rupees((awaitingFeedback._sum.earningPendingMinor ?? 0) + previouslyReleased),
      withdrawnBalance: rupees(Math.max(0, withdrawn)),
      reservedBalance: rupees(Math.max(0, reserved)),
      refundHoldBalance: rupees(Math.max(0, refundHold)),
      withdrawableBalance: rupees(Math.max(0, Math.min(available, eligible._sum.earningAvailableMinor || 0))),
      payoutAccountLinked: Boolean(profile.cashfreeBeneficiaryId && profile.cashfreeBeneficiaryMode === cashfreeMode()),
      payoutsEnabled: cashfreeEnabled('payout'),
      totalEarned: rupees(pending + available + withdrawn + reserved + refundHold),
    };
  }

  /**
   * Get paginated transaction history for a mentor.
   */
  async getTransactions(userId, { page = 1, limit = 20, type } = {}) {
    const profile = await prisma.mentorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) throw createServiceError(404, 'Mentor profile not found');

    const wallet = await this.getOrCreateWallet(profile.id);

    const where = { walletId: wallet.id };
    if (type) where.type = type;

    const [transactions, total] = await Promise.all([
      prisma.walletTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.walletTransaction.count({ where }),
    ]);

    return {
      transactions: transactions.map((t) => ({
        id: t.id,
        type: t.type,
        amount: t.amount,
        description: t.description,
        balanceBefore: t.balanceBefore,
        balanceAfter: t.balanceAfter,
        bookingId: t.bookingId,
        payoutId: t.payoutId,
        refundId: t.refundId,
        createdAt: t.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /** Schedule completed Cashfree earnings, or release eligible legacy earnings. */
  async releaseEarningsForCompletedBooking(bookingId) {
    try {
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
          payment: { select: { id: true, provider: true, mentorAmount: true, paymentStatus: true, needsRefundReview: true, disputed: true } },
          feedback: { select: { id: true } },
        },
      });

      if (!booking || booking.status !== 'COMPLETED') return false;
      if (booking.payment?.provider === 'CASHFREE') {
        await scheduleCashfreeEarnings(bookingId);
        if (booking.feedback) await releaseCashfreeEarnings(booking.payment.id);
        return true;
      }
      if (!booking.feedback || booking.payment?.paymentStatus !== 'SUCCESS' || booking.payment.needsRefundReview || booking.payment.disputed) return false;

      const mentorAmount = booking.payment.mentorAmount;
      if (!mentorAmount || mentorAmount <= 0) return false;

      const releaseKey = `earnings-release:${booking.id}`;
      return await financialTransaction(async (tx) => {
        const eligible = await tx.booking.count({
          where: { id: bookingId, status: 'COMPLETED', feedback: { isNot: null }, payment: { paymentStatus: 'SUCCESS', needsRefundReview: false, disputed: false, refunds: { none: { status: { in: ['REQUESTED', 'PENDING'] } } } } },
        });
        if (!eligible) return false;

        const wallet = await tx.mentorWallet.findUnique({
          where: { mentorProfileId: booking.mentorProfileId },
        });
        if (!wallet || wallet.pendingBalance < mentorAmount) return false;

        // The unique key makes the release exactly-once even when the meeting
        // endpoint and the cron worker race each other.
        const existingRelease = await tx.walletTransaction.findUnique({
          where: { idempotencyKey: releaseKey },
        });
        if (existingRelease) return false;

        await tx.mentorWallet.update({
          where: { id: wallet.id },
          data: {
            pendingBalance: { decrement: mentorAmount },
            availableBalance: { increment: mentorAmount },
          },
        });
        await tx.payment.update({
          where: { bookingId }, data: { earningPendingMinor: 0, earningAvailableMinor: toMinor(mentorAmount) },
        });
        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            bookingId: booking.id,
            type: 'EARNING',
            amount: mentorAmount,
            description: 'Earnings released after session completion and feedback',
            idempotencyKey: releaseKey,
            balanceBefore: wallet.availableBalance,
            balanceAfter: wallet.availableBalance + mentorAmount,
          },
        });
        return true;
      });
    } catch (err) {
      console.error(`Failed to release earnings for booking ${bookingId}:`, err);
      return false;
    }
  }

  /**
   * Debit penalty from available balance.
   */
  async debitPenalty(walletId, amount, bookingId, reason) {
    return prisma.$transaction(async (tx) => {
      const wallet = await tx.mentorWallet.findUnique({
        where: { id: walletId },
      });

      if (!wallet) throw createServiceError(404, 'Wallet not found');

      // Penalty can go negative (deducted from future payouts)
      await tx.mentorWallet.update({
        where: { id: walletId },
        data: {
          availableBalance: { decrement: amount },
        },
      });

      await tx.walletTransaction.create({
        data: {
          walletId,
          bookingId,
          type: 'PENALTY',
          amount: -amount,
          description: reason || 'Cancellation penalty',
          balanceBefore: wallet.availableBalance,
          balanceAfter: wallet.availableBalance - amount,
        },
      });
    });
  }

  /**
   * Debit for refund (when mentor cancels and already earned).
   */
  async debitRefund(walletId, amount, bookingId) {
    return prisma.$transaction(async (tx) => {
      const wallet = await tx.mentorWallet.findUnique({
        where: { id: walletId },
      });

      if (!wallet) throw createServiceError(404, 'Wallet not found');

      // Deduct from pending first, then available
      let fromPending = Math.min(wallet.pendingBalance, amount);
      let fromAvailable = amount - fromPending;

      await tx.mentorWallet.update({
        where: { id: walletId },
        data: {
          pendingBalance: { decrement: fromPending },
          availableBalance: { decrement: fromAvailable },
        },
      });

      await tx.walletTransaction.create({
        data: {
          walletId,
          bookingId,
          type: 'REFUND_DEBIT',
          amount: -amount,
          description: 'Earnings reversed due to cancellation/refund',
          balanceBefore: wallet.availableBalance,
          balanceAfter: wallet.availableBalance - fromAvailable,
        },
      });
    });
  }
}

export default new WalletService();
