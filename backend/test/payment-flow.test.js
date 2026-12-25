import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { assertServicePrice } from '../src/config/servicePricing.js';
import { requireCashfree } from '../src/config/cashfree.js';

test('temporary service prices are exact and reversible', () => {
  process.env.LOW_VALUE_SERVICES_ENABLED = 'true';
  for (const price of [1, 1.01, 2.55, 7, 9.99, 10, 50, 2000]) assertServicePrice(price);
  for (const price of [0.99, 1.004, 10.01, 49.99, 2001, '5', NaN, Infinity, null]) {
    assert.throws(() => assertServicePrice(price), { statusCode: 400 });
  }
  process.env.LOW_VALUE_SERVICES_ENABLED = 'false';
  assert.throws(() => assertServicePrice(5), { statusCode: 400 });
  assertServicePrice(50);
});

test('checkout, session, feedback and withdrawal', { skip: !process.env.PAYMENT_TEST_DATABASE_URL }, async (t) => {
  const url = new URL(process.env.PAYMENT_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && /^\/ps_payment_test\d*$/.test(url.pathname),
    'Use a disposable local ps_payment_test database');
  assert.ok(!url.searchParams.has('host') || url.searchParams.get('host').startsWith('/'));
  Object.assign(process.env, {
    DATABASE_URL: url.href, LOW_VALUE_SERVICES_ENABLED: 'true', INDEXNOW_KEY: '',
    RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: 'fixture', CASHFREE_REFUNDS_ENABLED: 'false',
    CASHFREE_PG_WEBHOOK_SECRET: 'fixture', CASHFREE_ENV: 'production', CASHFREE_LIVE_ENABLED: 'false', CASHFREE_CHECKOUT_ENABLED: 'true',
    CASHFREE_PAYOUTS_ENABLED: 'true', CASHFREE_EARNINGS_HOLD_HOURS: '0',
    CASHFREE_PG_CLIENT_ID: 'fixture', CASHFREE_PG_CLIENT_SECRET: 'fixture',
    CASHFREE_PAYOUT_CLIENT_ID: 'fixture', CASHFREE_PAYOUT_CLIENT_SECRET: 'fixture',
    FRONTEND_URL: 'https://example.invalid',
  });
  assert.throws(() => requireCashfree('pg'), { statusCode: 503 });
  assert.throws(() => requireCashfree('payout'), { statusCode: 503 });
  process.env.CASHFREE_ENV = 'sandbox';

  let order, transfer, submitted = 0;
  t.mock.method(globalThis, 'fetch', async (address, options) => {
    const path = new URL(address).pathname;
    assert.equal(new URL(address).host, 'sandbox.cashfree.com');
    if (path === '/pg/orders' && options.method === 'POST') {
      order = JSON.parse(options.body);
      return Response.json({ ...order, order_status: 'ACTIVE', payment_session_id: 'fixture-session' });
    }
    if (path === '/pg/orders/' + order?.order_id) {
      if (options.method === 'PATCH') {
        assert.deepEqual(JSON.parse(options.body), { order_status: 'TERMINATED' });
        return Response.json({ ...order, order_status: 'TERMINATED' });
      }
      return Response.json({ ...order, order_status: order.order_status || 'PAID' });
    }
    if (path.endsWith('/refunds') && options.method === 'POST') {
      const body = JSON.parse(options.body);
      const refund = { ...body, order_id: path.split('/')[3], cf_refund_id: body.refund_id };
      refunds.set(body.refund_id, refund);
      return Response.json({ ...refund, refund_status: refundStatus });
    }
    if (path.includes('/refunds/')) {
      const refund = refunds.get(path.split('/').at(-1));
      return refund ? Response.json({ ...refund, refund_status: refundStatus }) : Response.json({}, { status: 404 });
    }
    if (path.endsWith('/payments')) return Response.json([{
      payment_status: 'SUCCESS', order_id: order.order_id, cf_payment_id: order.order_id,
      payment_currency: 'INR', payment_amount: order.order_amount,
    }]);
    if (path === '/payout/transfers') {
      if (options.method === 'POST') {
        submitted++;
        transfer = { ...JSON.parse(options.body), status: 'SUCCESS', status_code: 'COMPLETED' };
      }
      return transfer ? Response.json(transfer) : Response.json({}, { status: 404 });
    }
    throw new Error('Unexpected provider request');
  });
  const refunds = new Map();
  let refundStatus = 'PENDING';
  const { prisma } = await import('../src/config/database.js');
  t.after(() => prisma.$disconnect());
  const { default: services } = await import('../src/services/MentorServiceService.js');
  const { default: meeting } = await import('../src/services/MeetingService.js');
  const { default: feedback } = await import('../src/services/FeedbackService.js');
  const { default: wallets } = await import('../src/services/WalletService.js');
  const { default: scheduler } = await import('../src/jobs/cronScheduler.js');
  const { beginCashfreeCheckout, reconcileOrder } = await import('../src/services/cashfree/checkout.js');
  const { receiveCashfreeWebhook, runCashfreeWorker } = await import('../src/services/cashfree/worker.js');
  const { releaseCashfreeEarnings } = await import('../src/services/cashfree/earnings.js');
  const { reserveCashfreePayout, reconcilePayout } = await import('../src/services/cashfree/payouts.js');

  assert.equal(await prisma.user.count(), 0, 'Use a fresh disposable test database');
  const person = role => prisma.user.create({ data: { name: role, role, email: randomUUID() + '@example.invalid' } });
  const mentor = await person('MENTOR');
  const mentee = await person('MENTEE');
  const profile = await prisma.mentorProfile.create({ data: {
    username: randomUUID(), userId: mentor.id, bio: 'Test', contactNumber: '9000000000', expertiseTags: [],
    isVerified: true, approvalStatus: 'APPROVED', cashfreeBeneficiaryId: randomUUID(), cashfreeBeneficiaryMode: 'sandbox',
  } });
  const service = await services.createService(mentor.id, { title: 'Practice', price: 1, durationMinutes: 30 });
  const wallet = () => wallets.getWallet(mentor.id);
  const payout = (amount, requestId) => reserveCashfreePayout(mentor.id, { amount, requestId });
  const notes = {
    strengths: 'Your example explained the team decision clearly.',
    weaknesses: 'Explain your individual role in that project.',
    recommendations: 'Practise a two-minute answer with a measurable result.',
  };
  async function book(price, offset) {
    const updated = await services.updateService(mentor.id, service.id, { price });
    const start = Date.now() + offset * 3600000;
    const details = {
      menteeId: mentee.id, mentorProfileId: profile.id, mentorServiceId: service.id,
      startTime: new Date(start), endTime: new Date(start + 1800000), menteePhone: '9000000000',
    };
    const { bookingId } = await beginCashfreeCheckout(details, updated.price, randomUUID(), async () => {});
    const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId } });
    assert.equal(order.order_amount, price);
    const paid = { ...order, order_status: 'PAID' };
    const raw = Buffer.from(JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: order.order_id } } }));
    const timestamp = String(Date.now());
    const signature = createHmac('sha256', 'fixture').update(timestamp).update(raw).digest('base64');
    const send = value => receiveCashfreeWebhook('pg')({
      body: raw, get: key => key === 'x-webhook-timestamp' ? timestamp : value,
    }, { status: code => ({ json: () => code }), sendStatus: code => code }, error => { throw error; });
    assert.equal(await send('invalid'), 401);
    assert.equal(await send(signature), 200);
    assert.equal(await send(signature), 200);
    assert.equal(await prisma.cashfreeEvent.count({ where: { reference: order.order_id } }), 1);
    await runCashfreeWorker();
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { bookingId } })).paymentStatus, 'SUCCESS');
    await reconcileOrder(payment, paid);
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    assert.equal(booking.status, 'CONFIRMED');
    await assert.rejects(feedback.submitFeedback(mentor.id, bookingId, notes), { statusCode: 409 });
    await meeting.completeBooking(booking);
    return payment;
  }

  const opened = await Promise.all([wallet(), wallets.getTransactions(mentor.id)]);
  assert.equal(opened[0].withdrawableBalance, 0);
  const session = await book(10, 2);
  const id = session.bookingId;
  assert.equal((await wallet()).feedbackHoldBalance, 8.7);
  assert.equal((await wallet()).withdrawableBalance, 0);
  await assert.rejects(payout(1), { statusCode: 400 });
  assert.equal((await feedback.listPendingForMentor(mentor.id)).length, 1);
  await assert.rejects(feedback.submitFeedback(mentee.id, id, notes), { statusCode: 403 });
  await assert.rejects(feedback.submitFeedback(mentor.id, id, { ...notes, strengths: 'short' }));
  await assert.rejects(feedback.getFeedback(randomUUID(), id), { statusCode: 403 });
  const queued = event => prisma.emailDelivery.count({ where: { event, dedupeKey: { contains: id } } });
  const later = Date.now() + 28 * 3600000;
  await scheduler._sendFeedbackReminders(later);
  await scheduler._sendFeedbackReminders(later);
  assert.equal(await queued('FEEDBACK_REMINDER'), 1);
  await Promise.all([1, 2].map(() => feedback.submitFeedback(mentor.id, id, notes)));
  await scheduler._sendFeedbackReminders(later + 48 * 3600000);
  assert.equal(await queued('FEEDBACK_REMINDER'), 1);
  assert.equal(await queued('FEEDBACK_SHARED'), 1);
  assert.equal((await feedback.listPendingForMentor(mentor.id)).length, 0);
  assert.equal((await feedback.getFeedback(mentee.id, id)).feedback.strengths, notes.strengths);
  assert.equal((await feedback.generateFeedbackPdf(mentee.id, id)).buffer.subarray(0, 4).toString(), '%PDF');
  assert.equal((await wallet()).withdrawableBalance, 8.7);
  assert.equal(await prisma.walletTransaction.count({ where: { bookingId: id } }), 2);

  const change = data => prisma.payment.update({ where: { id: session.id }, data });
  for (const block of [{ disputed: true }, { needsRefundReview: true }, { providerMode: 'production' }, { paymentStatus: 'FAILED' }]) {
    await change(block);
    assert.equal((await wallet()).withdrawableBalance, 0);
    await assert.rejects(payout(1), { statusCode: 400 });
    await change({ disputed: false, needsRefundReview: false, providerMode: 'sandbox', paymentStatus: 'SUCCESS' });
  }
  const requestId = randomUUID();
  await assert.rejects(payout(0.99), { statusCode: 400 });
  const reserved = await payout(1, requestId);
  assert.equal((await payout(1, requestId)).id, reserved.id);
  assert.equal((await wallet()).withdrawableBalance, 7.7);
  const approved = await prisma.payout.update({ where: { id: reserved.id }, data: { status: 'APPROVED' } });
  const refund = await prisma.paymentRefund.create({ data: {
    paymentId: session.id, requestKey: randomUUID(), amountMinor: 100, mentorDebitMinor: 87, heldMinor: 87, heldAvailableMinor: 87,
  } });
  await reconcilePayout(approved, true);
  assert.equal(submitted, 0);
  await prisma.paymentRefund.update({ where: { id: refund.id }, data: { status: 'FAILED' } });
  await reconcilePayout(approved, true);
  await reconcilePayout(approved, true);
  assert.equal(submitted, 1);
  assert.equal((await wallet()).withdrawnBalance, 1);

  process.env.CASHFREE_EARNINGS_HOLD_HOURS = '48';
  const held = await book(1, 4);
  await feedback.submitFeedback(mentor.id, held.bookingId, notes);
  assert.equal((await wallet()).nextReleaseAmount, 0.87);
  assert.equal((await wallet()).withdrawableBalance, 7.7);
  await prisma.payment.update({ where: { id: held.id }, data: { releaseAfter: new Date(0) } });
  await releaseCashfreeEarnings(held.id);
  assert.equal((await wallet()).withdrawableBalance, 8.57);
  process.env.CASHFREE_ENV = 'production';
  const live = await wallet();
  assert.equal(live.withdrawableBalance, 0);
  assert.equal(live.withdrawnBalance, 0);
  assert.equal(live.totalEarned, 0);
  assert.equal(live.payoutAccountLinked, false);

  await t.test('cancellation policy, replacement slots and calendar revisions', async () => {
    process.env.CASHFREE_ENV = 'sandbox';
    const { default: cancellation, getCancellationRefundPercentage } = await import('../src/services/CancellationService.js');
    const { default: admin } = await import('../src/services/AdminBookingService.js');
    const { default: bookings } = await import('../src/services/v2/BookingService.js');
    const { default: slots } = await import('../src/services/v2/SlotQueryService.js');
    const { default: mentorSessions } = await import('../src/services/MentorBookingService.js');
    const { reconcileRefund, queueRefund } = await import('../src/services/cashfree/refunds.js');
    const { financialTransaction } = await import('../src/services/cashfree/ledger.js');
    const { checkoutStatus } = await import('../src/services/cashfree/checkout.js');
    const { utcToIstDateString, istToUtc } = await import('../src/utils/timezoneUtils.js');
    const now = Date.now();
    const hours = (h) => new Date(now + h * 3600000);
    assert.equal(getCancellationRefundPercentage(hours(24.01), 'mentee', now), 100);
    assert.equal(getCancellationRefundPercentage(hours(24), 'mentee', now), 50);
    assert.equal(getCancellationRefundPercentage(hours(12), 'mentee', now), 50);
    assert.equal(getCancellationRefundPercentage(hours(11.99), 'mentee', now), 0);
    assert.equal(getCancellationRefundPercentage(hours(1), 'mentor', now), 100);

    async function makeBooking(startTime, { pending = false, legacy = false } = {}) {
      const endTime = new Date(+startTime + 1800000);
      const providerOrderId = 'order_' + randomUUID();
      if (!legacy) order = { order_id: providerOrderId, order_currency: 'INR', order_amount: 10 };
      return prisma.booking.create({
        include: { payment: true },
        data: {
          mentorProfileId: profile.id, menteeId: mentee.id, mentorServiceId: service.id, startTime, endTime,
          status: pending ? 'PAYMENT_PENDING' : 'CONFIRMED',
          payment: { create: {
            provider: legacy ? 'RAZORPAY' : 'CASHFREE', amount: 10, mentorAmount: pending ? 0 : 8.7,
            ...(legacy ? { razorpayPaymentId: pending ? null : providerOrderId } : {
              providerMode: 'sandbox', providerOrderId, providerPaymentId: pending ? null : providerOrderId,
              amountMinor: 1000, mentorAmountMinor: 870, checkoutRequestId: randomUUID(), checkoutExpiresAt: hours(0.2),
            }),
            paymentStatus: pending ? 'PENDING' : 'SUCCESS', paidAt: pending ? null : new Date(),
          } },
        },
      });
    }

    async function latest(paymentId) {
      return prisma.paymentRefund.findFirstOrThrow({
        where: { paymentId }, orderBy: { createdAt: 'desc' }, include: { payment: true },
      });
    }
    async function finishCashfree(paymentId, status = 'SUCCESS') {
      const queued = await latest(paymentId);
      const id = queued.id.replaceAll('-', '');
      refunds.set(id, { refund_id: id, order_id: queued.payment.providerOrderId, refund_amount: queued.amountMinor / 100, cf_refund_id: id });
      refundStatus = status;
      await reconcileRefund(queued, false);
      return latest(paymentId);
    }

    const partial = await makeBooking(hours(16));
    await assert.rejects(cancellation.cancelBooking(randomUUID(), partial.id), { statusCode: 403 });
    const results = await Promise.all([1, 2].map(() => cancellation.cancelBooking(mentee.id, partial.id)));
    assert.deepEqual(results.map((result) => result.refund.amount), [5, 5]);
    assert.equal(await prisma.paymentRefund.count({ where: { paymentId: partial.payment.id } }), 1);
    assert.equal((await finishCashfree(partial.payment.id, 'PENDING')).payment.paymentStatus, 'SUCCESS');
    assert.equal((await finishCashfree(partial.payment.id)).payment.paymentStatus, 'PARTIALLY_REFUNDED');

    const close = await makeBooking(hours(4));
    assert.equal((await cancellation.cancelBooking(mentee.id, close.id)).refund.eligible, false);
    const mentorCancel = await makeBooking(hours(5), { pending: true });
    await reconcileOrder(mentorCancel.payment, { ...order, order_status: 'PAID' });
    const beforeHold = await prisma.mentorWallet.findUniqueOrThrow({ where: { mentorProfileId: profile.id } });
    assert.equal((await cancellation.cancelBooking(mentor.id, mentorCancel.id)).refund.amount, 10);
    const held = await latest(mentorCancel.payment.id);
    assert.equal(held.heldMinor, 870);
    assert.equal(held.payment.earningPendingMinor, 0);
    const failed = await finishCashfree(mentorCancel.payment.id, 'FAILED');
    assert.equal(failed.payment.needsRefundReview, true);
    assert.equal(failed.payment.paymentStatus, 'SUCCESS');
    assert.equal(failed.payment.earningPendingMinor, 870);
    const afterFailure = await prisma.mentorWallet.findUniqueOrThrow({ where: { mentorProfileId: profile.id } });
    assert.equal(afterFailure.pendingMinor, beforeHold.pendingMinor);
    assert.equal(afterFailure.refundHoldMinor, beforeHold.refundHoldMinor);
    assert.equal(await releaseCashfreeEarnings(mentorCancel.payment.id), false);

    const checkout = await makeBooking(hours(6), { pending: true });
    order.order_status = 'ACTIVE';
    await cancellation.cancelBooking(mentee.id, checkout.id);
    await reconcileOrder(checkout.payment, undefined, { allowTermination: true });
    assert.equal((await checkoutStatus(mentee.id, checkout.id)).paymentStatus, 'FAILED');
    // A webhook can still arrive after checkout termination or a released hold.
    order.order_status = 'PAID';
    await reconcileOrder(checkout.payment);
    assert.equal((await latest(checkout.payment.id)).amountMinor, 1000);
    assert.equal((await latest(checkout.payment.id)).payment.earningPendingMinor, 0);
    assert.equal((await finishCashfree(checkout.payment.id)).payment.needsRefundReview, false);
    assert.equal((await checkoutStatus(mentee.id, checkout.id)).refundStatus, 'SUCCEEDED');

    const date = utcToIstDateString(hours(80));
    const first = await makeBooking(istToUtc(date + 'T10:00:00'));
    await prisma.mentorService.update({ where: { id: service.id }, data: { price: 80, durationMinutes: 60, isActive: false } });
    for (let i = 0; i < 2; i++) await prisma.availabilityWindow.create({
      data: {
        mentorProfileId: profile.id, specificDate: new Date(date + 'T00:00:00Z'),
        startTime: new Date('1970-01-01T10:00:00Z'), endTime: new Date('1970-01-01T13:00:00Z'),
        windowServices: { create: { mentorServiceId: service.id } },
      },
    });
    const query = { serviceId: service.id, date, rescheduleBookingId: first.id };
    await assert.rejects(slots.getSlots(profile.id, query, randomUUID()), { statusCode: 403 });
    const offered = await slots.getSlots(profile.id, query, mentee.id);
    assert.equal(offered.slots.length, 6);
    assert.equal(offered.service.durationMinutes, 30);
    assert.equal(offered.service.price, 80);
    await assert.rejects(bookings.rescheduleBooking(mentee.id, first.id, offered.slots[0]), { statusCode: 400 });
    const other = await makeBooking(istToUtc(date + 'T11:00:00'));
    const race = await Promise.allSettled([
      bookings.rescheduleBooking(mentor.id, first.id, offered.slots[4]),
      bookings.rescheduleBooking(mentee.id, other.id, offered.slots[4]),
    ]);
    assert.equal(race.filter((result) => result.status === 'fulfilled').length, 1);
    const moved = race.find((result) => result.status === 'fulfilled').value;
    const root = race[0].status === 'fulfilled' ? first : other;
    assert.equal((await checkoutStatus(mentee.id, root.id)).bookingId, moved.id);
    assert.equal(moved.service.price, 10);
    assert.equal(moved.service.durationMinutes, 30);
    const twice = await bookings.rescheduleBooking(mentee.id, moved.id, offered.slots[5]);
    assert.equal(twice.payment.id, root.payment.id);
    assert.equal(twice.meetingLink, '/meeting/' + twice.id);
    const calendar = () => mentorSessions.getSessions(profile.id, { month: Number(date.slice(5, 7)), year: Number(date.slice(0, 4)) });
    assert.ok((await calendar()).upcomingSessions.some(({ id }) => id === twice.id));
    assert.equal((await calendar()).calendarSessions.some(({ id }) => id === root.id || id === moved.id), false);

    const paid = await prisma.payment.findUniqueOrThrow({ where: { id: root.payment.id }, include: { booking: true } });
    await financialTransaction((tx) => queueRefund(tx, paid, { key: 'partial-before-cancel', amountMinor: 200 }));
    await assert.rejects(bookings.rescheduleBooking(mentor.id, twice.id, offered.slots[4]), { statusCode: 409 });
    await finishCashfree(paid.id);
    assert.equal((await admin.adminCancel(twice.id)).refund.amount, 8);
    await finishCashfree(paid.id);
    assert.equal((await calendar()).upcomingSessions.some(({ id }) => id === twice.id), false);
    const events = await prisma.emailDelivery.findMany({ where: { event: { in: ['BOOKING_RESCHEDULED', 'BOOKING_CANCELLED'] } } });
    const invite = events.filter(({ payload }) => payload.icalEvent?.content.includes('booking-' + root.id + '@peersupport'));
    assert.equal(invite.length, 6);
    for (const sequence of [1, 2, 3]) {
      const pair = invite.filter(({ payload }) => payload.icalEvent.content.includes('SEQUENCE:' + sequence + '\r\n'));
      assert.equal(pair.length, 2);
      assert.ok(pair.every(({ payload }) => payload.icalEvent.method === (sequence === 3 ? 'CANCEL' : 'REQUEST')));
    }

    const { razorpayInstance } = await import('../src/config/razorpay.js');
    const legacy = await makeBooking(hours(20), { legacy: true });
    let providerRefund;
    t.mock.method(razorpayInstance.payments, 'fetchMultipleRefund', async () => ({ items: [] }));
    t.mock.method(razorpayInstance.payments, 'refund', async (paymentId, body) => {
      assert.equal(paymentId, legacy.payment.razorpayPaymentId);
      providerRefund = { ...body, id: 'rfnd_fixture', payment_id: paymentId, currency: 'INR', status: 'pending' };
      return providerRefund;
    });
    t.mock.method(razorpayInstance.payments, 'fetchRefund', async () => ({ ...providerRefund, status: 'processed' }));
    assert.equal((await cancellation.cancelBooking(mentee.id, legacy.id)).refund.amount, 5);
    for (let i = 0; i < 50 && (await latest(legacy.payment.id)).status === 'REQUESTED'; i++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const legacyPending = await latest(legacy.payment.id);
    assert.equal(legacyPending.status, 'PENDING');
    assert.equal(legacyPending.payment.paymentStatus, 'SUCCESS');
    await reconcileRefund(legacyPending, false);
    assert.equal((await latest(legacy.payment.id)).payment.paymentStatus, 'PARTIALLY_REFUNDED');
  });
});
