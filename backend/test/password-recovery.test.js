import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

test('password recovery sends and consumes email links and revokes prior sessions', {
  skip: !process.env.ACCOUNT_TEST_DATABASE_URL,
}, async t => {
  const url = new URL(process.env.ACCOUNT_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && /^\/ps_payment_test\d*$/.test(url.pathname));
  assert.ok(!url.searchParams.has('host') || url.searchParams.get('host').startsWith('/'));
  Object.assign(process.env, {
    DATABASE_URL: url.href,
    FRONTEND_URL: 'https://example.invalid',
    JWT_SECRET: 'password-recovery-fixture',
    SMTP_HOST: '127.0.0.1',
    SMTP_USER: 'mail@example.invalid',
    SMTP_PASS: 'fixture',
  });
  const { prisma } = await import('../src/config/database.js');
  const { transporter } = await import('../src/config/mailer.js');
  const { default: notifications } = await import('../src/services/NotificationService.js');
  const { default: authRoutes } = await import('../src/routes/auth.routes.js');
  const sendMail = t.mock.method(transporter, 'sendMail', async () => {});
  t.after(() => prisma.$disconnect());

  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/auth', authRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;

  const currentPassword = 'starting-password';
  const newPassword = 'replacement-password';
  const password = await bcrypt.hash(currentPassword, 4);
  const createUser = (data = {}) => prisma.user.create({ data: {
    role: 'MENTEE', name: 'Password fixture', email: randomUUID() + '@example.invalid',
    isVerified: true, provider: 'LOCAL', password, ...data,
  } });
  const user = await createUser();
  const google = await createUser({ provider: 'GOOGLE', password: null });
  const inactive = await createUser({ isActive: false });
  const legacyCookie = id => 'token=' + jwt.sign({ id }, process.env.JWT_SECRET);
  async function request(path, status, { body, cookie } = {}) {
    const response = await fetch(origin + '/auth/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(cookie && { cookie }) },
      body: body && JSON.stringify(body),
    });
    const data = await response.json();
    assert.ok([status].flat().includes(response.status), data.message);
    return { data, status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  const forgot = email => request('forgot-password', 200, { body: { email } });
  const deliveries = recipient => prisma.emailDelivery.findMany({ where: { event: 'PASSWORD_RESET', recipient } });

  const { data: generic } = await forgot(user.email.toUpperCase());
  for (const email of [google.email, inactive.email, randomUUID() + '@example.invalid']) {
    assert.deepEqual((await forgot(email)).data, generic);
    assert.equal((await deliveries(email)).length, 0);
  }
  await forgot(user.email);
  const queued = await deliveries(user.email);
  assert.equal(queued.length, 1);
  await notifications.deliverPending();
  const sent = sendMail.mock.calls.find(call => call.arguments[0].to === user.email)?.arguments[0];
  assert.ok(sent);
  assert.equal((await deliveries(user.email))[0].payload, null);
  const link = new URL(sent.text.split('\n\n')[1]);
  assert.equal(link.origin, 'https://example.invalid');
  assert.equal(link.pathname, '/auth/reset-password');
  const token = link.hash.slice(1);
  const tokenHash = createHash('sha256').update(token).digest('hex');
  assert.equal((await prisma.passwordReset.findUnique({ where: { userId: user.id } })).tokenHash, tokenHash);

  const oldCookie = legacyCookie(user.id);
  await request('me', 200, { cookie: oldCookie });
  await request('reset-password', 400, { body: { token, password: 'too-short' } });
  const attempt = () => request('reset-password', [200, 400], { body: { token, password: newPassword } });
  const responses = await Promise.all([attempt(), attempt()]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 400]);
  await request('reset-password', 400, { body: { token, password: newPassword } });
  await request('me', 401, { cookie: oldCookie });
  await request('login', 401, { body: { email: user.email, password: currentPassword } });

  const signIn = password => request('login', 200, { body: { email: user.email, password } });
  const { cookie } = await signIn(newPassword);
  await request('change-password', 400, { cookie, body: { currentPassword, newPassword } });
  await request('change-password', 403, { cookie: legacyCookie(google.id), body: { currentPassword, newPassword } });

  const outstanding = randomBytes(32).toString('base64url');
  await prisma.passwordReset.create({ data: {
    userId: user.id, tokenHash: createHash('sha256').update(outstanding).digest('hex'),
    expiresAt: new Date(Date.now() - 1000),
  } });
  await request('reset-password', 400, { body: { token: outstanding, password: currentPassword } });
  await prisma.passwordReset.update({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() + 60_000) } });
  const { cookie: newCookie } = await request('change-password', 200, {
    cookie, body: { currentPassword: newPassword, newPassword: currentPassword },
  });
  await request('reset-password', 400, { body: { token: outstanding, password: newPassword } });
  await request('me', 401, { cookie });
  await request('me', 200, { cookie: newCookie });
  await signIn(currentPassword);

  await Promise.all([user, google, inactive].map(account => prisma.user.delete({ where: { id: account.id } })));
  await prisma.emailDelivery.deleteMany({ where: { event: 'PASSWORD_RESET', recipient: user.email } });
});
