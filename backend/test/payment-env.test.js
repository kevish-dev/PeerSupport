import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';
import { preparePaymentEnv } from '../scripts/prepare-payment-env.js';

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
  assert.deepEqual(parse(preparePaymentEnv(source, flags, '')), {
    ...parse(source), LOW_VALUE_SERVICES_ENABLED: 'true',
  });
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
