import { assertServicePrice } from '../../config/servicePricing.js';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import { CASHFREE_CHECKOUT_MINUTES, cashfreeMode, cashfreeRequest, requireCashfree, rupees, serviceError, toMinor } from '../../config/cashfree.js';
import { notifyBookingSlot } from '../bookingCalendar.js';
import { queueRefund, startRefundSubmission } from './refunds.js';
import { activeMentorAccount } from '../../utils/mentorApproval.js';
import { Prisma } from '@prisma/client';
import { createHoldWithGuard, checkConflictWithLock } from '../../utils/conflictGuard.js';
import { calculatePlatformFee } from '../../utils/financialCalculator.js';
import { assertCheckoutAvailable } from '../MaintenanceService.js';
import payments from '../PaymentService.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';
import { cashfreeCheckoutError } from './checkoutErrors.js';

const MINUTE = 60000;
const closedOrderStatuses = new Set(['EXPIRED', 'TERMINATED', 'FAILED']);
const orderPath = (id) => '/pg/orders/' + encodeURIComponent(id);

function returnUrl(checkoutId) {
  const url = new URL('/mentee/payments/return', process.env.FRONTEND_URL || 'http://localhost:3000');
  url.searchParams.set('checkoutId', checkoutId);
  return url.toString();
}

export async function beginCashfreeCheckout(bookingData, merchantPrice, suppliedKey, checkSlot) {
  await assertCheckoutAvailable();
  requireCashfree('pg');
  const mode = cashfreeMode();
  const requestId = suppliedKey || randomUUID();
  const customerPhone = String(bookingData.menteePhone ?? '').replace(/[\s()-]/g, '');
  const phone = customerPhone.match(/^(?:\+?91|0091|0)?([6-9]\d{9})$/)?.[1];
  if (!phone) throw serviceError(400, 'Enter a valid 10-digit Indian mobile number for checkout.');
  assertServicePrice(merchantPrice);
  const amountMinor = toMinor(merchantPrice);

  const lookup = () => prisma.checkoutHold.findFirst({
    where: { payment: { checkoutRequestId: requestId } },
    include: { payment: true },
  });
  let hold = await lookup();
  if (!hold) {
    const checkoutExpiresAt = new Date(Date.now() + CASHFREE_CHECKOUT_MINUTES * MINUTE);
    if (checkoutExpiresAt > bookingData.startTime) {
      throw serviceError(400, `Choose a slot that starts at least ${CASHFREE_CHECKOUT_MINUTES} minutes from now to allow time for payment.`);
    }

    const platformFeeMinor = toMinor(calculatePlatformFee(rupees(amountMinor)));
    const mentorAmountMinor = amountMinor - platformFeeMinor;
    const paymentData = {
      provider: 'CASHFREE', providerMode: mode,
      providerOrderId: 'ps_' + requestId.replaceAll('-', ''),
      checkoutRequestId: requestId, checkoutExpiresAt,
      amountMinor, platformFeeMinor, mentorAmountMinor,
      amount: rupees(amountMinor), platformFee: rupees(platformFeeMinor), mentorAmount: rupees(mentorAmountMinor),
    };
    try {
      hold = await createHoldWithGuard({ ...bookingData, menteePhone: phone, paymentData }, checkSlot);
      notifyBookingSlot(hold, 'taken');
    } catch (error) {
      if (![400, 409, 'P2002', 'P2034'].includes(error.statusCode || error.code)) throw error;
      hold = await lookup();
      if (!hold) {
        if (error.statusCode === 400) throw error;
        throw serviceError(409, 'This slot was just taken. Choose another time.');
      }
    }
  }

  const { payment } = hold;
  if (hold.menteeId !== bookingData.menteeId || hold.mentorServiceId !== bookingData.mentorServiceId ||
      hold.mentorProfileId !== bookingData.mentorProfileId || +hold.startTime !== +bookingData.startTime ||
      +hold.endTime !== +bookingData.endTime || payment.providerMode !== mode || payment.amountMinor !== amountMinor) {
    throw serviceError(409, 'This checkout request belongs to a different checkout');
  }
  if (payment.paymentStatus !== 'PENDING' || !hold.details || payment.checkoutExpiresAt <= new Date()) {
    throw Object.assign(serviceError(409, 'This checkout has ended. Check the payment status before retrying.'), {
      checkoutClosed: payment.paymentStatus === 'FAILED' || payment.paymentStatus === 'PENDING',
    });
  }

  return openCheckoutOrder(hold);
}

export async function resumeCashfreeCheckout(userId, checkoutId) {
  await assertCheckoutAvailable();
  requireCashfree('pg');
  const hold = await prisma.checkoutHold.findFirst({
    where: { id: checkoutId, menteeId: userId, payment: { providerMode: cashfreeMode() } },
    include: { payment: true },
  });
  if (!hold) {
    const status = await checkoutStatus(userId, checkoutId);
    if (status.bookingId && status.paymentStatus === 'SUCCESS') return paidOrder(checkoutId, cashfreeMode());
    throw serviceError(409, 'This checkout has ended');
  }
  if (!hold.details || hold.payment.paymentStatus !== 'PENDING' || hold.payment.checkoutExpiresAt <= new Date()) {
    throw serviceError(409, 'This checkout has ended');
  }
  return openCheckoutOrder(hold);
}

function paidOrder(checkoutId, mode) {
  return { checkoutId, order: { checkoutId, mode, status: 'PAID' } };
}

async function openCheckoutOrder(hold) {
  const { payment } = hold;
  const mode = payment.providerMode;
  await assertCheckoutAvailable();
  const customer = await prisma.user.findUnique({ where: { id: hold.menteeId }, select: { name: true, email: true } });
  let order;
  try {
    order = await getOrCreateCheckoutOrder(hold, customer);
  } catch (error) {
    if (error.statusCode !== 502) throw error;
    throw cashfreeCheckoutError(error, payment.checkoutRequestId);
  }
  assertOrderMatches(order, payment);
  if (order.order_status === 'PAID') {
    await reconcileOrder(payment, order);
    return paidOrder(hold.id, mode);
  }
  if (closedOrderStatuses.has(order.order_status)) {
    await closeUnpaidCheckout(payment);
    throw Object.assign(serviceError(409, 'This checkout has ended. Please try again.'), { checkoutClosed: true });
  }
  const stillOpen = await prisma.payment.count({
    where: { id: payment.id, bookingId: null, paymentStatus: 'PENDING', checkoutExpiresAt: { gt: new Date() } },
  });
  if (!stillOpen || order.order_status !== 'ACTIVE' || !order.payment_session_id) {
    throw serviceError(409, 'This checkout session is no longer available');
  }
  return {
    checkoutId: hold.id,
    order: { checkoutId: hold.id, mode, paymentSessionId: order.payment_session_id, expiresAt: payment.checkoutExpiresAt },
  };
}

async function getOrCreateCheckoutOrder(hold, customer) {
  const { payment } = hold;
  const path = orderPath(payment.providerOrderId);
  // Resume existing provider orders even after the remaining time is too short for creation.
  if (payment.checkoutExpiresAt.getTime() - Date.now() <= 15 * MINUTE) {
    try {
      return await cashfreeRequest('pg', path);
    } catch (error) {
      if (error.providerHttpStatus !== 404) throw error;
      throw serviceError(409, 'There is too little time left to open this checkout. Choose another slot.');
    }
  }

  try {
    return await cashfreeRequest('pg', '/pg/orders', {
      method: 'POST', key: payment.checkoutRequestId,
      body: {
        order_id: payment.providerOrderId,
        order_amount: rupees(payment.amountMinor),
        order_currency: payment.currency,
        order_expiry_time: payment.checkoutExpiresAt.toISOString(),
        customer_details: {
          customer_id: hold.menteeId,
          customer_phone: hold.details.menteePhone,
          customer_email: hold.details.menteeEmail || customer?.email,
          customer_name: customer?.name,
        },
        order_meta: { return_url: returnUrl(hold.id) },
      },
    });
  } catch (error) {
    if (error.providerHttpStatus === 409 || error.providerCode === 'order_already_exists') {
      return cashfreeRequest('pg', path);
    }
    // Only a definite creation rejection releases the hold. A timeout or a
    // failed lookup can leave a payable order that must keep its original key.
    if ([400, 401, 403, 422].includes(error.providerHttpStatus)) {
      await closeUnpaidCheckout(payment);
      error.checkoutClosed = true;
    }
    throw error;
  }
}

function assertOrderMatches(order, payment) {
  if (order.order_id !== payment.providerOrderId || order.order_currency !== payment.currency ||
      toMinor(order.order_amount) !== payment.amountMinor) {
    throw serviceError(502, 'Cashfree order details did not match the checkout');
  }
}

export async function reconcileOrder(payment, knownOrder, { allowTermination = false } = {}) {
  if (payment.providerMode !== cashfreeMode() || payment.providerPaymentId) return;

  let order = knownOrder;
  if (!order) {
    try {
      order = await cashfreeRequest('pg', orderPath(payment.providerOrderId));
    } catch (error) {
      if (error.providerHttpStatus !== 404 || payment.checkoutExpiresAt > new Date()) throw error;
      await closeUnpaidCheckout(payment);
      return;
    }
  }
  try {
    assertOrderMatches(order, payment);
  } catch (error) {
    await flagPaymentMismatch(payment);
    throw error;
  }
  if (order.order_status === 'ACTIVE') {
    const cancelled = payment.paymentStatus === 'FAILED' || payment.checkoutExpiresAt <= new Date() ||
      (payment.bookingId && await prisma.booking.count({
        where: { id: payment.bookingId, status: { in: ['CANCELLED_BY_MENTEE', 'CANCELLED_BY_MENTOR'] } },
      }));
    if (cancelled) await closeUnpaidCheckout(payment);
    if (cancelled && allowTermination) {
      order = await cashfreeRequest('pg', orderPath(payment.providerOrderId), {
        method: 'PATCH', key: payment.checkoutRequestId, body: { order_status: 'TERMINATED' },
      });
      assertOrderMatches(order, payment);
    }
  }
  if (order.order_status !== 'PAID') {
    if (closedOrderStatuses.has(order.order_status)) await closeUnpaidCheckout(payment);
    return;
  }

  const attempts = await cashfreeRequest('pg', orderPath(payment.providerOrderId) + '/payments');
  const attempt = Array.isArray(attempts) && attempts.find((item) =>
    item.payment_status === 'SUCCESS' && item.order_id === payment.providerOrderId &&
    item.payment_currency === payment.currency && toMinor(item.payment_amount) === payment.amountMinor);
  if (!attempt?.cf_payment_id) {
    await flagPaymentMismatch(payment);
    throw serviceError(502, 'Cashfree has not confirmed the matching payment');
  }

  const confirmation = await financialTransaction(async (tx) => {
    const current = await tx.payment.findUnique({
      where: { id: payment.id }, include: { booking: true, checkout: true },
    });
    if (!current || current.providerPaymentId) return null;
    assertOrderMatches(order, current);
    const hold = current.checkout;
    const now = new Date();
    // Legacy in-flight orders may still have a pending row during rollout.
    const slot = hold || current.booking;
    const available = current.paymentStatus === 'PENDING' && !current.disputed &&
      current.checkoutExpiresAt > now && slot?.startTime > now &&
      (hold ? hold.details && await canFulfil(tx, hold) : slot.status === 'PAYMENT_PENDING');
    const late = !available;
    const updated = await tx.payment.update({
      where: { id: current.id },
      data: {
        providerPaymentId: String(attempt.cf_payment_id), paymentStatus: 'SUCCESS', paidAt: new Date(),
        needsRefundReview: late || current.disputed, lateCharge: late, earningPendingMinor: late ? 0 : current.mentorAmountMinor,
        providerCheckedAt: new Date(),
      },
    });
    if (late) {
      const released = await releaseHold(tx, current);
      // A captured payment without a fulfilled booking must go back in full.
      // Disputes remain under review to avoid refunding a chargeback twice.
      const refund = current.disputed ? null : await queueRefund(tx, { ...updated, booking: current.booking }, {
        key: 'late-charge:' + current.id, reason: 'Payment received for an unavailable booking', cancelBooking: true,
      });
      return { refundId: refund?.id, released };
    }
    const booking = hold ? await confirmHold(tx, hold) : await tx.booking.update({
      where: { id: slot.id, status: 'PAYMENT_PENDING' },
      data: { status: 'CONFIRMED', meetingLink: '/meeting/' + slot.id },
    });
    const wallet = await lockWallet(tx, booking.mentorProfileId);
    await recordWalletChange(tx, wallet, {
      type: 'EARNING', key: 'cashfree:earning:' + current.id, bookingId: booking.id,
      amount: current.mentorAmountMinor, pending: current.mentorAmountMinor, description: 'Cashfree booking payment',
    });
    await payments._sendPaymentSuccessEmails(updated, booking, tx);
    return { confirmed: booking };
  });

  // Refresh open session lists only after the paid booking has committed.
  if (confirmation?.confirmed) notifyBookingSlot(confirmation.confirmed, 'taken');
  if (confirmation?.released) notifyBookingSlot(confirmation.released, 'released');
  startRefundSubmission(confirmation?.refundId);
}

async function canFulfil(tx, hold) {
  const { mentorProfileId, mentorServiceId, startTime, endTime } = hold;
  const service = await tx.mentorService.findFirst({
    where: {
      id: mentorServiceId, mentorProfileId, isActive: true,
      mentorProfile: { isVerified: true, approvalStatus: 'APPROVED', user: activeMentorAccount },
    },
    select: { id: true },
  });
  return service && !(await checkConflictWithLock(tx, mentorProfileId, startTime, endTime, null, hold.id));
}

async function confirmHold(tx, hold) {
  const { id, paymentId, mentorProfileId, mentorServiceId, menteeId, startTime, endTime, details } = hold;
  // A mentee can remove a shared file between checkout and payment.
  const documents = details.sharedDocumentIds?.length ? await tx.menteeDocument.findMany({
    where: { id: { in: details.sharedDocumentIds }, menteeProfile: { userId: menteeId } },
    select: { id: true },
  }) : [];
  const booking = await tx.booking.create({
    data: {
      id, mentorProfileId, mentorServiceId, menteeId, startTime, endTime,
      status: 'CONFIRMED', meetingLink: '/meeting/' + id,
      purposeOfCall: details.purposeOfCall, notes: details.notes,
      menteeEmail: details.menteeEmail, menteePhone: details.menteePhone,
      discussionTopic: details.discussionTopic, specificQuestions: details.specificQuestions,
      sharedFeedbackBookingId: details.sharedFeedbackBookingId,
      shareProfile: documents.length > 0,
      sharedDocuments: { create: documents.map(({ id: documentId }) => ({ documentId })) },
    },
  });
  const linked = await tx.payment.updateMany({ where: { id: paymentId, bookingId: null }, data: { bookingId: id } });
  if (!linked.count) throw serviceError(409, 'Payment already linked to a session');
  await tx.checkoutHold.delete({ where: { id } });
  return booking;
}

async function flagPaymentMismatch(payment) {
  await prisma.payment.updateMany({
    where: { id: payment.id, providerPaymentId: null },
    data: { needsRefundReview: true },
  });
}

async function releaseHold(tx, payment) {
  if (payment.checkout) {
    if (!payment.checkout.details) return null;
    return tx.checkoutHold.update({
      where: { paymentId: payment.id }, data: { details: Prisma.DbNull },
    });
  }
  if (payment.booking?.status !== 'PAYMENT_PENDING') return null;
  return tx.booking.update({
    where: { id: payment.bookingId, status: 'PAYMENT_PENDING' },
    data: { status: 'CANCELLED_BY_MENTEE', cancelledReason: 'Checkout expired' },
  });
}

async function closeUnpaidCheckout(payment) {
  const released = await financialTransaction(async (tx) => {
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, paymentStatus: 'PENDING', providerPaymentId: null },
      data: { paymentStatus: 'FAILED' },
    });
    if (!changed.count) return null;
    const current = await tx.payment.findUniqueOrThrow({
      where: { id: payment.id }, include: { checkout: true, booking: true },
    });
    return releaseHold(tx, current);
  });
  if (released) notifyBookingSlot(released, 'released');
}

// Release even when the provider is unreachable. Keep the payment reference so
// a subsequent successful webhook can still trigger a refund, never a booking.
export async function expireCheckouts() {
  const expired = await prisma.payment.findMany({
    where: {
      provider: 'CASHFREE', providerMode: cashfreeMode(), bookingId: null, providerPaymentId: null,
      paymentStatus: 'PENDING', checkoutExpiresAt: { lte: new Date() },
    },
    select: { id: true }, orderBy: { checkoutExpiresAt: 'asc' }, take: 50,
  });
  for (const payment of expired) await closeUnpaidCheckout(payment);
}

export async function checkoutStatus(userId, checkoutId) {
  // One snapshot spans promotion and subsequent rescheduling. A checkout
  // reference becomes a booking ID only after confirmed payment.
  const [payment] = await prisma.$queryRaw`
    WITH RECURSIVE chain(id, status) AS (
      SELECT id, status FROM "Booking" WHERE id = ${checkoutId} AND "menteeId" = ${userId}
      UNION
      SELECT b.id, b.status FROM "Booking" b JOIN chain ON b."parentBookingId" = chain.id
      WHERE b."menteeId" = ${userId}
    ), refs AS (
      SELECT p.id, chain.status FROM "Payment" p JOIN chain ON chain.id = p."bookingId"
      UNION ALL
      SELECT h."paymentId", NULL FROM "CheckoutHold" h WHERE h.id = ${checkoutId} AND h."menteeId" = ${userId}
    )
    SELECT p."bookingId", refs.status AS "bookingStatus", p."paymentStatus",
      p."needsRefundReview", p."checkoutExpiresAt" AS "expiresAt", refund.status AS "refundStatus"
    FROM "Payment" p JOIN refs ON refs.id = p.id
    LEFT JOIN LATERAL (
      SELECT status FROM "PaymentRefund" WHERE "paymentId" = p.id ORDER BY "createdAt" DESC LIMIT 1
    ) refund ON true
    WHERE p.provider = 'CASHFREE'
  `;
  if (!payment) throw serviceError(404, 'Checkout not found');
  if (payment.paymentStatus === 'PENDING' && payment.expiresAt <= new Date()) payment.paymentStatus = 'FAILED';
  return { checkoutId, ...payment };
}
