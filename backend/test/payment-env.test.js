import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';
import { preparePaymentEnv } from '../scripts/prepare-payment-env.js';
import { verifyCashfreeWebhook } from '../src/config/cashfree.js';

const source = `FRONTEND_URL=https://example.invalid
EXISTING="multi-line
value#retained"
CASHFREE_ENV=sandbox
CASHFREE_PG_CLIENT_ID=previous
CASHFREE_PAYOUT_WEBHOOK_SECRET=old
CASHFREE_LIVE_ENABLED=false`;
const flags = `CASHFREE_ENV=production
CASHFREE_LIVE_ENABLED=true
CASHFREE_CHECKOUT_ENABLED=true
CASHFREE_REFUNDS_ENABLED=true
CASHFREE_PAYOUTS_ENABLED=true
LOW_VALUE_SERVICES_ENABLED=true`;
const gateway = `CASHFREE_PG_CLIENT_ID=fixture-pg
CASHFREE_PG_CLIENT_SECRET=fixture-pg-value`;
const payouts = `CASHFREE_PAYOUT_CLIENT_ID=fixture-payout
CASHFREE_PAYOUT_CLIENT_SECRET=fixture-payout-value`;
const keys = gateway + '\n' + payouts;

test('does not promote the existing environment without separate credentials', () => {
  assert.equal(preparePaymentEnv(source, '', keys), source);
  assert.equal(preparePaymentEnv(source, '', '', '', parse(gateway)), source);
  assert.deepEqual(parse(preparePaymentEnv(source, flags, '')), {
    ...parse(source), LOW_VALUE_SERVICES_ENABLED: 'true',
  });
});

test('individual PG secrets reach the deployment script and clear any sandbox signing key', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'ps-payment-env-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const sandbox = source + '\nCASHFREE_PG_WEBHOOK_SECRET=old-test-signing-key';
  writeFileSync(join(cwd, '.env'), sandbox);
  const report = execFileSync(process.execPath, [
    fileURLToPath(new URL('../scripts/prepare-payment-env.js', import.meta.url)),
  ], {
    cwd, encoding: 'utf8',
    env: {
      CASHFREE_LIVE_SETTINGS: flags, CASHFREE_LIVE_CREDENTIALS: '',
      ...parse(gateway), CASHFREE_PG_WEBHOOK_SECRET: '', CASHFREE_PAYOUT_CREDENTIALS: '',
    },
  });
  const result = parse(readFileSync(join(cwd, '.env')));
  assert.deepEqual(result, parse(preparePaymentEnv(sandbox, flags, gateway)));
  assert.equal(result.CASHFREE_ENV, 'production');
  assert.equal(result.CASHFREE_PG_WEBHOOK_SECRET, '');
  assert.equal(result.CASHFREE_PAYOUTS_ENABLED, 'false');
  assert.doesNotMatch(report, /fixture|old-test-signing-key/);

  // Verify the key selected by the actual webhook verifier without using the host environment.
  const body = Buffer.from('{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"order":{"order_id":"fixture"}}}');
  const timestamp = '1785401067911';
  const sign = key => createHmac('sha256', key).update(timestamp).update(body).digest('base64');
  const liveSignature = sign(parse(gateway).CASHFREE_PG_CLIENT_SECRET);
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = parse(sandbox);
  assert.equal(verifyCashfreeWebhook('pg', body, timestamp, liveSignature), false);
  process.env = result;
  assert.equal(verifyCashfreeWebhook('pg', body, timestamp, liveSignature), true);
  assert.equal(verifyCashfreeWebhook('pg', body, timestamp, sign('old-test-signing-key')), false);
  assert.equal(verifyCashfreeWebhook('pg', body, timestamp, undefined), false);
});

test('separate PG inputs preserve explicit switches, optional signer and independent payout settings', () => {
  const paused = flags.replace('CASHFREE_LIVE_ENABLED=true', 'CASHFREE_LIVE_ENABLED=false');
  const pg = { ...parse(gateway), CASHFREE_PG_WEBHOOK_SECRET: 'fixture#signing' };
  const result = parse(preparePaymentEnv(source, paused, '', payouts, pg));
  assert.deepEqual(result, {
    ...parse(source), ...parse(paused), ...pg, ...parse(payouts),
    CASHFREE_PAYOUT_WEBHOOK_SECRET: '', CASHFREE_PAYOUT_FUNDSOURCE_ID: '',
  });
});

test('partial, duplicate, sandbox and malformed individual inputs fail closed', () => {
  const pg = parse(gateway);
  assert.throws(() => preparePaymentEnv(source, flags, gateway, '', pg), /either individual/);
  for (const invalid of [
    { CASHFREE_PG_CLIENT_ID: pg.CASHFREE_PG_CLIENT_ID },
    { CASHFREE_PG_CLIENT_SECRET: pg.CASHFREE_PG_CLIENT_SECRET },
    { CASHFREE_PG_WEBHOOK_SECRET: 'signing-only' },
    { ...pg, CASHFREE_PG_CLIENT_ID: 'previous' },
    { ...pg, CASHFREE_PG_CLIENT_SECRET: 'sandbox-secret' },
    { ...pg, CASHFREE_PG_CLIENT_SECRET: 'fixture\nOTHER=bad' },
  ]) assert.throws(() => preparePaymentEnv(source, flags, '', '', invalid));
});

test('applies the selected live settings without inheriting sandbox webhook keys', () => {
  const actual = parse(preparePaymentEnv(source, flags, keys));
  assert.deepEqual(actual, {
    ...parse(source), ...parse(flags), ...parse(keys),
    CASHFREE_PG_WEBHOOK_SECRET: '', CASHFREE_PAYOUT_WEBHOOK_SECRET: '', CASHFREE_PAYOUT_FUNDSOURCE_ID: '',
  });
});

test('gateway alone allows checkout and refunds without any payout access', () => {
  const sandbox = source + `
CASHFREE_PAYOUT_CLIENT_ID=old-payout
CASHFREE_PAYOUT_CLIENT_SECRET=old-payout-secret
CASHFREE_PAYOUT_FUNDSOURCE_ID=old-fund
CASHFREE_PAYOUTS_ENABLED=true`;
  const actual = parse(preparePaymentEnv(sandbox, flags, gateway));
  assert.equal(actual.CASHFREE_ENV, 'production');
  assert.equal(actual.CASHFREE_PAYOUTS_ENABLED, 'false');
  for (const field of ['CLIENT_ID', 'CLIENT_SECRET', 'WEBHOOK_SECRET', 'FUNDSOURCE_ID']) {
    assert.equal(actual['CASHFREE_PAYOUT_' + field], '');
  }
  const report = execFileSync(process.execPath, [
    fileURLToPath(new URL('../scripts/check-payment-config.js', import.meta.url)),
  ], { env: { ...actual, DOTENV_CONFIG_PATH: '/dev/null' }, encoding: 'utf8' });
  assert.match(report, /Live pg configured: true/);
  assert.match(report, /Live refund configured: true/);
  assert.match(report, /Live payout configured: false/);
  assert.doesNotMatch(report, /fixture|old-payout/);
});

test('a later payout pair preserves gateway settings and obeys the payout switch', () => {
  const combined = parse(preparePaymentEnv(source, flags, keys));
  assert.deepEqual(parse(preparePaymentEnv(source, flags, gateway, payouts)), combined);
  const paused = flags.replace('PAYOUTS_ENABLED=true', 'PAYOUTS_ENABLED=false');
  assert.equal(parse(preparePaymentEnv(source, paused, gateway, payouts)).CASHFREE_PAYOUTS_ENABLED, 'false');
});

test('rejects partial or ambiguous payout credentials', () => {
  assert.throws(() => preparePaymentEnv(source, flags, '', payouts));
  assert.throws(() => preparePaymentEnv(source, flags, keys, payouts));
  assert.throws(() => preparePaymentEnv(source, flags, gateway, 'CASHFREE_PAYOUT_CLIENT_ID=partial'));
  assert.throws(() => preparePaymentEnv(source, flags, gateway + '\nCASHFREE_PAYOUT_CLIENT_SECRET=partial'));
  assert.throws(() => preparePaymentEnv(source, flags, gateway, payouts + '\nDATABASE_URL=changed'));
});

test('rejects incomplete, reused, sandbox or unrelated input before writing', () => {
  for (const invalid of [
    keys.replace('fixture-pg-value', ''), keys.replace('fixture-pg', 'previous'),
    keys.replace('fixture-payout', 'TEST123'), keys + '\nDATABASE_URL=changed',
  ]) assert.throws(() => preparePaymentEnv(source, flags, invalid));
  assert.throws(() => preparePaymentEnv(source, flags + '\nOTHER=overridden', keys));
  assert.throws(() => preparePaymentEnv(source.replace('https:', 'http:'), flags, keys));
});
