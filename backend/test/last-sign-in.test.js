import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import express from 'express';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import bcrypt from 'bcryptjs';

test('admin last sign-in tracks new sessions only', {
  skip: !process.env.ACCOUNT_TEST_DATABASE_URL,
}, async t => {
  const url = new URL(process.env.ACCOUNT_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && /^\/ps_payment_test\d*$/.test(url.pathname));
  assert.ok(!url.searchParams.has('host') || url.searchParams.get('host').startsWith('/'));
  Object.assign(process.env, {
    DATABASE_URL: url.href, JWT_SECRET: randomUUID(), FRONTEND_URL: 'https://example.invalid',
    POSTHOG_PROJECT_TOKEN: '', SMTP_HOST: '127.0.0.1', SMTP_USER: 'mail@example.invalid', SMTP_PASS: 'fixture',
  });
  const { prisma, databasePool } = await import('../src/config/database.js');
  const { default: auth } = await import('../src/routes/auth.routes.js');
  const { default: admin } = await import('../src/services/AdminUserService.js');
  const { default: mail } = await import('../src/services/EmailService.js');
  t.mock.method(mail, 'sendWelcomeEmail', async () => {});
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/auth', auth);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port + '/auth/';
  const suffix = randomUUID() + '@example.invalid';
  t.after(async () => {
    server.close();
    const where = { email: { endsWith: suffix } };
    const users = await prisma.user.findMany({ where, select: { id: true } });
    await prisma.adminAuditLog.deleteMany({ where: { actorId: { in: users.map(u => u.id) } } });
    await prisma.user.deleteMany({ where });
    await prisma.$disconnect();
  });

  const password = 'fixture-password';
  const credentials = { email: 'student-' + suffix, password };
  const previous = new Date('2025-01-01T12:00:00Z');
  const signInTime = async id => (await prisma.user.findUniqueOrThrow({ where: { id } })).lastLoginAt;
  async function post(path, data, status) {
    const response = await fetch(origin + path, {
      method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(response.status, status);
    return response;
  }

  const registration = await post('register', { ...credentials, name: 'Student', role: 'MENTEE' }, 201);
  const { data: { user } } = await registration.json();
  assert.ok(await signInTime(user.id));
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: previous } });
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(origin + 'me', { headers: { cookie } })).status, 200);
  assert.deepEqual(await signInTime(user.id), previous);
  await post('login', { ...credentials, password: 'incorrect' }, 401);
  assert.deepEqual(await signInTime(user.id), previous);
  const login = await post('login', credentials, 200);
  assert.equal('password' in (await login.json()).data.user, false);
  const current = await signInTime(user.id);
  assert.ok(current > previous);
  assert.deepEqual((await admin.listUsers({ search: user.email })).users[0].lastLoginAt, current);
  assert.deepEqual((await admin.getUserDetail(user.id)).lastLoginAt, current);

  const mentor = await prisma.user.create({ data: {
    name: 'Mentor', role: 'MENTOR', provider: 'GOOGLE', email: 'mentor-' + suffix,
  } });
  t.mock.method(passport, 'authenticate', (_strategy, _options, done) => () => done(null, mentor));
  const callback = query => fetch(origin + 'google/callback?' + query, { redirect: 'manual' });
  assert.equal((await callback('error=access_denied')).headers.has('set-cookie'), false);
  assert.equal(await signInTime(mentor.id), null);
  assert.ok((await callback('code=fixture')).headers.has('set-cookie'));
  assert.ok(await signInTime(mentor.id));

  const staff = await prisma.user.create({ data: {
    name: 'Staff', role: 'ADMIN', email: 'staff-' + suffix, password: await bcrypt.hash(password, 4),
  } });
  const audit = { actorId: staff.id, targetId: staff.id, targetType: 'User', action: 'STAFF_SIGNED_IN', details: {} };
  await prisma.adminAuditLog.createMany({ data: [
    { ...audit, createdAt: previous },
    { ...audit, outcome: 'FAILED' },
    { ...audit, action: 'STAFF_PASSWORD_CHANGED' },
  ] });
  const migration = await readFile(new URL('../prisma/migrations/20270102000000_restore_staff_sign_ins/migration.sql', import.meta.url), 'utf8');
  await databasePool.query(migration);
  assert.deepEqual(await signInTime(staff.id), previous);
  await post('login', { email: staff.email, password }, 200);
  const latest = await signInTime(staff.id);
  assert.ok(latest > previous);
  const logs = await prisma.adminAuditLog.findMany({
    where: { actorId: staff.id, action: 'STAFF_SIGNED_IN', outcome: 'SUCCEEDED', createdAt: { gt: previous } },
  });
  assert.deepEqual(logs.map(log => log.details.method), ['password']);
  await prisma.user.update({ where: { id: staff.id }, data: { isActive: false } });
  await post('login', { email: staff.email, password }, 401);
  assert.deepEqual(await signInTime(staff.id), latest);
});
