import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import dotenv from 'dotenv';
import express from 'express';

test('profile photo uploads for both roles', async t => {
  // No provider credentials or database connections are needed.
  t.mock.method(dotenv, 'config', () => ({}));
  const { mentorProfileUpload, menteeProfileUpload } = await import('../src/middleware/upload.js');
  const { default: cloudinary } = await import('../src/config/cloudinary.js');
  const { prisma } = await import('../src/config/database.js');
  const transaction = prisma.$transaction;
  t.after(() => { prisma.$transaction = transaction; });
  prisma.$transaction = run => run({ $queryRaw: async () => [{ id: 'fixture' }] });
  const remove = t.mock.method(cloudinary.uploader, 'destroy', async () => ({}));
  const imageUrl = 'https://res.cloudinary.com/demo/image/upload/v1/fixture.webp';
  let documentError;
  const upload = t.mock.method(cloudinary.uploader, 'upload_stream', (options, done) => ({
    end() {
      if (documentError && !options.format) return done(documentError);
      done(null, { secure_url: options.format ? imageUrl : 'https://example.invalid/document.pdf' });
    },
  }));

  const app = express();
  app.use((req, _res, next) => { req.user = { id: 'fixture' }; next(); });
  const saved = (req, res) => res.json(req.uploadedFiles);
  app.post('/mentor', mentorProfileUpload, saved);
  app.post('/mentee', menteeProfileUpload, saved);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');

  async function send(role, bytes, { type = 'image/jpeg', document } = {}) {
    const body = new FormData();
    body.append('profilePhoto', new Blob([Buffer.alloc(bytes)], { type }), 'photo.jpg');
    if (document) body.append(document, new Blob(['fixture'], { type: 'application/pdf' }), 'file.pdf');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${role}`, { method: 'POST', body });
    return { status: response.status, data: await response.json() };
  }

  for (const [role, document] of [['mentor', 'collegeDocument'], ['mentee', 'resume']]) {
    await t.test(`${role} accepts 2 MB and keeps the companion document`, async () => {
      const { status, data } = await send(role, 2 * 1024 * 1024, { document });
      assert.equal(status, 200);
      assert.equal(data.profilePhotoUrl, imageUrl);
      assert.equal(data[document + 'Url'], 'https://example.invalid/document.pdf');
    });

    await t.test(`${role} identifies invalid photos before calling storage`, async () => {
      const count = upload.mock.callCount();
      const large = await send(role, 10 * 1024 * 1024);
      assert.equal(large.status, 413);
      assert.match(large.data.message, /profile photo under 10 MB/);
      assert.equal((await send(role, 0)).status, 400);
      assert.equal((await send(role, 100, { type: 'application/pdf' })).status, 415);
      assert.equal(upload.mock.callCount(), count);
    });
  }

  await t.test('storage errors identify the failed field and clean up only the new sibling file', async () => {
    documentError = { name: 'TimeoutError', message: 'private provider details' };
    const { status, data } = await send('mentee', 100, { document: 'resume' });
    assert.equal(status, 504);
    assert.match(data.message, /resume upload timed out/);
    assert.doesNotMatch(data.message, /private/);
    assert.equal(remove.mock.callCount(), 1);
    assert.equal(remove.mock.calls[0].arguments[0], 'fixture');
  });
});
