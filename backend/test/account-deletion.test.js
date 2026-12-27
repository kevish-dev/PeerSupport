import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

test('admin deletion and re-registration remove the old account and its data', {
  skip: !process.env.ACCOUNT_TEST_DATABASE_URL,
}, async (t) => {
  const url = new URL(process.env.ACCOUNT_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && /^\/ps_payment_test\d*$/.test(url.pathname),
    'Use a disposable local ps_payment_test database');
  assert.ok(!url.searchParams.has('host') || url.searchParams.get('host').startsWith('/'));
  Object.assign(process.env, {
    DATABASE_URL: url.href, INDEXNOW_KEY: '', JWT_SECRET: 'account-test-only',
    GOOGLE_CLIENT_ID: 'test-app', GOOGLE_CLIENT_SECRET: 'test-secret',
    POSTHOG_PROJECT_TOKEN: '', POSTHOG_ONBOARDING_ID_SECRET: 'local-account-test-secret-fixture',
  });
  const { prisma } = await import('../src/config/database.js');
  t.after(() => prisma.$disconnect());
  const { default: passport } = await import('../src/config/passport.js');
  const { default: adminRoutes } = await import('../src/routes/admin.routes.js');
  const { default: authRoutes } = await import('../src/routes/auth.routes.js');
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/admin', adminRoutes);
  app.use('/auth', authRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const address = 'http://127.0.0.1:' + server.address().port;
  const localFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input, ...options) => {
    assert.ok(String(input).startsWith(address + '/'), 'Cannot make external calls from this test');
    return localFetch(input, ...options);
  });

  const person = (role, data = {}) => prisma.user.create({ data: {
    role, name: role, email: randomUUID() + '@example.invalid', isVerified: true, ...data,
  } });
  const cookie = (id) => 'token=' + jwt.sign({ id }, process.env.JWT_SECRET);
  const admin = await person('SUPER_ADMIN');
  const normalAdmin = await person('ADMIN');
  const mentor = await person('MENTOR');
  const profile = await prisma.mentorProfile.create({ data: {
    userId: mentor.id, username: randomUUID(), bio: 'Test', contactNumber: '9000000000',
    expertiseTags: [], averageRating: 5, searchProfileEnabled: false,
  } });
  const service = await prisma.mentorService.create({ data: {
    mentorProfileId: profile.id, title: 'Test session', price: 10, durationMinutes: 30,
  } });
  const book = (menteeId, status) => prisma.booking.create({ data: {
    menteeId, mentorProfileId: profile.id, mentorServiceId: service.id,
    startTime: new Date('2026-06-01T00:00:00Z'), endTime: new Date('2026-06-01T00:30:00Z'), status,
  } });
  const remove = (id, actor = admin.id) => fetch(address + '/admin/users/' + id, {
    method: 'DELETE', headers: { cookie: cookie(actor) },
  });
  const register = (email) => fetch(address + '/auth/register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'registration-fixture', name: 'New signup', role: 'MENTEE' }),
  });
  async function expectStatus(response, status) {
    const body = await response.json();
    assert.equal(response.status, status, body.message);
    return body.data;
  }

  await t.test('removes accounts and booking data through the admin endpoint', async () => {
    const target = await person('MENTEE');
    const other = await person('MENTEE');
    const menteeProfile = await prisma.menteeProfile.create({ data: {
      userId: target.id, username: randomUUID(), dateOfBirth: new Date('2000-01-01'),
      contactNumber: '9000000000', education: {}, skillsets: [],
    } });
    const session = await book(target.id, 'RESCHEDULE_REQUESTED');
    await expectStatus(await remove(target.id, normalAdmin.id), 403);
    await expectStatus(await remove(target.id), 409);
    await prisma.booking.update({ where: { id: session.id }, data: { status: 'COMPLETED' } });
    const payment = await prisma.payment.create({ data: {
      bookingId: session.id, provider: 'CASHFREE', providerMode: 'sandbox', providerOrderId: randomUUID(),
      providerPaymentId: randomUUID(), amount: 10, paymentStatus: 'SUCCESS',
    } });
    const refund = await prisma.paymentRefund.create({ data: {
      paymentId: payment.id, requestKey: randomUUID(), amountMinor: 100,
      mentorDebitMinor: 87, heldMinor: 87, heldAvailableMinor: 0, status: 'PENDING',
    } });
    await expectStatus(await remove(target.id), 409);
    await prisma.paymentRefund.update({ where: { id: refund.id }, data: { status: 'SUCCEEDED' } });
    const otherSession = await book(other.id, 'COMPLETED');
    const payout = await prisma.payout.create({ data: {
      mentorProfileId: profile.id, amount: 8.7, netAmount: 8.7, status: 'COMPLETED',
      allocations: { create: { paymentId: payment.id, amountMinor: 870 } },
    } });
    const wallet = await prisma.mentorWallet.create({ data: { mentorProfileId: profile.id } });
    const transaction = { walletId: wallet.id, type: 'REFUND_DEBIT', amount: 0.87, balanceBefore: 1, balanceAfter: 0.13 };
    await prisma.walletTransaction.createMany({ data: [
      { ...transaction, bookingId: session.id }, { ...transaction, refundId: refund.id },
      { ...transaction, bookingId: otherSession.id },
    ] });
    await prisma.invoice.create({ data: { paymentId: payment.id, invoiceNumber: randomUUID() } });
    await prisma.cashfreeEvent.createMany({ data: [
      { id: randomUUID(), mode: 'sandbox', kind: 'PAYMENT_SUCCESS_WEBHOOK', reference: payment.providerOrderId },
      { id: randomUUID(), mode: 'sandbox', kind: 'REFUND_STATUS_WEBHOOK', reference: refund.id.replaceAll('-', '') },
    ] });
    await prisma.review.createMany({ data: [
      { bookingId: session.id, mentorProfileId: profile.id, authorId: target.id, rating: 5 },
      { bookingId: otherSession.id, mentorProfileId: profile.id, authorId: other.id, rating: 3 },
    ] });
    await prisma.sessionFeedback.create({ data: { bookingId: session.id, mentorProfileId: profile.id } });
    await prisma.testimonial.create({ data: { bookingId: session.id, authorName: 'Example', quote: 'Example' } });
    await prisma.menteeDocument.create({ data: {
      menteeProfileId: menteeProfile.id, type: 'RESUME', name: 'Test', fileUrl: 'https://example.invalid/document',
      sharedOnBookings: { create: { bookingId: session.id } },
    } });
    await prisma.supportTicket.create({ data: {
      userId: target.id, subject: 'Example', messages: { create: { authorId: target.id, body: 'Example' } },
    } });
    await prisma.userInvitation.create({ data: { userId: target.id, tokenHash: randomUUID(), expiresAt: new Date() } });
    await prisma.emailDelivery.createMany({ data: [
      { recipient: target.email.toUpperCase(), event: 'WELCOME', subject: 'Example' },
      { recipient: mentor.email, event: 'BOOKING_CONFIRMED', subject: 'Example', payload: { text: 'Booking ID: ' + session.id } },
      { recipient: mentor.email, event: 'FEEDBACK_REMINDER', subject: 'Example', dedupeKey: 'FEEDBACK_REMINDER:' + session.id + '|24:' + mentor.email },
      { recipient: mentor.email, event: 'WELCOME', subject: 'Unrelated' },
    ] });
    const distinctId = createHmac('sha256', process.env.POSTHOG_ONBOARDING_ID_SECRET)
      .update(JSON.stringify(['mentee', target.id])).digest('hex');
    await prisma.mentorOnboardingEvent.create({ data: {
      eventKey: randomUUID(), distinctId, event: 'mentee_signup_completed', properties: {},
    } });
    const rule = await prisma.emailNotificationRule.create({ data: {
      event: randomUUID(), enabled: true, participants: true, userIds: [target.id, other.id],
    } });

    await expectStatus(await remove(target.id), 200);
    for (const [model, where] of [
      [prisma.user, { id: target.id }], [prisma.menteeProfile, { id: menteeProfile.id }],
      [prisma.menteeDocument, { menteeProfileId: menteeProfile.id }], [prisma.userInvitation, { userId: target.id }],
      [prisma.booking, { id: session.id }], [prisma.payment, { id: payment.id }],
      [prisma.invoice, { paymentId: payment.id }], [prisma.paymentRefund, { id: refund.id }],
      [prisma.payoutAllocation, { paymentId: payment.id }], [prisma.review, { bookingId: session.id }],
      [prisma.sessionFeedback, { bookingId: session.id }], [prisma.testimonial, { bookingId: session.id }],
      [prisma.supportTicket, { userId: target.id }], [prisma.supportTicketMessage, { authorId: target.id }],
      [prisma.bookingSharedDocument, { bookingId: session.id }], [prisma.mentorOnboardingEvent, { distinctId }],
      [prisma.cashfreeEvent, { reference: { in: [payment.providerOrderId, refund.id.replaceAll('-', '')] } }],
      [prisma.emailDelivery, { recipient: { equals: target.email, mode: 'insensitive' } }],
    ]) assert.equal(await model.count({ where }), 0);
    assert.deepEqual((await prisma.emailNotificationRule.findUnique({ where: { event: rule.event } })).userIds, [other.id]);
    assert.equal(await prisma.walletTransaction.count({ where: { walletId: wallet.id } }), 1);
    assert.equal(await prisma.emailDelivery.count({ where: { recipient: mentor.email } }), 1);
    assert.equal((await prisma.mentorProfile.findUnique({ where: { id: profile.id } })).averageRating, 3);
    assert.ok(await prisma.payout.findUnique({ where: { id: payout.id } }));
    const audit = await prisma.adminAuditLog.findFirst({ where: { action: 'USER_DELETED', targetId: target.id } });
    assert.deepEqual(audit.details, { role: 'MENTEE', permanent: true });
    assert.equal((await fetch(address + '/auth/me', { headers: { cookie: cookie(target.id) } })).status, 403);
    const { user } = await expectStatus(await register(target.email), 201);
    assert.notEqual(user.id, target.id);
    assert.equal(user.onboardingCompleted, false);
    const duplicate = await register(target.email);
    assert.equal(duplicate.status, 409);
    assert.equal((await duplicate.json()).message, 'Email already registered');
  });

  await t.test('repairs an older deletion while preserving deactivation and open bookings', async () => {
    const legacy = await person('MENTEE', { isActive: false, deletedAt: new Date() });
    const inactive = await person('MENTEE', { isActive: false });
    const linkedBooking = await book(legacy.id, 'CONFIRMED');
    await expectStatus(await register(inactive.email), 409);
    const blocked = await register(legacy.email);
    assert.equal(blocked.status, 409);
    assert.match((await blocked.json()).message, /awaiting permanent deletion/);
    assert.ok(await prisma.user.findUnique({ where: { id: legacy.id } }));
    const pending = await fetch(address + '/admin/users?pendingDeletion=true&search=' + legacy.email, {
      headers: { cookie: cookie(admin.id) },
    });
    assert.equal((await expectStatus(pending, 200)).users[0].pendingDeletion, true);
    await prisma.booking.update({ where: { id: linkedBooking.id }, data: { status: 'COMPLETED' } });
    const { user } = await expectStatus(await register(legacy.email), 201);
    assert.notEqual(user.id, legacy.id);
    assert.equal(await prisma.booking.count({ where: { id: linkedBooking.id } }), 0);
    assert.ok(await prisma.user.findUnique({ where: { id: inactive.id } }));
  });

  await t.test('Google can register a fresh account after an older deletion', async () => {
    const legacy = await person('MENTEE', {
      isActive: false, deletedAt: new Date(), provider: 'GOOGLE', googleId: randomUUID(),
    });
    const googleProfile = {
      id: legacy.googleId, displayName: 'Google signup',
      emails: [{ value: legacy.email, verified: true }],
    };
    const oauth = (mode) => new Promise((resolve, reject) => {
      const state = Buffer.from(JSON.stringify({ mode, role: 'MENTEE' })).toString('base64url');
      passport._strategy('google')._verify({ query: { state } }, null, null, googleProfile,
        (error, user, info) => error ? reject(error) : resolve({ user, info }));
    });
    assert.equal((await oauth('login')).info.message, 'account_inactive');
    const { user } = await oauth('register');
    assert.notEqual(user.id, legacy.id);
    assert.equal(user.googleId, legacy.googleId);
    assert.equal(await prisma.user.count({ where: { id: legacy.id } }), 0);
  });

  await t.test('simultaneous signups create exactly one replacement account', async () => {
    const legacy = await person('MENTEE', { isActive: false, deletedAt: new Date() });
    const responses = await Promise.all([register(legacy.email), register(legacy.email)]);
    assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
    await Promise.all(responses.map(response => response.json()));
    assert.equal(await prisma.user.count({ where: { email: legacy.email } }), 1);
    assert.equal(await prisma.user.count({ where: { id: legacy.id } }), 0);
  });

  await t.test('deletes the mentor’s services, bookings and payout data without deleting mentees', async () => {
    const mentee = await person('MENTEE');
    const session = await book(mentee.id, 'COMPLETED');
    const payout = await prisma.payout.create({ data: {
      mentorProfileId: profile.id, amount: 5, netAmount: 5, status: 'PROCESSING', cashfreeTransferId: randomUUID(),
    } });
    await expectStatus(await remove(mentor.id), 409);
    await prisma.payout.update({ where: { id: payout.id }, data: { status: 'COMPLETED' } });
    await prisma.cashfreeEvent.create({ data: {
      id: randomUUID(), mode: 'sandbox', kind: 'TRANSFER_SUCCESS', reference: payout.cashfreeTransferId,
    } });
    await expectStatus(await remove(mentor.id), 200);
    assert.equal(await prisma.booking.count({ where: { id: session.id } }), 0);
    assert.equal(await prisma.mentorService.count({ where: { id: service.id } }), 0);
    assert.equal(await prisma.mentorProfile.count({ where: { userId: mentor.id } }), 0);
    assert.equal(await prisma.mentorWallet.count({ where: { mentorProfileId: profile.id } }), 0);
    assert.equal(await prisma.payout.count({ where: { id: payout.id } }), 0);
    assert.equal(await prisma.cashfreeEvent.count({ where: { reference: payout.cashfreeTransferId } }), 0);
    assert.ok(await prisma.user.findUnique({ where: { id: mentee.id } }));
  });
});
