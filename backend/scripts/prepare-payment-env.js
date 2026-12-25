import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from 'dotenv';

const switches = [
  'CASHFREE_LIVE_ENABLED', 'CASHFREE_CHECKOUT_ENABLED',
  'CASHFREE_REFUNDS_ENABLED', 'CASHFREE_PAYOUTS_ENABLED',
];
const required = [
  'CASHFREE_PG_CLIENT_ID', 'CASHFREE_PG_CLIENT_SECRET',
  'CASHFREE_PAYOUT_CLIENT_ID', 'CASHFREE_PAYOUT_CLIENT_SECRET',
];
const optional = [
  'CASHFREE_PG_WEBHOOK_SECRET', 'CASHFREE_PAYOUT_WEBHOOK_SECRET', 'CASHFREE_PAYOUT_FUNDSOURCE_ID',
];

function validateNames(values, allowed) {
  if (Object.keys(values).some(name => !allowed.includes(name))) {
    throw new Error('Unexpected setting in Cashfree deployment secret');
  }
}

// Never print config contents. Only independently provisioned production keys
// can replace a sandbox configuration. Keep each credential pair together.
export function preparePaymentEnv(source, settings, credentials) {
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
  if (credentials?.trim()) {
    const live = parse(credentials);
    validateNames(live, [...required, ...optional]);
    for (const name of required) {
      const value = live[name]?.trim();
      if (!value || /^(test|sandbox|dummy|example|your[-_]|change[-_]?me|<)/i.test(value) ||
          (base.CASHFREE_ENV !== 'production' && value === base[name])) {
        throw new Error('Provide complete production credentials distinct from sandbox');
      }
      overrides[name] = value;
    }
    // Never carry a sandbox webhook secret or fund source into production.
    for (const name of optional) overrides[name] = live[name]?.trim() || '';
    if (!/^https:\/\//i.test(base.FRONTEND_URL || '')) throw new Error('Live checkout requires HTTPS');
    Object.assign(overrides, flags);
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
    process.env.CASHFREE_LIVE_SETTINGS, process.env.CASHFREE_LIVE_CREDENTIALS);
  writeFileSync('.env', next, { mode: 0o600 });
}
