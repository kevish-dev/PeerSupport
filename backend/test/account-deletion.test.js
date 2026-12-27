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
  const { default: uploadRoutes } = await import('../src/routes/upload.routes.js');
  const { accountUploadFolder } = await import('../src/services/CloudinaryErasureService.js');
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/admin', adminRoutes);
  app.use('/auth', authRoutes);
  app.use('/upload', uploadRoutes);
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
    assert.equal(await prisma.cloudinaryErasure.count({
      where: { prefixes: { has: accountUploadFolder(target.id) } },
    }), 0);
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

  await t.test('erases owned photos, documents and backups and retries partial provider failures', async (test) => {
    const { default: cloudinary, getFolder } = await import('../src/config/cloudinary.js');
    const { runCloudinaryErasure } = await import('../src/services/CloudinaryErasureService.js');
    test.mock.method(cloudinary, 'config', () => ({
      cloud_name: 'test-cloud', api_key: 'test-key', api_secret: 'test-secret',
    }));
    const owner = await person('MENTEE');
    const unrelated = await person('MENTEE');
    const shortId = owner.id.slice(0, 8);
    const photo = getFolder('user_' + owner.id, 'avatar') + '/photo';
    const resume = getFolder('mentee_' + shortId, 'pdfs') + '/resume.pdf';
    const requested = [];
    const found = (asset_id, public_id, resource_type = 'image', status = 'active') =>
      ({ asset_id, public_id, resource_type, status, type: 'upload' });
    test.mock.method(cloudinary.search, 'expression', (expression) => {
      assert.match(expression, /status=active OR status=deleted/);
      assert.ok(expression.includes(getFolder('user_' + owner.id, '') + '*'));
      let cursor;
      return {
        max_results() { return this; },
        next_cursor(value) { cursor = value; return this; },
        async execute() {
          return cursor ? { resources: [
            found('backup', getFolder('mentor_' + owner.id, 'pdfs') + '/previous', 'image', 'deleted'),
            found('unrelated', getFolder('user_' + unrelated.id, 'avatar') + '/photo'),
            found('similar-prefix', getFolder('user_' + owner.id + '-other', 'avatar') + '/photo'),
          ] } : { resources: [
            found('photo', photo), found('resume', resume, 'raw'),
          ], next_cursor: 'page-2' };
        },
      };
    });
    let failResumeBackup = true;
    let resumeDestroyCount = 0;
    test.mock.method(globalThis, 'fetch', async (input, options) => {
      if (String(input).startsWith(address + '/')) return localFetch(input, options);
      const request = new URL(input);
      assert.equal(request.origin, 'https://api.cloudinary.com');
      if (options.method === 'POST') {
        const asset = options.body.get('asset_id');
        assert.ok(asset === 'photo' || asset === 'resume');
        assert.equal(request.pathname, '/v1_1/test-cloud/' + (asset === 'photo' ? 'image' : 'raw') + '/destroy');
        assert.equal(options.body.get('invalidate'), 'true');
        assert.ok(options.body.get('signature'));
        requested.push(['destroy', asset]);
        return Response.json({ result: asset === 'resume' && resumeDestroyCount++ > 0 ? 'not found' : 'ok' });
      }
      assert.equal(options.method, 'DELETE');
      assert.equal(request.searchParams.get('all'), 'true');
      const asset = request.pathname.split('/').pop();
      assert.ok(['photo', 'resume', 'backup'].includes(asset));
      requested.push(['backup', asset]);
      if (asset === 'resume' && failResumeBackup) {
        failResumeBackup = false;
        return new Response(null, { status: 503 });
      }
      return new Response(null, { status: asset === 'photo' ? 404 : 204 });
    });

    const lookup = { prefixes: { has: getFolder('user_' + owner.id, '') } };
    await expectStatus(await remove(owner.id), 200);
    const job = await prisma.cloudinaryErasure.findFirstOrThrow({ where: lookup });
    assert.ok(job.prefixes.includes(getFolder('mentee_' + shortId, '')));
    assert.deepEqual(requested, []);
    const makeDue = () => prisma.cloudinaryErasure.update({
      where: { id: job.id }, data: { nextAttemptAt: new Date(0) },
    });
    await makeDue();
    await runCloudinaryErasure();
    const retry = await prisma.cloudinaryErasure.findUniqueOrThrow({ where: { id: job.id } });
    assert.deepEqual(retry.prefixes, []);
    assert.deepEqual(retry.assets.map(asset => asset.id), ['resume']);
    assert.equal(retry.attempts, 1);
    assert.ok(requested.some(([step, id]) => step === 'backup' && id === 'backup'));
    await makeDue();
    await runCloudinaryErasure();
    assert.equal(await prisma.cloudinaryErasure.count({ where: { id: job.id } }), 0);
    assert.equal(requested.filter(([step, id]) => step === 'backup' && id === 'resume').length, 2);
  });

  await t.test('isolates legacy folder collisions and queues a document that finishes uploading after deletion', async (test) => {
    const { default: cloudinary, getFolder } = await import('../src/config/cloudinary.js');
    const owner = await person('MENTEE');
    const shortId = owner.id.slice(0, 8);
    await person('MENTEE', { id: shortId + randomUUID().slice(8) });
    let startUpload;
    const started = new Promise(resolve => { startUpload = resolve; });
    let finishUpload;
    test.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => ({
      end() {
        finishUpload = () => callback(null, {
          asset_id: 'late-document', resource_type: 'image', secure_url: 'https://example.invalid/resume.pdf',
        });
        startUpload(options);
      },
    }));
    const form = new FormData();
    form.append('file', new Blob(['fixture'], { type: 'application/pdf' }), 'resume.pdf');
    const upload = fetch(address + '/upload', { method: 'POST', headers: { cookie: cookie(owner.id) }, body: form });
    const options = await started;
    assert.equal(options.folder, getFolder('user_' + owner.id, 'documents'));
    assert.equal(options.overwrite, false);
    await expectStatus(await remove(owner.id), 200);
    const job = await prisma.cloudinaryErasure.findFirstOrThrow({
      where: { prefixes: { has: getFolder('user_' + owner.id, '') } },
    });
    assert.ok(job.prefixes.every(prefix => !prefix.endsWith('_' + shortId + '/')));
    finishUpload();
    await expectStatus(await upload, 409);
    assert.ok(await prisma.cloudinaryErasure.findFirst({
      where: { prefixes: { isEmpty: true }, assets: { equals: [{ id: 'late-document', resourceType: 'image' }] } },
    }));
  });
});
