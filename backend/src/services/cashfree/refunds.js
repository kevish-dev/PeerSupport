import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import { cashfreeEnabled, cashfreeMode, cashfreeRequest, requireCashfree, rupees, serviceError, toMinor } from '../../config/cashfree.js';
import { assertCheckoutAvailable } from '../MaintenanceService.js';
import emailService from '../EmailService.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';

const activeRefunds = ['REQUESTED', 'PENDING'];
const failedRefunds = new Set(['FAILED', 'CANCELLED', 'CANCELED', 'REJECTED']);
const pendingRefunds = new Set(['PENDING', 'PENDING_APPROVAL', 'ONHOLD']);
const speeds = new Set(['STANDARD', 'INSTANT']);

export const latestPublicRefund = {
  orderBy: { createdAt: 'desc' },
  take: 1,
  select: { status: true, amountMinor: true, acceptedSpeed: true, processedSpeed: true },
};

export async function queueRefund(tx, payment, {
  amountMinor, mentorDebitMinor, reason, key, cancelBooking = false, requireSubmissionEnabled = false,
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
  if (!payment.providerOrderId || !['SUCCESS', 'PARTIALLY_REFUNDED'].includes(payment.paymentStatus)) {
    throw serviceError(409, 'Only a confirmed Cashfree payment with a provider order ID can be refunded');
  }

  const remaining = payment.amountMinor - (payment.refundedMinor || 0);
  const amount = amountMinor ?? remaining;
  if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) {
    throw serviceError(400, 'Refund amount must be positive and within the remaining payment amount');
  }
  if (requireSubmissionEnabled) requireCashfree('refund');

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
  const configuredSpeed = process.env.CASHFREE_REFUND_SPEED || 'INSTANT';
  const refund = await tx.paymentRefund.create({
    data: {
      id, paymentId: payment.id, requestKey: key, amountMinor: amount, mentorDebitMinor: debit,
      heldMinor: fromPending + fromAvailable, heldAvailableMinor: fromAvailable,
      recoveryMinor: debit - fromPending - fromAvailable, reason,
      requestedSpeed: speeds.has(configuredSpeed) ? configuredSpeed : 'STANDARD',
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
    return queueRefund(tx, payment, {
      amountMinor: amount === undefined ? undefined : toMinor(amount),
      reason,
      key,
      requireSubmissionEnabled: true,
    });
  });
  startRefundSubmission(refund.id);
  const messages = {
    REQUESTED: 'Refund queued for Cashfree',
    PENDING: 'Cashfree is processing the refund',
    SUCCEEDED: 'Cashfree confirmed the refund',
    FAILED: 'Cashfree did not complete the refund',
  };
  return { paymentId, refundId: refund.id, refundAmount: rupees(refund.amountMinor), status: refund.status, message: messages[refund.status] };
}

// Both the immediate attempt and the worker use the same database claim.
export async function processQueuedRefund(refund, allowSubmit, now = new Date()) {
  if (!activeRefunds.includes(refund.status) || refund.nextCheckAt > now) return;
  const claim = await prisma.paymentRefund.updateMany({
    where: { id: refund.id, nextCheckAt: refund.nextCheckAt, status: refund.status },
    data: { nextCheckAt: new Date(+now + 60_000) },
  });
  if (claim.count) await reconcileRefund(refund, allowSubmit);
}

// Run after the transaction commits. A restart or failed attempt leaves the refund queued.
export function startRefundSubmission(refundId) {
  if (!refundId) return;
  void (async () => {
    if (!cashfreeEnabled('refund') || !process.env.CASHFREE_PG_CLIENT_ID || !process.env.CASHFREE_PG_CLIENT_SECRET) return;
    const refund = await prisma.paymentRefund.findUnique({ where: { id: refundId }, include: { payment: true } });
    if (refund?.status === 'REQUESTED') await processQueuedRefund(refund, true);
  })().catch((error) => {
    console.warn('[Cashfree] refund', refundId, error.providerCode || error.code || error.statusCode || 'submission error');
  });
}

async function fetchProviderRefund(refund, path, merchantId, allowSubmit) {
  const lookupPath = path + '/' + merchantId;
  if (refund.status !== 'REQUESTED' || !allowSubmit || refund.payment.disputed || refund.providerStatus === 'DETAILS_MISMATCH') {
    return cashfreeRequest('pg', lookupPath);
  }

  await assertCheckoutAvailable();
  try {
    // The stored refund determines the same merchant ID, body and idempotency key on every attempt.
    return await cashfreeRequest('refund', path, {
      method: 'POST', key: refund.id,
      body: {
        refund_id: merchantId,
        refund_amount: rupees(refund.amountMinor),
        refund_note: 'PeerSupport booking refund',
        ...(refund.requestedSpeed && { refund_speed: refund.requestedSpeed }),
      },
    });
  } catch (submissionError) {
    try {
      // Cashfree may have accepted the request before the connection failed.
      return await cashfreeRequest('pg', lookupPath);
    } catch {
      const providerCode = typeof submissionError.providerCode === 'string' && /^[a-z0-9_.-]{1,64}$/i.test(submissionError.providerCode)
        ? submissionError.providerCode
        : undefined;
      const reason = providerCode || submissionError.providerHttpStatus || 'UNCONFIRMED';
      await prisma.paymentRefund.updateMany({
        where: { id: refund.id, status: 'REQUESTED', providerRefundId: null, providerStatus: refund.providerStatus },
        data: { providerStatus: 'SUBMISSION_ERROR:' + reason },
      });
      throw submissionError;
    }
  }
}

export async function reconcileRefund(refund, allowSubmit) {
  if (!activeRefunds.includes(refund.status) || refund.payment.providerMode !== cashfreeMode()) return;
  if (!refund.payment.providerOrderId) {
    await prisma.paymentRefund.updateMany({
      where: { id: refund.id, status: { in: activeRefunds } },
      data: { providerStatus: 'DETAILS_MISMATCH' },
    });
    return;
  }
  const merchantId = refund.id.replaceAll('-', '');
  const path = '/pg/orders/' + encodeURIComponent(refund.payment.providerOrderId) + '/refunds';
  const result = await fetchProviderRefund(refund, path, merchantId, allowSubmit);
  const succeeded = result.refund_status === 'SUCCESS';
  const failed = failedRefunds.has(result.refund_status);
  if (result.refund_id !== merchantId || result.order_id !== refund.payment.providerOrderId ||
      toMinor(result.refund_amount) !== refund.amountMinor ||
      (result.refund_currency && result.refund_currency !== refund.payment.currency) ||
      (result.cf_payment_id && String(result.cf_payment_id) !== refund.payment.providerPaymentId) ||
      (!succeeded && !failed && !pendingRefunds.has(result.refund_status))) {
    await prisma.paymentRefund.updateMany({
      where: { id: refund.id, status: { in: activeRefunds } },
      data: { providerStatus: 'DETAILS_MISMATCH' },
    });
    throw serviceError(502, 'Cashfree refund details did not match the request');
  }

  const status = succeeded ? 'SUCCEEDED' : failed ? 'FAILED' : 'PENDING';
  const acceptedSpeed = result.refund_speed?.accepted;
  const processedSpeed = result.refund_speed?.processed || (succeeded ? result.refund_mode : undefined);
  await financialTransaction(async (tx) => {
    const current = await tx.paymentRefund.findUnique({
      where: { id: refund.id },
      include: { payment: { include: { booking: { include: {
        mentee: { select: { name: true, email: true } },
        mentorProfile: { select: { user: { select: { name: true, email: true } } } },
      } } } } },
    });
    if (!current || !activeRefunds.includes(current.status)) return;
    const { payment } = current;
    const restoreAvailable = failed ? current.heldAvailableMinor : 0;
    const restorePending = failed ? current.heldMinor - current.heldAvailableMinor : 0;
    await tx.paymentRefund.update({
      where: { id: current.id },
      data: {
        providerRefundId: result.cf_refund_id ? String(result.cf_refund_id) : undefined,
        providerStatus: result.refund_status, status,
        acceptedSpeed: speeds.has(acceptedSpeed) ? acceptedSpeed : undefined,
        processedSpeed: speeds.has(processedSpeed) ? processedSpeed : undefined,
      },
    });
    if (current.status !== status) {
      await emailService.sendRefundUpdate({
        mentee: payment.booking.mentee,
        mentorProfile: payment.booking.mentorProfile,
        bookingId: payment.bookingId,
        amount: rupees(current.amountMinor),
        currency: payment.currency,
        status,
      }, tx);
    }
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
