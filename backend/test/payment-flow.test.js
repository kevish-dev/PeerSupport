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
    if (path === '/pg/orders/' + order?.order_id) return Response.json({ ...order, order_status: 'PAID' });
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
});
