import { randomUUID } from 'node:crypto';
import { razorpayInstance } from '../../config/razorpay.js';
import { bookingParticipants, getCalendarRevision, notifyBookingSlot, queueCancellationEmail } from '../bookingCalendar.js';
import { prisma } from '../../config/database.js';
import { cashfreeEnabled, cashfreeMode, cashfreeRequest, requireCashfree, rupees, serviceError, toMinor } from '../../config/cashfree.js';
import { assertCheckoutAvailable } from '../MaintenanceService.js';
import emailService from '../EmailService.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';

export const activeRefundStatuses = ['REQUESTED', 'PENDING'];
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
  const cashfree = payment.provider === 'CASHFREE';
  if (payment.disputed || (cashfree && payment.providerMode !== cashfreeMode())) {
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
  if (previous.some((refund) => activeRefundStatuses.includes(refund.status))) {
    throw serviceError(409, 'A refund is already in progress for this payment');
  }
  const hasProviderPayment = cashfree ? payment.providerOrderId && payment.providerPaymentId : payment.razorpayPaymentId;
  if (!hasProviderPayment || !['SUCCESS', 'PARTIALLY_REFUNDED'].includes(payment.paymentStatus)) {
    throw serviceError(409, 'Only a verified payment can be refunded');
  }

  const paidMinor = payment.amountMinor ?? toMinor(payment.amount);
  const refundedMinor = payment.refundedMinor ?? toMinor(payment.refundedAmount || 0);
  const remaining = paidMinor - refundedMinor;
  const amount = amountMinor ?? remaining;
  if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) {
    throw serviceError(400, 'Refund amount must be positive and within the remaining payment amount');
  }
  if (requireSubmissionEnabled) {
    if (cashfree) requireCashfree('refund');
    else if (!razorpayInstance) throw serviceError(503, 'Razorpay refunds are currently unavailable');
  }

  if (await tx.payoutAllocation.findFirst({
    where: { paymentId: payment.id, payout: { status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } } },
  })) {
    throw serviceError(409, 'Resolve the withdrawal for this booking before requesting a refund');
  }

  const earned = payment.mentorAmountMinor ?? toMinor(payment.mentorAmount);
  const previousDebit = previous.filter((refund) => refund.status === 'SUCCEEDED')
    .reduce((total, refund) => total + refund.mentorDebitMinor, 0);
  const debit = payment.lateCharge ? 0 : Math.max(0, Math.min(earned - previousDebit,
    mentorDebitMinor ?? (Math.round(earned * (amount + refundedMinor) / paidMinor) - previousDebit)));
  // Older Razorpay rows did not track earnings per payment. Only debit a known,
  // unreleased legacy credit and flag anything else for manual recovery.
  let pending = payment.earningPendingMinor;
  if (!cashfree && !pending && debit && refundedMinor === 0 &&
      ['CONFIRMED', 'RESCHEDULE_REQUESTED', 'IN_PROGRESS'].includes(payment.booking.status)) {
    const { inviteBookingId } = await getCalendarRevision(tx, { ...payment.booking, payment });
    const credit = await tx.walletTransaction.findUnique({
      where: { idempotencyKey: 'payment-credit:' + inviteBookingId },
    });
    const wallet = credit && await lockWallet(tx, payment.booking.mentorProfileId);
    if (wallet) {
      const cashfreePending = await tx.payment.aggregate({
        where: { provider: 'CASHFREE', booking: { mentorProfileId: payment.booking.mentorProfileId } },
        _sum: { earningPendingMinor: true },
      });
      pending = Math.min(toMinor(credit.amount), Math.max(0, (wallet.pendingMinor ?? toMinor(wallet.pendingBalance)) -
        (cashfreePending._sum.earningPendingMinor || 0)));
    }
  }
  const fromPending = Math.min(pending, debit);
  // Legacy pooled withdrawals cannot prove that an available balance still
  // belongs to this payment. Keep that recovery for staff reconciliation.
  const fromAvailable = cashfree ? Math.min(payment.earningAvailableMinor, debit - fromPending) : 0;
  const id = randomUUID();
  const configuredSpeed = process.env.CASHFREE_REFUND_SPEED || 'INSTANT';
  const refund = await tx.paymentRefund.create({
    data: {
      id, paymentId: payment.id, requestKey: key, amountMinor: amount, mentorDebitMinor: debit,
      heldMinor: fromPending + fromAvailable, heldAvailableMinor: fromAvailable,
      recoveryMinor: debit - fromPending - fromAvailable, reason,
      requestedSpeed: cashfree ? (speeds.has(configuredSpeed) ? configuredSpeed : 'STANDARD') : 'STANDARD',
    },
  });
  const cancel = cancelBooking || (amount === remaining && ['CONFIRMED', 'RESCHEDULE_REQUESTED', 'IN_PROGRESS'].includes(payment.booking?.status));
  if (cancel && payment.bookingId) {
    await tx.booking.update({
      where: { id: payment.bookingId },
      data: { status: 'REFUND_INITIATED', cancelledReason: reason || 'Refund requested' },
    });
  }
  await tx.payment.update({
    where: { id: payment.id },
    data: {
      earningPendingMinor: pending - fromPending,
      earningAvailableMinor: { decrement: fromAvailable },
    },
  });
  if (refund.heldMinor) {
    const wallet = await lockWallet(tx, payment.booking.mentorProfileId);
    await recordWalletChange(tx, wallet, {
      type: 'REFUND_HOLD', key: 'refund-hold:' + id, bookingId: payment.bookingId, refundId: id,
      amount: -refund.heldMinor, pending: -fromPending, available: -fromAvailable, refundHold: refund.heldMinor,
      description: 'Booking earnings held for refund',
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
  const { refund, released, isFullRefund } = await financialTransaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { booking: { include: bookingParticipants } } });
    if (!payment) throw serviceError(404, 'Payment not found');
    const key = 'admin:' + paymentId + ':' + (requestId || 'default:' + (amount ?? 'remaining'));
    const request = await queueRefund(tx, payment, {
      amountMinor: amount === undefined ? undefined : toMinor(amount),
      reason,
      key,
      ...(payment.booking?.cancelledBy && { mentorDebitMinor: payment.mentorAmountMinor ?? toMinor(payment.mentorAmount) }),
      requireSubmissionEnabled: true,
    });
    const paidMinor = payment.amountMinor ?? toMinor(payment.amount);
    const refundedMinor = payment.refundedMinor ?? toMinor(payment.refundedAmount || 0);
    const isFullRefund = (request.status === 'SUCCEEDED' ? refundedMinor : refundedMinor + request.amountMinor) === paidMinor;
    const booking = payment.booking;
    if (['CONFIRMED', 'RESCHEDULE_REQUESTED', 'IN_PROGRESS'].includes(booking?.status)) {
      const cancelled = await tx.booking.updateMany({
        where: { id: booking.id, status: 'REFUND_INITIATED' }, data: { cancelledBy: 'ADMIN' },
      });
      if (cancelled.count) {
        await queueCancellationEmail(tx, { ...booking, payment }, 'admin', request.reason);
        return { refund: request, released: booking, isFullRefund };
      }
    }
    return { refund: request, isFullRefund };
  });
  if (released) notifyBookingSlot(released, 'released');
  startRefundSubmission(refund.id);
  const messages = {
    REQUESTED: 'Refund queued',
    PENDING: 'The payment provider is processing the refund',
    SUCCEEDED: 'The payment provider confirmed the refund',
    FAILED: 'The payment provider did not complete the refund',
  };
  return { paymentId, refundId: refund.id, refundAmount: rupees(refund.amountMinor), status: refund.status, isFullRefund, message: messages[refund.status] };
}

// Both the immediate attempt and the worker use the same database claim.
export async function processQueuedRefund(refund, allowSubmit, now = new Date()) {
  if (!activeRefundStatuses.includes(refund.status) || refund.nextCheckAt > now) return;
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
    const refund = await prisma.paymentRefund.findUnique({ where: { id: refundId }, include: { payment: true } });
    if (refund?.status !== 'REQUESTED') return;
    if (refund.payment.provider === 'CASHFREE'
      ? cashfreeEnabled('refund') && process.env.CASHFREE_PG_CLIENT_ID && process.env.CASHFREE_PG_CLIENT_SECRET
      : razorpayInstance) await processQueuedRefund(refund, true);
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
  if (!activeRefundStatuses.includes(refund.status)) return;
  if (refund.payment.provider === 'RAZORPAY') return reconcileRazorpayRefund(refund, allowSubmit);
  if (refund.payment.providerMode !== cashfreeMode()) return;
  if (!refund.payment.providerOrderId) {
    await prisma.paymentRefund.updateMany({
      where: { id: refund.id, status: { in: activeRefundStatuses } },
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
      where: { id: refund.id, status: { in: activeRefundStatuses } },
      data: { providerStatus: 'DETAILS_MISMATCH' },
    });
    throw serviceError(502, 'Cashfree refund details did not match the request');
  }

  const acceptedSpeed = result.refund_speed?.accepted;
  const processedSpeed = result.refund_speed?.processed || (succeeded ? result.refund_mode : undefined);
  return finalizeRefund(refund, { succeeded, failed, providerId: result.cf_refund_id,
    providerStatus: result.refund_status, acceptedSpeed, processedSpeed });
}

async function reconcileRazorpayRefund(refund, allowSubmit) {
  if (!razorpayInstance) return;
  const { razorpayPaymentId, currency } = refund.payment;
  const receipt = refund.id.replaceAll('-', '');
  if (!razorpayPaymentId || refund.providerStatus === 'DETAILS_MISMATCH') return;

  let result;
  if (refund.providerRefundId) {
    result = await razorpayInstance.payments.fetchRefund(razorpayPaymentId, refund.providerRefundId);
  } else {
    const { items } = await razorpayInstance.payments.fetchMultipleRefund(razorpayPaymentId);
    result = items.find((item) => item.receipt === receipt);
    if (!result && allowSubmit && !refund.payment.disputed) {
      await assertCheckoutAvailable();
      // Razorpay requires the same receipt and request body on retry.
      result = await razorpayInstance.payments.refund(razorpayPaymentId, { receipt, amount: refund.amountMinor });
    }
  }
  if (!result) return;
  if (!result.id || result.receipt !== receipt || result.payment_id !== razorpayPaymentId ||
      result.amount !== refund.amountMinor || result.currency !== currency ||
      !['pending', 'processed', 'failed'].includes(result.status)) {
    await prisma.paymentRefund.updateMany({
      where: { id: refund.id, status: { in: activeRefundStatuses } },
      data: { providerStatus: 'DETAILS_MISMATCH' },
    });
    throw serviceError(502, 'Razorpay refund details did not match the request');
  }
  return finalizeRefund(refund, {
    succeeded: result.status === 'processed', failed: result.status === 'failed',
    providerId: result.id, providerStatus: result.status,
  });
}

async function finalizeRefund(refund, { succeeded, failed, providerId, providerStatus, acceptedSpeed, processedSpeed }) {
  const status = succeeded ? 'SUCCEEDED' : failed ? 'FAILED' : 'PENDING';
  await financialTransaction(async (tx) => {
    const current = await tx.paymentRefund.findUnique({
      where: { id: refund.id },
      include: { payment: { include: { checkout: { select: { id: true, menteeId: true } }, booking: { include: {
        mentee: { select: { name: true, email: true } },
        mentorProfile: { select: { user: { select: { name: true, email: true } } } },
      } } } } },
    });
    if (!current || !activeRefundStatuses.includes(current.status)) return;
    const { payment } = current;
    const restoreAvailable = failed ? current.heldAvailableMinor : 0;
    const restorePending = failed ? current.heldMinor - current.heldAvailableMinor : 0;
    await tx.paymentRefund.update({
      where: { id: current.id },
      data: {
        providerRefundId: providerId ? String(providerId) : undefined,
        providerStatus, status,
        acceptedSpeed: speeds.has(acceptedSpeed) ? acceptedSpeed : undefined,
        processedSpeed: speeds.has(processedSpeed) ? processedSpeed : undefined,
      },
    });
    if (current.status !== status) {
      const mentee = payment.booking?.mentee || (payment.checkout && await tx.user.findUnique({
        where: { id: payment.checkout.menteeId }, select: { name: true, email: true },
      }));
      if (mentee) await emailService.sendRefundUpdate({
        mentee,
        mentorProfile: payment.lateCharge ? null : payment.booking?.mentorProfile,
        bookingId: payment.bookingId, checkoutId: payment.checkout?.id,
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
        description: succeeded ? 'Refund confirmed' : 'Refund failed and wallet hold released',
      });
    }

    const total = (payment.refundedMinor ?? toMinor(payment.refundedAmount || 0)) + (succeeded ? current.amountMinor : 0);
    const paidMinor = payment.amountMinor ?? toMinor(payment.amount);
    const cancelled = payment.booking?.status === 'REFUND_INITIATED';
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        earningPendingMinor: { increment: restorePending },
        earningAvailableMinor: { increment: restoreAvailable },
        needsRefundReview: payment.disputed || failed || current.recoveryMinor > 0 || (payment.needsRefundReview && total < paidMinor),
        ...(succeeded && {
          refundedMinor: total, refundedAmount: rupees(total), refundReason: current.reason,
          ...(payment.provider === 'RAZORPAY' && { razorpayRefundId: providerId ? String(providerId) : undefined }),
          paymentStatus: total === paidMinor ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          ...(cancelled && { releaseAfter: new Date() }),
        }),
      },
    });
    if (succeeded && cancelled) {
      await tx.booking.update({ where: { id: payment.bookingId }, data: { status: 'REFUND_COMPLETED' } });
    }
  });
}
