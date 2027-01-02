import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';

test('super admins can page through filtered email history without exposing payloads', {
  skip: !process.env.ACCOUNT_TEST_DATABASE_URL,
}, async t => {
  const url = new URL(process.env.ACCOUNT_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && /^\/ps_payment_test\d*$/.test(url.pathname));
  assert.ok(!url.searchParams.has('host') || url.searchParams.get('host').startsWith('/'));
  process.env.DATABASE_URL = url.href;
  process.env.JWT_SECRET = randomUUID();
  const { prisma } = await import('../src/config/database.js');
  const { default: admin } = await import('../src/routes/admin.routes.js');
  const app = express();
  app.use(cookieParser(), admin);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const recipient = randomUUID() + '@example.invalid';
  t.after(async () => {
    server.close();
    await prisma.emailDelivery.deleteMany({ where: { recipient } });
    await prisma.user.deleteMany({ where: { email: recipient } });
    await prisma.$disconnect();
  });

  const { id } = await prisma.user.create({ data: { role: 'SUPER_ADMIN', email: recipient, name: 'Fixture' } });
  const cookie = 'token=' + jwt.sign({ id }, process.env.JWT_SECRET);
  const read = async (params, expected = 200) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/notifications/deliveries?${params}`, {
      headers: { cookie },
    });
    assert.equal(response.status, expected);
    return response.json();
  };

  // Batched deliveries commonly share a creation time.
  const ids = Array.from({ length: 53 }, () => randomUUID()).sort().reverse();
  const fixture = { recipient, subject: 'Fixture', event: 'WELCOME', createdAt: new Date('2099-01-01'), payload: { private: true } };
  await prisma.emailDelivery.createMany({ data: [
    ...ids.map(id => ({ ...fixture, id, status: 'PROCESSING' })),
    { ...fixture, status: 'SENT', createdAt: new Date('2099-01-02') },
  ] });
  const all = await read('');
  assert.equal(all.data.length, 50);
  assert.equal(all.data[0].status, 'SENT');
  assert.ok(all.data.every(row => !('payload' in row)));

  const filtered = 'status=PROCESSING&limit=10';
  const total = await prisma.emailDelivery.count({ where: { status: 'PROCESSING' } });
  const seen = [];
  for (let page = 1; page <= 6; page++) {
    const result = await read(`${filtered}&page=${page}`);
    assert.deepEqual(result.pagination, { page, limit: 10, total, totalPages: Math.ceil(total / 10) });
    seen.push(...result.data.map(row => row.id));
  }
  assert.deepEqual(seen.slice(0, ids.length), ids);
  await prisma.emailDelivery.deleteMany({ where: { recipient, id: { in: ids.slice(10) } } });
  const refreshed = await read(`${filtered}&page=999`);
  assert.equal(refreshed.pagination.page, Math.ceil((total - 43) / 10));
  for (const invalid of ['page=0', 'page=1.5', 'limit=101', 'status=UNKNOWN']) await read(invalid, 400);
  await prisma.user.update({ where: { id }, data: { role: 'ADMIN' } });
  await read('', 403);
});
