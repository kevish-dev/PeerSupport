import { cashfreeMode } from '../../config/cashfree.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';

// Use the same checks for release, wallet display, allocation and final transfer.
export function eligibleEarnings(mentorProfileId, now = new Date()) {
  const mentor = mentorProfileId ? { mentorProfileId } : {};
  return {
    provider: 'CASHFREE', providerMode: cashfreeMode(),
    paymentStatus: { in: ['SUCCESS', 'PARTIALLY_REFUNDED'] },
    providerPaymentId: { not: null }, paidAt: { not: null }, lateCharge: false,
    disputed: false, needsRefundReview: false,
    OR: [
      // Feedback unlocks completed sessions, including those with an old release date.
      { booking: { ...mentor, status: 'COMPLETED', feedback: { isNot: null } } },
      // Cancellation compensation keeps its separate refund policy.
      { booking: { ...mentor, status: 'REFUND_COMPLETED' }, releaseAfter: { lte: now } },
    ],
    refunds: { none: { status: { in: ['REQUESTED', 'PENDING'] } } },
  };
}

export async function releaseCashfreeEarnings(id, transaction) {
  const release = async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id, ...eligibleEarnings(), earningPendingMinor: { gt: 0 } },
      include: { booking: true },
    });
    if (!payment) return false;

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
    return true;
  };
  return transaction ? release(transaction) : financialTransaction(release);
}
