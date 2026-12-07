import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import { CASHFREE_CHECKOUT_MINUTES, cashfreeMode, cashfreeRequest, requireCashfree, rupees, serviceError, toMinor } from '../../config/cashfree.js';
import { emitSlotUpdate } from '../../config/socket.js';
import { utcToIst } from '../../utils/timezoneUtils.js';
import { createBookingWithGuard } from '../../utils/conflictGuard.js';
import { calculatePlatformFee } from '../../utils/financialCalculator.js';
import { assertCheckoutAvailable } from '../MaintenanceService.js';
import payments from '../PaymentService.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';
import { cashfreeCheckoutError } from './checkoutErrors.js';

const MINUTE = 60000;
const orderPath = (id) => '/pg/orders/' + encodeURIComponent(id);

function returnUrl(bookingId) {
  const url = new URL('/mentee/payments/return', process.env.FRONTEND_URL || 'http://localhost:3000');
  url.searchParams.set('bookingId', bookingId);
  return url.toString();
}

export async function beginCashfreeCheckout(bookingData, merchantPrice, suppliedKey, checkSlot) {
  await assertCheckoutAvailable();
  requireCashfree('pg');
  const mode = cashfreeMode();
  const requestId = suppliedKey || randomUUID();
  const customerPhone = String(bookingData.menteePhone || '').replace(/[\s()+-]/g, '');
  const phone = customerPhone.length === 12 && customerPhone.startsWith('91') ? customerPhone.slice(2) : customerPhone;
  if (!/^[6-9]\d{9}$/.test(phone)) throw serviceError(400, 'Enter a valid 10-digit Indian mobile number for checkout.');
  const amountMinor = toMinor(merchantPrice);
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 100 || amountMinor > 2147483647) {
    throw serviceError(400, 'This service price is unavailable for checkout');
  }

  const lookup = () => prisma.booking.findFirst({
    where: { payment: { checkoutRequestId: requestId } },
    include: { payment: true },
  });
  let booking = await lookup();
  if (!booking) {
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
      await checkSlot();
      booking = await createBookingWithGuard({ ...bookingData, menteePhone: phone, paymentData });
      notifySlot(booking, 'taken');
    } catch (error) {
      if (![400, 409, 'P2002', 'P2034'].includes(error.statusCode || error.code)) throw error;
      booking = await lookup();
      if (!booking) {
        if (error.statusCode === 400) throw error;
        throw serviceError(409, 'This slot was just taken. Choose another time.');
      }
    }
  }

  const { payment } = booking;
  if (booking.menteeId !== bookingData.menteeId || booking.mentorServiceId !== bookingData.mentorServiceId ||
      booking.mentorProfileId !== bookingData.mentorProfileId || +booking.startTime !== +bookingData.startTime ||
      +booking.endTime !== +bookingData.endTime || payment.providerMode !== mode) {
    throw serviceError(409, 'This checkout request belongs to a different booking');
  }
  if (payment.paymentStatus !== 'PENDING' || booking.status !== 'PAYMENT_PENDING' || payment.checkoutExpiresAt <= new Date()) {
    throw serviceError(409, 'This checkout has ended. Check your bookings for the payment status.');
  }

  return openCheckoutOrder(booking);
}

export async function resumeCashfreeCheckout(userId, bookingId) {
  await assertCheckoutAvailable();
  requireCashfree('pg');
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, menteeId: userId, payment: { provider: 'CASHFREE', providerMode: cashfreeMode() } },
    include: { payment: true },
  });
  if (!booking) throw serviceError(404, 'Checkout not found');
  if (booking.payment.providerPaymentId && booking.status === 'CONFIRMED') {
    return { bookingId, order: { bookingId, mode: cashfreeMode(), status: 'PAID' } };
  }
  if (booking.status !== 'PAYMENT_PENDING' || booking.payment.checkoutExpiresAt <= new Date()) {
    throw serviceError(409, 'This checkout has ended');
  }
  return openCheckoutOrder(booking);
}

async function openCheckoutOrder(booking) {
  const { payment } = booking;
  const mode = payment.providerMode;
  const requestId = payment.checkoutRequestId;
  await assertCheckoutAvailable();
  const customer = await prisma.user.findUnique({ where: { id: booking.menteeId }, select: { name: true, email: true } });
  let order;
  try {
    order = await getOrCreateCheckoutOrder(booking, customer);
  } catch (error) {
    if (error.statusCode !== 502) throw error;
    throw cashfreeCheckoutError(error, requestId);
  }
  assertOrderMatches(order, payment);
  if (order.order_status === 'PAID') {
    await reconcileOrder(payment, order);
    return { bookingId: booking.id, order: { bookingId: booking.id, mode, status: 'PAID' } };
  }
  if (order.order_status !== 'ACTIVE' || !order.payment_session_id) {
    throw serviceError(409, 'This checkout session is no longer available');
  }
  return {
    bookingId: booking.id,
    order: { bookingId: booking.id, mode, paymentSessionId: order.payment_session_id, expiresAt: payment.checkoutExpiresAt },
  };
}

async function getOrCreateCheckoutOrder(booking, customer) {
  const { payment } = booking;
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
          customer_id: booking.menteeId,
          customer_phone: booking.menteePhone,
          customer_email: customer?.email,
          customer_name: customer?.name,
        },
        order_meta: { return_url: returnUrl(booking.id) },
      },
    });
  } catch (error) {
    if (error.providerHttpStatus !== 409 && error.providerCode !== 'order_already_exists') throw error;
    return cashfreeRequest('pg', path);
  }
}

function assertOrderMatches(order, payment) {
  if (order.order_id !== payment.providerOrderId || order.order_currency !== payment.currency ||
      toMinor(order.order_amount) !== payment.amountMinor) {
    throw serviceError(502, 'Cashfree order details did not match the booking');
  }
}

export async function reconcileOrder(payment, knownOrder) {
  if (payment.providerMode !== cashfreeMode() || payment.providerPaymentId) return;

  let order = knownOrder;
  if (!order) {
    try {
      order = await cashfreeRequest('pg', orderPath(payment.providerOrderId));
    } catch (error) {
      if (error.providerHttpStatus !== 404 || payment.checkoutExpiresAt > new Date()) throw error;
      await closeUnpaidBooking(payment);
      return;
    }
  }
  try {
    assertOrderMatches(order, payment);
  } catch (error) {
    await flagPaymentMismatch(payment);
    throw error;
  }
  if (order.order_status !== 'PAID') {
    if (['EXPIRED', 'TERMINATED'].includes(order.order_status)) await closeUnpaidBooking(payment);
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
    const current = await tx.payment.findUnique({ where: { id: payment.id }, include: { booking: true } });
    if (!current || current.providerPaymentId) return null;
    const { booking } = current;
    const late = booking.status !== 'PAYMENT_PENDING' || booking.startTime <= new Date();
    const updated = await tx.payment.update({
      where: { id: current.id },
      data: {
        providerPaymentId: String(attempt.cf_payment_id), paymentStatus: 'SUCCESS', paidAt: new Date(),
        needsRefundReview: late || current.disputed, lateCharge: late, earningPendingMinor: late ? 0 : current.mentorAmountMinor,
        providerCheckedAt: new Date(),
      },
    });
    if (late) {
      if (booking.status === 'PAYMENT_PENDING') {
        await tx.booking.update({ where: { id: booking.id }, data: { status: 'CANCELLED_BY_MENTEE' } });
        return booking;
      }
      return null;
    }
    await tx.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED', meetingLink: '/meeting/' + booking.id } });
    const wallet = await lockWallet(tx, booking.mentorProfileId);
    await recordWalletChange(tx, wallet, {
      type: 'EARNING', key: 'cashfree:earning:' + current.id, bookingId: booking.id,
      amount: current.mentorAmountMinor, pending: current.mentorAmountMinor, description: 'Cashfree booking payment',
    });
    await payments._sendPaymentSuccessEmails(updated, booking, tx);
    return null;
  });

  if (confirmation) notifySlot(confirmation, 'released');
}

async function flagPaymentMismatch(payment) {
  await prisma.payment.updateMany({
    where: { id: payment.id, providerPaymentId: null },
    data: { needsRefundReview: true },
  });
}

async function closeUnpaidBooking(payment) {
  const booking = await financialTransaction(async (tx) => {
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, paymentStatus: 'PENDING', providerPaymentId: null },
      data: { paymentStatus: 'FAILED' },
    });
    if (!changed.count) return null;
    const released = await tx.booking.updateMany({
      where: { id: payment.bookingId, status: 'PAYMENT_PENDING' },
      data: { status: 'CANCELLED_BY_MENTEE', cancelledReason: 'Checkout expired' },
    });
    return released.count ? tx.booking.findUnique({ where: { id: payment.bookingId } }) : null;
  });
  if (booking) notifySlot(booking, 'released');
}

function notifySlot(booking, action) {
  emitSlotUpdate(booking.mentorProfileId, {
    startTime: utcToIst(booking.startTime), endTime: utcToIst(booking.endTime),
    serviceId: booking.mentorServiceId, action,
  });
}

export async function checkoutStatus(userId, bookingId) {
  const payment = await prisma.payment.findFirst({
    where: { bookingId, provider: 'CASHFREE', booking: { menteeId: userId } },
    include: { booking: { select: { status: true } } },
  });
  if (!payment) throw serviceError(404, 'Checkout not found');

  return {
    bookingId, bookingStatus: payment.booking.status, paymentStatus: payment.paymentStatus,
    needsRefundReview: payment.needsRefundReview, expiresAt: payment.checkoutExpiresAt,
  };
}
