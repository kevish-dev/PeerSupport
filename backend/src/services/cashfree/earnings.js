import { prisma } from '../../config/database.js';
import { cashfreeMode } from '../../config/cashfree.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';

// Refund-completed cancellations can retain compensation under the refund policy.
export const earningEligibleBooking = {
  OR: [{ status: 'COMPLETED', feedback: { isNot: null } }, { status: 'REFUND_COMPLETED' }],
};

export async function scheduleCashfreeEarnings(bookingId) {
  const configured = Number(process.env.CASHFREE_EARNINGS_HOLD_HOURS ?? 48);
  const hours = Number.isFinite(configured) && configured >= 0 && configured <= 720 ? configured : 48;
  const result = await prisma.payment.updateMany({
    where: { bookingId, provider: 'CASHFREE', releaseAfter: null, booking: { status: 'COMPLETED' } },
    data: { releaseAfter: new Date(Date.now() + hours * 3600000) },
  });
  return result.count > 0;
}

export async function scheduleUnscheduledEarnings() {
  const payments = await prisma.payment.findMany({
    where: { provider: 'CASHFREE', providerMode: cashfreeMode(), releaseAfter: null, earningPendingMinor: { gt: 0 }, booking: { status: 'COMPLETED' } },
    select: { bookingId: true }, take: 30,
  });
  for (const payment of payments) await scheduleCashfreeEarnings(payment.bookingId);
}

export async function releaseCashfreeEarnings(id) {
  await financialTransaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: {
        id, provider: 'CASHFREE', providerMode: cashfreeMode(), earningPendingMinor: { gt: 0 },
        disputed: false, needsRefundReview: false, releaseAfter: { lte: new Date() },
        booking: earningEligibleBooking,
      },
      include: { booking: true },
    });
    if (!payment) return;
    if (await tx.paymentRefund.count({ where: { paymentId: id, status: { in: ['REQUESTED', 'PENDING'] } } })) return;

    const amount = payment.earningPendingMinor;
    const wallet = await lockWallet(tx, payment.booking.mentorProfileId);
    await tx.payment.update({
      where: { id },
      data: { earningPendingMinor: 0, earningAvailableMinor: { increment: amount } },
    });
    await recordWalletChange(tx, wallet, {
      type: 'EARNING', key: 'cashfree:release:' + id, bookingId: payment.bookingId,
      pending: -amount, available: amount, amount, description: 'Booking earnings available for withdrawal',
    });
  });
}
