// Deployment diagnostics only. Never print the environment, identifiers or credentials.
import 'dotenv/config';
import { cashfreeMode, requireCashfree } from '../src/config/cashfree.js';
import { servicePriceRanges } from '../src/config/servicePricing.js';

const live = cashfreeMode() === 'production';
console.log('Cashfree configuration check (no provider requests)');
console.log('Production mode:', live);
for (const product of ['PG', 'PAYOUT']) {
  const pair = ['CLIENT_ID', 'CLIENT_SECRET'].map(suffix =>
    process.env['CASHFREE_' + product + '_' + suffix]?.trim());
  const status = pair.every(Boolean)
    ? (pair.some(value => /^(test|sandbox)/i.test(value)) ? 'test credentials' : 'present')
    : (pair.some(Boolean) ? 'incomplete' : 'absent');
  console.log('Cashfree ' + product + ' configuration:', status);
}
console.log('Low-value listings:', servicePriceRanges().some(range => range.min === 1));
for (const rail of ['pg', 'refund', 'payout']) {
  let enabled = false;
  try {
    requireCashfree(rail);
    enabled = live;
  } catch (error) {
    if (error.statusCode !== 503) throw error;
  }
  console.log('Live ' + rail + ' configured:', enabled);
}
console.log('HTTPS return address:', /^https:\/\//i.test(process.env.FRONTEND_URL || ''));
