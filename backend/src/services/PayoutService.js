/**
 * Payout Service
 *
 * Mentor requests payout → Admin approves → Processed.
 * Mentors can only request from available balance.
 */

import { prisma } from '../config/database.js';
import { processCashfreePayout, reserveCashfreePayout, rejectCashfreePayout } from './cashfree/payouts.js';
import { cashfreeMode, requireCashfree } from '../config/cashfree.js';

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

class PayoutService {
  /**
   * Mentor requests a payout from their available balance.
   */
  async requestPayout(userId, payload) {
    const payout = await reserveCashfreePayout(userId, payload);
    if (payout.autoApproved && payout.status === 'APPROVED' && !payout.providerCheckedAt) {
      // The committed withdrawal remains available to the worker if immediate processing is interrupted.
      void processCashfreePayout(payout, true).catch((error) => {
        console.warn('[Cashfree] Automatic payout processing will be retried', {
          payoutId: payout.id, code: error.providerCode || error.code || error.statusCode,
        });
      });
    }
    return this._mapPayout(payout);
  }

  /**
   * Admin approves a payout request.
   */
  async approvePayout(payoutId) {
    const payout = await prisma.payout.findUnique({
      where: { id: payoutId },
    });

    if (!payout) throw createServiceError(404, 'Payout not found');

    if (payout.status !== 'REQUESTED') {
      throw createServiceError(400, `Cannot approve payout with status: ${payout.status}`);
    }

    if (payout.cashfreeTransferId) {
      requireCashfree('payout');
      if (payout.cashfreeMode !== cashfreeMode()) throw createServiceError(409, 'Withdrawal belongs to a different Cashfree environment');
    }
    const updated = await prisma.payout.updateMany({
      where: { id: payoutId, status: 'REQUESTED' },
      data: {
        status: 'APPROVED',
        approvedAt: new Date(),
      },
    });

    if (!updated.count) throw createServiceError(409, 'Payout status changed. Refresh and try again.');
    return this._mapPayout(await prisma.payout.findUnique({ where: { id: payoutId } }));
  }

  /**
   * Admin marks payout as completed (after actual transfer).
   */
  async completePayout(payoutId, { transactionRef, payoutMethod } = {}) {
    const payout = await prisma.payout.findUnique({
      where: { id: payoutId },
    });

    if (!payout) throw createServiceError(404, 'Payout not found');

    if (payout.cashfreeTransferId) throw createServiceError(409, 'Cashfree confirms completion for this withdrawal');
    if (!['APPROVED', 'PROCESSING'].includes(payout.status)) {
      throw createServiceError(400, `Cannot complete payout with status: ${payout.status}`);
    }

    const updated = await prisma.payout.update({
      where: { id: payoutId },
      data: {
        status: 'COMPLETED',
        processedAt: new Date(),
        transactionRef: transactionRef || null,
        payoutMethod: payoutMethod || null,
      },
    });

    return this._mapPayout(updated);
  }

  /**
   * Admin rejects / fails a payout — reverses the wallet debit.
   */
  async failPayout(payoutId, { failedReason } = {}) {
    const payout = await prisma.payout.findUnique({
      where: { id: payoutId },
    });

    if (!payout) throw createServiceError(404, 'Payout not found');

    if (payout.cashfreeTransferId) return this._mapPayout(await rejectCashfreePayout(payoutId, failedReason));
    if (!['REQUESTED', 'APPROVED', 'PROCESSING'].includes(payout.status)) {
      throw createServiceError(400, `Cannot fail payout with status: ${payout.status}`);
    }

    // Reverse the wallet debit
    const wallet = await prisma.mentorWallet.findUnique({
      where: { mentorProfileId: payout.mentorProfileId },
    });

    await prisma.$transaction([
      prisma.payout.update({
        where: { id: payoutId },
        data: {
          status: 'FAILED',
          failedReason: failedReason || null,
        },
      }),
      prisma.mentorWallet.update({
        where: { id: wallet.id },
        data: {
          availableBalance: { increment: payout.amount },
          withdrawnBalance: { decrement: payout.amount },
        },
      }),
      prisma.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'PAYOUT',
          amount: payout.amount,
          description: `Payout reversed - ${failedReason || 'Failed'}`,
          balanceBefore: wallet.availableBalance,
          balanceAfter: wallet.availableBalance + payout.amount,
        },
      }),
    ]);

    return this._mapPayout(await prisma.payout.findUnique({ where: { id: payoutId } }));
  }

  /**
   * Get payout history for a mentor.
   */
  async getPayoutHistory(userId, { page = 1, limit = 20 } = {}) {
    const profile = await prisma.mentorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) throw createServiceError(404, 'Mentor profile not found');

    const where = { mentorProfileId: profile.id, OR: [{ cashfreeMode: null }, { cashfreeMode: cashfreeMode() }] };

    const [payouts, total] = await Promise.all([
      prisma.payout.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.payout.count({ where }),
    ]);

    return {
      payouts: payouts.map(this._mapPayout),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: get all payout requests (filterable by status).
   */
  async getAllPayouts({ status, page = 1, limit = 20, search } = {}) {
    const where = {};
    if (status) where.status = status;
    if (search) {
      const match = { contains: search, mode: 'insensitive' };
      where.OR = [
        { id: match }, { cashfreeTransferId: match }, { transactionRef: match },
        { mentorProfile: { user: { OR: [{ name: match }, { email: match }] } } },
      ];
    }

    const [payouts, total] = await Promise.all([
      prisma.payout.findMany({
        where,
        include: {
          mentorProfile: {
            include: {
              user: { select: { name: true, email: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.payout.count({ where }),
    ]);

    return {
      payouts: payouts.map((p) => ({
        ...this._mapPayout(p),
        mentorName: p.mentorProfile?.user?.name || 'Unknown',
        mentorEmail: p.mentorProfile?.user?.email || '',
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  _mapPayout(p) {
    return {
      id: p.id,
      mentorProfileId: p.mentorProfileId,
      amount: p.amount,
      platformFee: p.platformFee,
      netAmount: p.netAmount,
      status: p.status,
      autoApproved: p.autoApproved,
      payoutMethod: p.payoutMethod,
      provider: p.cashfreeTransferId ? 'CASHFREE' : null,
      providerStatus: p.cashfreeStatus,
      transferId: p.cashfreeTransferId,
      transactionRef: p.transactionRef,
      requestedAt: p.requestedAt,
      approvedAt: p.approvedAt,
      processedAt: p.processedAt,
      failedReason: p.failedReason,
      createdAt: p.createdAt,
    };
  }
}

export default new PayoutService();
