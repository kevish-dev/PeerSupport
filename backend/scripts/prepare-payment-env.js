import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from 'dotenv';

const switches = [
  'CASHFREE_LIVE_ENABLED', 'CASHFREE_CHECKOUT_ENABLED',
  'CASHFREE_REFUNDS_ENABLED', 'CASHFREE_PAYOUTS_ENABLED',
];
const gatewayPair = ['CASHFREE_PG_CLIENT_ID', 'CASHFREE_PG_CLIENT_SECRET'];
const gatewayFields = [...gatewayPair, 'CASHFREE_PG_WEBHOOK_SECRET'];
const payoutPair = ['CASHFREE_PAYOUT_CLIENT_ID', 'CASHFREE_PAYOUT_CLIENT_SECRET'];
const payoutFields = [...payoutPair, 'CASHFREE_PAYOUT_WEBHOOK_SECRET', 'CASHFREE_PAYOUT_FUNDSOURCE_ID'];

function validateNames(values, allowed) {
  if (Object.keys(values).some(name => !allowed.includes(name))) {
    throw new Error('Unexpected setting in Cashfree deployment secret');
  }
}

function readPair(live, base, names) {
  const pair = {};
  for (const name of names) {
    const value = live[name]?.trim();
    if (!value || /^(test|sandbox|dummy|example|your[-_]|change[-_]?me|<|cfsk_\w+_test_)/i.test(value) ||
        (base.CASHFREE_ENV !== 'production' && value === base[name])) {
      throw new Error('Provide complete production credentials distinct from sandbox');
    }
    pair[name] = value;
  }
  return pair;
}

// Never assemble one pair from multiple sources or inherit a sandbox signing key.
export function preparePaymentEnv(source, settings, credentials, payoutCredentials, gateway = {}) {
  if (!source.trim()) throw new Error('Missing base environment');
  if (!settings?.trim()) return source;
  const base = parse(source);
  const flags = parse(settings);
  validateNames(flags, ['CASHFREE_ENV', ...switches, 'LOW_VALUE_SERVICES_ENABLED']);
  if (flags.CASHFREE_ENV !== 'production' ||
      switches.some(name => !['true', 'false'].includes(flags[name])) ||
      !['true', 'false', undefined].includes(flags.LOW_VALUE_SERVICES_ENABLED)) {
    throw new Error('Invalid Cashfree deployment switches');
  }

  const overrides = {};
  if (flags.LOW_VALUE_SERVICES_ENABLED !== undefined) {
    overrides.LOW_VALUE_SERVICES_ENABLED = flags.LOW_VALUE_SERVICES_ENABLED;
  }
  const individual = gatewayFields.some(name => gateway[name]?.trim());
  if (individual && credentials?.trim()) {
    throw new Error('Supply either individual Cashfree PG secrets or CASHFREE_LIVE_CREDENTIALS, not both');
  }
  const hasGateway = individual || credentials?.trim();
  if (payoutCredentials?.trim() && !hasGateway) {
    throw new Error('Payout credentials require a live gateway configuration');
  }
  if (hasGateway) {
    const live = individual ? gateway : parse(credentials);
    validateNames(live, individual ? gatewayFields : [...gatewayFields, ...payoutFields]);
    if (!/^https:\/\//i.test(base.FRONTEND_URL || '')) throw new Error('Live checkout requires HTTPS');
    Object.assign(overrides, flags, readPair(live, base, gatewayPair));
    overrides.CASHFREE_PG_WEBHOOK_SECRET = live.CASHFREE_PG_WEBHOOK_SECRET?.trim() || '';

    const separate = Boolean(payoutCredentials?.trim());
    const embedded = payoutFields.some(name => live[name]?.trim());
    if (separate && embedded) throw new Error('Provide payout credentials in only one secret');
    // Blank all inherited payout settings, including the webhook verification
    // secret. The worker must never reconcile sandbox transfers in live mode.
    for (const name of payoutFields) overrides[name] = '';
    if (separate || embedded) {
      const payouts = separate ? parse(payoutCredentials) : live;
      if (separate) validateNames(payouts, payoutFields);
      Object.assign(overrides, readPair(payouts, base, payoutPair));
      overrides.CASHFREE_PAYOUT_WEBHOOK_SECRET = payouts.CASHFREE_PAYOUT_WEBHOOK_SECRET?.trim() || '';
      overrides.CASHFREE_PAYOUT_FUNDSOURCE_ID = payouts.CASHFREE_PAYOUT_FUNDSOURCE_ID?.trim() || '';
    } else {
      overrides.CASHFREE_PAYOUTS_ENABLED = 'false';
    }
  } else if (base.CASHFREE_ENV !== 'production') {
    console.log('Production credentials absent. Keeping the current payment mode.');
  }
  // A standalone production BACKEND_ENV remains authoritative when no key override is supplied.
  // dotenv reads the last definition. Preserve the original multiline base verbatim.
  const entries = Object.entries(overrides).map(([name, value]) => {
    if (/['\r\n\0]/.test(value)) throw new Error('Invalid Cashfree setting format');
    return name + "='" + value + "'";
  });
  const result = source.trimEnd() + '\n' + entries.join('\n') + '\n';
  const parsed = parse(result);
  if (Object.entries({ ...base, ...overrides }).some(([key, value]) => parsed[key] !== value)) {
    throw new Error('Payment configuration did not round-trip');
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const next = preparePaymentEnv(readFileSync('.env', 'utf8'),
    process.env.CASHFREE_LIVE_SETTINGS, process.env.CASHFREE_LIVE_CREDENTIALS,
    process.env.CASHFREE_PAYOUT_CREDENTIALS,
    Object.fromEntries(gatewayFields.map(name => [name, process.env[name]])));
  writeFileSync('.env', next, { mode: 0o600 });
}
