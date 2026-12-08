import { createHmac, timingSafeEqual } from 'node:crypto';

// Cashfree requires more than 15 minutes when it receives the order.
export const CASHFREE_CHECKOUT_MINUTES = 16;

export const serviceError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
export const toMinor = (amount) => Math.round(Number(amount) * 100);
export const rupees = (minor) => minor / 100;

export function cashfreeMode() {
  const mode = process.env.CASHFREE_ENV || 'sandbox';
  if (!['sandbox', 'production'].includes(mode)) throw serviceError(503, 'Invalid Cashfree environment');
  return mode;
}

export function cashfreeEnabled(rail) {
  const flags = {
    pg: 'CASHFREE_CHECKOUT_ENABLED',
    refund: 'CASHFREE_REFUNDS_ENABLED',
    payout: 'CASHFREE_PAYOUTS_ENABLED',
  };
  const flag = flags[rail];
  return process.env[flag] === 'true' &&
    (cashfreeMode() === 'sandbox' || process.env.CASHFREE_LIVE_ENABLED === 'true');
}

export function requireCashfree(rail) {
  const prefix = rail === 'payout' ? 'CASHFREE_PAYOUT' : 'CASHFREE_PG';
  if (!cashfreeEnabled(rail) || !process.env[prefix + '_CLIENT_ID'] || !process.env[prefix + '_CLIENT_SECRET']) {
    if (rail === 'refund') throw serviceError(503, 'Cashfree refunds are currently unavailable');
    throw serviceError(503, rail === 'payout' ? 'Cashfree payouts are currently unavailable' : 'Cashfree payment operations are currently unavailable');
  }
}

export async function cashfreeRequest(rail, path, { method = 'GET', body, key } = {}) {
  const prefix = rail === 'payout' ? 'CASHFREE_PAYOUT' : 'CASHFREE_PG';
  if (method !== 'GET') requireCashfree(rail);
  const id = process.env[prefix + '_CLIENT_ID'];
  const secret = process.env[prefix + '_CLIENT_SECRET'];
  if (!id || !secret) throw serviceError(503, 'Cashfree credentials are unavailable');

  const base = cashfreeMode() === 'sandbox'
    ? 'https://sandbox.cashfree.com'
    : 'https://api.cashfree.com';
  const headers = {
    'content-type': 'application/json',
    'x-api-version': rail === 'payout' ? '2024-01-01' : '2026-01-01',
    'x-client-id': id,
    'x-client-secret': secret,
  };
  if (key) headers['x-idempotency-key'] = key;

  let response;
  try {
    response = await fetch(base + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw serviceError(502, 'Cashfree is temporarily unavailable');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = serviceError(502, 'Cashfree could not confirm the operation');
    error.providerHttpStatus = response.status;
    error.providerCode = data?.code;
    throw error;
  }
  return data;
}

export function verifyCashfreeWebhook(rail, body, timestamp, signature) {
  const prefix = rail === 'payout' ? 'CASHFREE_PAYOUT' : 'CASHFREE_PG';
  const secret = process.env[prefix + '_WEBHOOK_SECRET'] || process.env[prefix + '_CLIENT_SECRET'];
  if (!secret || !Buffer.isBuffer(body) || !/^\d{10,16}$/.test(timestamp || '') || !signature) return false;
  const expected = createHmac('sha256', secret).update(timestamp).update(body).digest();
  const provided = Buffer.from(signature, 'base64');
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}
