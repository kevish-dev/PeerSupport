import { prisma } from '../../config/database.js';
import { cashfreeMode } from '../../config/cashfree.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';

// Refund-completed cancellations can retain compensation under the refund policy.
const earningEligibleBooking = {
  OR: [{ status: 'COMPLETED', feedback: { isNot: null } }, { status: 'REFUND_COMPLETED' }],
};

function capturedPayment() {
  return {
    provider: 'CASHFREE', providerMode: cashfreeMode(),
    paymentStatus: { in: ['SUCCESS', 'PARTIALLY_REFUNDED'] },
    providerPaymentId: { not: null }, paidAt: { not: null }, lateCharge: false,
  };
}

// Use identical conditions for release, wallet display, allocation and final transfer.
export function eligibleEarnings(mentorProfileId, now = new Date()) {
  return {
    ...capturedPayment(), disputed: false, needsRefundReview: false,
    releaseAfter: { lte: now },
    booking: { ...earningEligibleBooking, ...(mentorProfileId && { mentorProfileId }) },
    refunds: { none: { status: { in: ['REQUESTED', 'PENDING'] } } },
  };
}

export async function scheduleCashfreeEarnings(bookingId, db = prisma) {
  const configured = Number(process.env.CASHFREE_EARNINGS_HOLD_HOURS?.trim() || 48);
  const hours = Number.isFinite(configured) && configured >= 0 && configured <= 720 ? configured : 48;
  const result = await db.payment.updateMany({
    where: { bookingId, ...capturedPayment(), releaseAfter: null, booking: { status: 'COMPLETED' } },
    data: { releaseAfter: new Date(Date.now() + hours * 3600000) },
  });
  return result.count > 0;
}

export async function scheduleUnscheduledEarnings() {
  const payments = await prisma.payment.findMany({
    where: { ...capturedPayment(), releaseAfter: null, earningPendingMinor: { gt: 0 }, booking: { status: 'COMPLETED' } },
    select: { bookingId: true }, take: 30,
  });
  for (const payment of payments) await scheduleCashfreeEarnings(payment.bookingId);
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
