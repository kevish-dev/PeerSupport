import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

test('session, dashboard summaries and degraded recommendations', {
  skip: !process.env.ACCOUNT_TEST_DATABASE_URL,
}, async t => {
  const url = new URL(process.env.ACCOUNT_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && /^\/ps_payment_test\d*$/.test(url.pathname));
  assert.ok(!url.searchParams.has('host') || url.searchParams.get('host').startsWith('/'));
  process.env.DATABASE_URL = url.href;
  process.env.JWT_SECRET = randomUUID();
  const { prisma, databasePool } = await import('../src/config/database.js');
  const { default: auth } = await import('../src/routes/auth.routes.js');
  const { default: dashboard } = await import('../src/routes/menteeDashboard.routes.js');
  const { default: mentors } = await import('../src/routes/mentorBooking.routes.js');
  const { default: service } = await import('../src/services/MenteeDashboardService.js');
  const { default: analytics } = await import('../src/services/MenteeAnalyticsService.js');
  t.after(() => prisma.$disconnect());

  const app = express();
  app.use(cookieParser());
  app.use('/auth', auth);
  app.use('/dashboard', dashboard);
  app.use('/mentor', mentors);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const cookie = id => 'token=' + jwt.sign({ id }, process.env.JWT_SECRET);
  const read = async (path, id, expected = 200) => {
    const res = await fetch(origin + path, { headers: { cookie: cookie(id) } });
    assert.equal(res.status, expected);
    if (res.ok) assert.match(res.headers.get('cache-control'), /no-store/);
    return (await res.json()).data;
  };

  const person = (role, data = {}) => prisma.user.create({ data: {
    role, name: role, email: randomUUID() + '@example.invalid', ...data,
  } });
  const topic = randomUUID();
  const learner = await person('MENTEE', { menteeProfile: { create: {
    username: randomUUID(), contactNumber: '9000000000', dateOfBirth: new Date('1998-01-01'),
    education: {}, skillsets: [topic],
  } } });
  const instructor = async (role = 'MENTOR') => {
    const user = await person(role);
    return prisma.mentorProfile.create({ data: {
      userId: user.id, username: randomUUID(), contactNumber: '9000000000', bio: 'Test',
      approvalStatus: 'APPROVED', isVerified: true, expertiseTags: [topic], averageRating: 5,
      education: { mba: { college: 'Test College' } },
    } });
  };
  const booked = await instructor();
  const suggested = await instructor();
  const formerMentor = await instructor('MENTEE');
  const offering = await prisma.mentorService.create({
    data: { mentorProfileId: booked.id, title: 'Practice', price: 200, durationMinutes: 45 },
  });
  const { user } = await read('/auth/me', learner.id);
  assert.equal(user.onboardingCompleted, true);
  assert.equal(user.mentorProfileId, null);
  assert.ok(user.menteeProfileId);
  assert.equal('password' in user, false);
  assert.equal((await read('/auth/me', booked.userId)).user.mentorProfileId, booked.id);
  await read('/dashboard', booked.userId, 403);
  const empty = await read('/dashboard', learner.id);
  assert.equal(empty.viewerId, learner.id);
  assert.deepEqual(empty.stats, { totalSessions: 0, upcomingSessions: 0, hoursLearned: 0 });

  // Two completed, one expired confirmation and four upcoming bookings.
  const now = Date.now();
  for (const hour of [-3, -2, -1, 4, 2, 1, 3]) {
    const start = now + hour * 3_600_000;
    await prisma.booking.create({ data: {
      menteeId: learner.id, mentorProfileId: booked.id, mentorServiceId: offering.id,
      startTime: new Date(start), endTime: new Date(start + 45 * 60_000),
      status: hour < -1 ? 'COMPLETED' : 'CONFIRMED',
      payment: { create: { amount: 200, paymentStatus: 'SUCCESS' } },
    } });
  }
  const summary = await read('/dashboard', learner.id);
  assert.deepEqual(summary.stats, { totalSessions: 6, upcomingSessions: 4, hoursLearned: 1 });
  assert.deepEqual(summary.upcomingSessions.map(item => Date.parse(item.startTime) - now), [3600000, 7200000, 10800000]);
  assert.equal(summary.recommendedMentors[0].id, suggested.id);
  assert.equal(summary.recommendedMentors[0].pgCollege, 'Test College');
  assert.ok(summary.recommendedMentors.every(m => m.id !== booked.id && m.id !== formerMentor.id));
  const { sessionTracking } = await analytics.getFullAnalytics(learner.id);
  assert.equal(sessionTracking.upcomingSessions.length, 4);
  assert.equal(sessionTracking.upcomingSessions[0].id, summary.upcomingSessions[0].id);
  const preview = await read('/mentor/sessions?view=upcoming', booked.userId);
  const calendar = await read('/mentor/sessions', booked.userId);
  assert.equal(preview.upcomingSessions.length, 4);
  assert.deepEqual(preview.upcomingSessions, calendar.upcomingSessions.map(s => ({
    id: s.id, startTime: s.startTime, status: s.status, meetingLink: s.meetingLink,
    serviceName: s.serviceName, mentee: { name: s.mentee.name },
  })));

  const suggestions = t.mock.method(service, 'getRecommendedMentors', async () => { throw new Error('Unavailable'); });
  const partial = await read('/dashboard', learner.id);
  assert.deepEqual(partial.upcomingSessions, summary.upcomingSessions);
  assert.equal(partial.recommendationsUnavailable, true);
  assert.deepEqual(partial.recommendedMentors, []);

  suggestions.mock.mockImplementation(() => new Promise(() => {}));
  const delayed = await read('/dashboard', learner.id);
  assert.deepEqual(delayed.stats, summary.stats);
  assert.equal(delayed.recommendationsUnavailable, true);

  t.mock.method(databasePool, 'query', async () => { throw new Error('Database unavailable'); });
  await read('/auth/me', learner.id, 503);
});
