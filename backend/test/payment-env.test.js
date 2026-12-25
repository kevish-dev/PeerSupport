import test from 'node:test';
import assert from 'node:assert/strict';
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
const keys = `CASHFREE_PG_CLIENT_ID=fixture-pg
CASHFREE_PG_CLIENT_SECRET=fixture-pg-value
CASHFREE_PAYOUT_CLIENT_ID=fixture-payout
CASHFREE_PAYOUT_CLIENT_SECRET=fixture-payout-value`;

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

test('rejects incomplete, reused, sandbox or unrelated input before writing', () => {
  for (const invalid of [
    keys.replace('fixture-pg-value', ''), keys.replace('fixture-pg', 'previous'),
    keys.replace('fixture-payout', 'TEST123'), keys + '\nDATABASE_URL=changed',
  ]) assert.throws(() => preparePaymentEnv(source, flags, invalid));
  assert.throws(() => preparePaymentEnv(source, flags + '\nOTHER=overridden', keys));
  assert.throws(() => preparePaymentEnv(source.replace('https:', 'http:'), flags, keys));
});
