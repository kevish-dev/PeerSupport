import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import { cashfreeMode, cashfreeRequest, rupees, serviceError, toMinor } from '../../config/cashfree.js';
import { assertCheckoutAvailable } from '../MaintenanceService.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';

const activeRefunds = ['REQUESTED', 'PENDING'];

export async function queueRefund(tx, payment, {
  amountMinor, mentorDebitMinor, reason, key, cancelBooking = false,
}) {
  if (payment.providerMode !== cashfreeMode() || !payment.providerPaymentId || payment.disputed) {
    throw serviceError(409, 'This payment cannot be refunded in the current environment or dispute state');
  }
  const previous = await tx.paymentRefund.findMany({ where: { paymentId: payment.id } });
  const duplicate = previous.find((refund) => refund.requestKey === key);
  if (duplicate) {
    if (amountMinor !== undefined && duplicate.amountMinor !== amountMinor) {
      throw serviceError(409, 'This refund request already has a different amount');
    }
    return duplicate;
  }
  if (previous.some((refund) => activeRefunds.includes(refund.status))) {
    throw serviceError(409, 'A refund is already in progress for this payment');
  }

  const remaining = payment.amountMinor - (payment.refundedMinor || 0);
  const amount = amountMinor ?? remaining;
  if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) {
    throw serviceError(400, 'Refund amount must be positive and within the remaining payment amount');
  }
  if (await tx.payoutAllocation.findFirst({
    where: { paymentId: payment.id, payout: { status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } } },
  })) {
    throw serviceError(409, 'Resolve the withdrawal for this booking before requesting a refund');
  }

  const previousDebit = previous.filter((refund) => refund.status === 'SUCCEEDED')
    .reduce((total, refund) => total + refund.mentorDebitMinor, 0);
  const debit = payment.lateCharge ? 0 : Math.max(0, Math.min(payment.mentorAmountMinor - previousDebit,
    mentorDebitMinor ?? (Math.round(payment.mentorAmountMinor * (amount + (payment.refundedMinor || 0)) / payment.amountMinor) - previousDebit)));
  const fromPending = Math.min(payment.earningPendingMinor, debit);
  const fromAvailable = Math.min(payment.earningAvailableMinor, debit - fromPending);
  const id = randomUUID();
  const refund = await tx.paymentRefund.create({
    data: {
      id, paymentId: payment.id, requestKey: key, amountMinor: amount, mentorDebitMinor: debit,
      heldMinor: fromPending + fromAvailable, heldAvailableMinor: fromAvailable,
      recoveryMinor: debit - fromPending - fromAvailable, reason,
    },
  });
  const cancel = cancelBooking || (amount === remaining && payment.booking.status === 'CONFIRMED');
  if (cancel) {
    await tx.booking.update({
      where: { id: payment.bookingId },
      data: { status: 'REFUND_INITIATED', cancelledReason: reason || 'Refund requested' },
    });
  }
  await tx.payment.update({
    where: { id: payment.id },
    data: {
      earningPendingMinor: { decrement: fromPending },
      earningAvailableMinor: { decrement: fromAvailable },
    },
  });
  if (refund.heldMinor) {
    const wallet = await lockWallet(tx, payment.booking.mentorProfileId);
    await recordWalletChange(tx, wallet, {
      type: 'REFUND_HOLD', key: 'cashfree:refund-hold:' + id, bookingId: payment.bookingId, refundId: id,
      amount: -refund.heldMinor, pending: -fromPending, available: -fromAvailable, refundHold: refund.heldMinor,
      description: 'Booking earnings held for Cashfree refund',
    });
  }
  return refund;
}

export async function requestRefund(paymentId, { amount, reason, requestId } = {}) {
  await assertCheckoutAvailable();
  if (amount !== undefined && (typeof amount !== 'number' || rupees(toMinor(amount)) !== amount)) {
    throw serviceError(400, 'Refund amount must have at most two decimal places');
  }
  if (requestId !== undefined && !/^[0-9a-f-]{36}$/i.test(requestId)) {
    throw serviceError(400, 'Invalid refund request ID');
  }
  const refund = await financialTransaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { booking: true } });
    if (!payment || payment.provider !== 'CASHFREE') throw serviceError(404, 'Cashfree payment not found');
    const key = 'admin:' + paymentId + ':' + (requestId || (payment.refundedMinor || 0) + ':' + (amount ?? 'remaining'));
    return queueRefund(tx, payment, { amountMinor: amount === undefined ? undefined : toMinor(amount), reason, key });
  });
  return { paymentId, refundId: refund.id, refundAmount: rupees(refund.amountMinor), status: refund.status, message: 'Refund queued for Cashfree' };
}

export async function reconcileRefund(refund, allowSubmit) {
  if (!activeRefunds.includes(refund.status) || refund.payment.providerMode !== cashfreeMode()) return;
  const merchantId = refund.id.replaceAll('-', '');
  const path = '/pg/orders/' + encodeURIComponent(refund.payment.providerOrderId) + '/refunds';
  let result;
  try {
    result = await cashfreeRequest('pg', path + '/' + merchantId);
  } catch (error) {
    const canCreate = error.providerHttpStatus === 404 && refund.status === 'REQUESTED' && allowSubmit;
    if (!canCreate) throw error;
    await assertCheckoutAvailable();
    result = await cashfreeRequest('refund', path, {
      method: 'POST', key: refund.id,
      body: { refund_id: merchantId, refund_amount: rupees(refund.amountMinor), refund_note: 'PeerSupport booking refund' },
    });
  }
  if (result.refund_id !== merchantId || result.order_id !== refund.payment.providerOrderId ||
      toMinor(result.refund_amount) !== refund.amountMinor ||
      (result.refund_currency && result.refund_currency !== refund.payment.currency) ||
      (result.cf_payment_id && String(result.cf_payment_id) !== refund.payment.providerPaymentId)) {
    await prisma.paymentRefund.updateMany({
      where: { id: refund.id, status: { in: activeRefunds } },
      data: { providerStatus: 'DETAILS_MISMATCH' },
    });
    throw serviceError(502, 'Cashfree refund details did not match the request');
  }

  const succeeded = result.refund_status === 'SUCCESS';
  const failed = ['FAILED', 'CANCELLED', 'CANCELED'].includes(result.refund_status);
  await financialTransaction(async (tx) => {
    const current = await tx.paymentRefund.findUnique({ where: { id: refund.id }, include: { payment: { include: { booking: true } } } });
    if (!current || !activeRefunds.includes(current.status)) return;
    const { payment } = current;
    const restoreAvailable = failed ? current.heldAvailableMinor : 0;
    const restorePending = failed ? current.heldMinor - current.heldAvailableMinor : 0;
    await tx.paymentRefund.update({
      where: { id: current.id },
      data: {
        providerRefundId: result.cf_refund_id ? String(result.cf_refund_id) : undefined,
        providerStatus: result.refund_status, status: succeeded ? 'SUCCEEDED' : failed ? 'FAILED' : 'PENDING',
      },
    });
    if (!succeeded && !failed) return;

    if (current.heldMinor) {
      const wallet = await lockWallet(tx, payment.booking.mentorProfileId);
      await recordWalletChange(tx, wallet, {
        type: succeeded ? 'REFUND_DEBIT' : 'REFUND_HOLD',
        key: 'cashfree:refund-final:' + current.id, bookingId: payment.bookingId, refundId: current.id,
        amount: succeeded ? -current.heldMinor : current.heldMinor,
        pending: restorePending, available: restoreAvailable, refundHold: -current.heldMinor,
        description: succeeded ? 'Cashfree refund confirmed' : 'Cashfree refund failed and wallet hold released',
      });
    }

    const total = (payment.refundedMinor || 0) + (succeeded ? current.amountMinor : 0);
    const cancelled = payment.booking.status === 'REFUND_INITIATED';
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        earningPendingMinor: { increment: restorePending },
        earningAvailableMinor: { increment: restoreAvailable },
        needsRefundReview: failed || current.recoveryMinor > 0 || (payment.needsRefundReview && total < payment.amountMinor),
        ...(succeeded && {
          refundedMinor: total, refundedAmount: rupees(total), refundReason: current.reason,
          paymentStatus: total === payment.amountMinor ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          ...(cancelled && { releaseAfter: new Date() }),
        }),
      },
    });
    if (succeeded && cancelled) {
      await tx.booking.update({ where: { id: payment.bookingId }, data: { status: 'REFUND_COMPLETED' } });
    }
  });
}
