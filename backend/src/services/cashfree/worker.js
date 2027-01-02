import { createHash } from 'node:crypto';
import { razorpayInstance } from '../../config/razorpay.js';
import { prisma } from '../../config/database.js';
import { cashfreeEnabled, cashfreeMode, verifyCashfreeWebhook } from '../../config/cashfree.js';
import { getMaintenanceStatus } from '../MaintenanceService.js';
import { expireCheckouts, reconcileOrder } from './checkout.js';
import { eligibleEarnings, releaseCashfreeEarnings } from './earnings.js';
import { processCashfreePayout, reconcilePayout } from './payouts.js';
import { processQueuedRefund, reconcileRefund } from './refunds.js';

const MINUTE = 60000;
const orderEvents = new Set(['PAYMENT_SUCCESS_WEBHOOK', 'PAYMENT_FAILED_WEBHOOK', 'PAYMENT_USER_DROPPED_WEBHOOK']);
const safeId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,90}$/.test(value);
const payoutEvents = new Set(['TRANSFER_ACKNOWLEDGED', 'TRANSFER_SUCCESS', 'TRANSFER_FAILED', 'TRANSFER_REVERSED', 'TRANSFER_REJECTED']);
let running = false;

export const receiveCashfreeWebhook = (rail) => async (req, res, next) => {
  if (!verifyCashfreeWebhook(rail, req.body, req.get('x-webhook-timestamp'), req.get('x-webhook-signature'))) {
    return res.status(401).json({ success: false, message: 'Invalid Cashfree signature' });
  }
  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid Cashfree payload' });
  }

  const data = event?.data;
  const type = event?.type;
  let reference;
  let orderReference;
  if (rail === 'payout' && payoutEvents.has(type)) {
    reference = data?.transfer_id;
  } else if (rail === 'pg' && orderEvents.has(type)) {
    reference = data?.order?.order_id;
  } else if (rail === 'pg' && ['REFUND_STATUS_WEBHOOK', 'AUTO_REFUND_STATUS_WEBHOOK'].includes(type)) {
    reference = data?.refund?.refund_id || data?.refund?.cf_refund_id;
    orderReference = data?.refund?.order_id || data?.order?.order_id;
  } else if (rail === 'pg' && typeof type === 'string' && /^DISPUTE_[A-Z_]+_WEBHOOK$/.test(type)) {
    reference = String(data?.dispute?.cf_payment_id || data?.payment?.cf_payment_id || data?.cf_payment_id || '');
    orderReference = data?.order?.order_id || data?.dispute?.order_id;
  } else {
    return res.sendStatus(200);
  }

  if (typeof reference === 'number') reference = String(reference);
  if (!safeId(reference) || (orderReference && !safeId(orderReference))) return res.sendStatus(200);

  try {
    const mode = cashfreeMode();
    const id = createHash('sha256').update(mode + ':' + rail + ':').update(req.body).digest('hex');
    await prisma.cashfreeEvent.createMany({
      data: [{ id, mode, kind: type, reference, orderReference }],
      skipDuplicates: true,
    });
    return res.sendStatus(200);
  } catch (error) {
    return next(error);
  }
};

export async function runCashfreeWorker() {
  if (running) return;
  running = true;
  try {
    const now = new Date();
    const mode = cashfreeMode();
    const { active: maintenance } = await getMaintenanceStatus();
    const canRefund = !maintenance && cashfreeEnabled('refund');
    const canPayout = !maintenance && cashfreeEnabled('payout');
    const olderThan = (minutes) => new Date(+now - minutes * MINUTE);
    await expireCheckouts();

    const events = await prisma.cashfreeEvent.findMany({
      where: { mode, processedAt: null, nextCheckAt: { lte: now } },
      orderBy: { nextCheckAt: 'asc' }, take: 30,
    });
    await Promise.all(events.map(async (event) => {
      try {
        const processed = await reconcileEvent(event);
        await prisma.cashfreeEvent.update({
          where: { id: event.id },
          data: processed ? { processedAt: new Date() } : retryEvent(event),
        });
      } catch (error) {
        logFailure('webhook', event.id, error);
        await prisma.cashfreeEvent.update({ where: { id: event.id }, data: retryEvent(event) });
      }
    }));

    const [orders, refunds, payouts, legacyRefunds] = await Promise.all([
      !process.env.CASHFREE_PG_CLIENT_ID ? [] : prisma.payment.findMany({
        where: {
          provider: 'CASHFREE', providerMode: mode, providerPaymentId: null, providerOrderId: { not: null },
          AND: [
            { OR: [{ paymentStatus: 'PENDING' }, { paymentStatus: 'FAILED', checkoutExpiresAt: { gt: olderThan(24 * 60) } }] },
            { OR: [{ providerCheckedAt: null }, { providerCheckedAt: { lt: olderThan(1) } }] },
          ],
        },
        orderBy: [{ providerCheckedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }], take: 20,
      }),
      !process.env.CASHFREE_PG_CLIENT_ID ? [] : prisma.paymentRefund.findMany({
        where: { payment: { providerMode: mode }, status: { in: ['REQUESTED', 'PENDING'] }, nextCheckAt: { lte: now } },
        include: { payment: true }, orderBy: { nextCheckAt: 'asc' }, take: 15,
      }),
      !process.env.CASHFREE_PAYOUT_CLIENT_ID ? [] : prisma.payout.findMany({
        where: {
          cashfreeMode: mode, cashfreeTransferId: { not: null },
          AND: [
            { OR: [
              { status: { in: ['APPROVED', 'PROCESSING'] } },
              { status: 'COMPLETED', processedAt: { gt: olderThan(30 * 24 * 60) },
                providerCheckedAt: { lt: olderThan(360) } },
            ] },
            { OR: [{ providerCheckedAt: null }, { providerCheckedAt: { lt: olderThan(1) } }] },
          ],
        },
        orderBy: [{ providerCheckedAt: { sort: 'asc', nulls: 'first' } }, { requestedAt: 'asc' }], take: 15,
      }),
      !razorpayInstance ? [] : prisma.paymentRefund.findMany({
        where: { payment: { provider: 'RAZORPAY' }, status: { in: ['REQUESTED', 'PENDING'] }, nextCheckAt: { lte: now } },
        include: { payment: true }, orderBy: { nextCheckAt: 'asc' }, take: 15,
      }),
    ]);

    await Promise.all([
      ...orders.map((payment) => probe('order', payment.id, async () => {
        const claim = await prisma.payment.updateMany({
          where: { id: payment.id, providerCheckedAt: payment.providerCheckedAt },
          data: { providerCheckedAt: now },
        });
        if (claim.count) await reconcileOrder(payment, undefined, { allowTermination: !maintenance && cashfreeEnabled('pg') });
      })),
      ...legacyRefunds.map((refund) => probe('refund', refund.id, () => processQueuedRefund(refund, !maintenance, now))),
      ...refunds.map((refund) => probe('refund', refund.id, () => processQueuedRefund(refund, canRefund, now))),
      ...payouts.map((payout) => probe('payout', payout.id, () => processCashfreePayout(payout, canPayout, now))),
    ]);

    // Pick up previously scheduled earnings and payments cleared after review.
    const due = await prisma.payment.findMany({
      where: {
        ...eligibleEarnings(undefined, now), earningPendingMinor: { gt: 0 },
      },
      select: { id: true }, orderBy: { paidAt: 'asc' }, take: 30,
    });
    for (const payment of due) await probe('release', payment.id, () => releaseCashfreeEarnings(payment.id));
  } finally {
    running = false;
  }
}

async function reconcileEvent(event) {
  if (orderEvents.has(event.kind)) {
    const payment = await prisma.payment.findFirst({ where: { providerOrderId: event.reference, providerMode: event.mode } });
    if (!payment || payment.providerPaymentId) return true;
    await reconcileOrder(payment);
    // A failed or dropped attempt can be retried while the order is ACTIVE.
    // Only the provider order read above can close it or verify a capture.
    if (event.kind !== 'PAYMENT_SUCCESS_WEBHOOK') return true;
    return Boolean((await prisma.payment.findUnique({ where: { id: payment.id } }))?.providerPaymentId);
  }
  if (payoutEvents.has(event.kind)) {
    const payout = await prisma.payout.findFirst({ where: { cashfreeTransferId: event.reference, cashfreeMode: event.mode } });
    if (!payout) return true;
    await reconcilePayout(payout, false);
    if (event.kind !== 'TRANSFER_REVERSED') return true;
    return (await prisma.payout.findUnique({ where: { id: payout.id } }))?.status === 'REVERSED';
  }
  if (event.kind.startsWith('DISPUTE_')) {
    const where = event.orderReference
      ? { providerOrderId: event.orderReference }
      : { providerPaymentId: event.reference };
    await prisma.payment.updateMany({
      where: { ...where, provider: 'CASHFREE', providerMode: event.mode },
      data: { disputed: true, needsRefundReview: true },
    });
    return true;
  }
  const refund = /^[a-f0-9]{32}$/i.test(event.reference)
    ? await prisma.paymentRefund.findFirst({
      where: { id: event.reference.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5'),
        payment: { providerMode: event.mode, ...(event.orderReference && { providerOrderId: event.orderReference }) } },
      include: { payment: true },
    }) : null;
  if (refund) await reconcileRefund(refund, false);
  else if (event.orderReference) {
    await prisma.payment.updateMany({
      where: { providerOrderId: event.orderReference, providerMode: event.mode },
      data: { needsRefundReview: true },
    });
  }
  return true;
}

function retryEvent(event) {
  const delayMinutes = Math.min(60, 2 ** Math.min(6, event.attempts));
  return { attempts: { increment: 1 }, nextCheckAt: new Date(Date.now() + delayMinutes * MINUTE) };
}

async function probe(kind, id, work) {
  try {
    await work();
  } catch (error) {
    if (error.providerHttpStatus !== 404) logFailure(kind, id, error);
  }
}

function logFailure(kind, id, error) {
  console.warn('[Cashfree]', kind, id, error.providerCode || error.code || error.statusCode || 'reconciliation error');
}
