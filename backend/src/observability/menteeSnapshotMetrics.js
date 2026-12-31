import { prisma } from '../config/database.js';
import { metric } from './prometheusText.js';

const paymentProviders = ['cashfree', 'razorpay'];
const paymentStatuses = ['pending', 'success', 'failed', 'refunded', 'partially_refunded'];
const ticketStatuses = ['open', 'in_progress'];
const refundStatuses = ['requested', 'pending'];

export async function menteeSnapshotMetricLines() {
  const [snapshot] = await prisma.$queryRaw`
    WITH time_bounds AS (SELECT now() AT TIME ZONE 'UTC' AS now_utc),
    recent_payments AS (
      SELECT lower(p.provider::text) AS provider, lower(p."paymentStatus"::text) AS status, count(*)
      FROM "Payment" p CROSS JOIN time_bounds t
      WHERE p."createdAt" >= t.now_utc - interval '24 hours' AND p."createdAt" <= t.now_utc
      GROUP BY p.provider, p."paymentStatus"
    ),
    recent_provider_totals AS (
      SELECT provider, jsonb_object_agg(status, count) AS statuses FROM recent_payments GROUP BY provider
    ),
    open_tickets AS (
      SELECT lower(st.status::text) AS status, count(*), min(st."createdAt") AS oldest
      FROM "SupportTicket" st JOIN "User" u ON u.id = st."userId"
      WHERE u.role = 'MENTEE' AND u."deletedAt" IS NULL AND st.status IN ('OPEN', 'IN_PROGRESS')
      GROUP BY st.status
    ),
    open_refunds AS (
      SELECT lower(r.status::text) AS status, count(*), min(r."createdAt") AS oldest
      FROM "PaymentRefund" r WHERE r.status IN ('REQUESTED', 'PENDING')
      GROUP BY r.status
    )
    SELECT
      (SELECT jsonb_object_agg(provider, statuses) FROM recent_provider_totals) AS payments,
      (SELECT jsonb_object_agg(status, count) FROM open_tickets) AS tickets,
      (SELECT jsonb_object_agg(status, count) FROM open_refunds) AS refunds,
      (SELECT count(*) FROM "Payment" p LEFT JOIN "Booking" b ON b.id = p."bookingId" CROSS JOIN time_bounds t
        WHERE p.provider = 'CASHFREE' AND p."paymentStatus" = 'PENDING' AND (p."bookingId" IS NULL OR b.status = 'PAYMENT_PENDING')
          AND p."checkoutExpiresAt" <= t.now_utc) AS "expiredCheckouts",
      (SELECT count(*) FROM "Payment" WHERE "needsRefundReview" OR disputed) AS "paymentsForReview",
      (SELECT count(*) FROM "PaymentRefund" r CROSS JOIN time_bounds t
        WHERE r.status = 'FAILED' AND r."updatedAt" >= t.now_utc - interval '24 hours'
          AND r."updatedAt" <= t.now_utc) AS "recentFailedRefunds",
      (SELECT greatest(0, extract(epoch FROM (now() AT TIME ZONE 'UTC') - min(oldest))) FROM open_refunds) AS "oldestRefund",
      (SELECT greatest(0, extract(epoch FROM (now() AT TIME ZONE 'UTC') - min(oldest))) FROM open_tickets) AS "oldestTicket",
      (SELECT count(*) FROM "Booking" b CROSS JOIN time_bounds t
        WHERE b.status IN ('CONFIRMED', 'RESCHEDULE_ACCEPTED')
          AND b."startTime" >= t.now_utc AND b."startTime" < t.now_utc + interval '24 hours') AS "sessionsNext24h"
  `;

  return [
    ...metric('peersupport_mentee_payments_started_last_24h', 'Payments created in the past 24 hours by provider and current status.',
      paymentProviders.flatMap((provider) => paymentStatuses.map((status) =>
        [`{provider="${provider}",status="${status}"}`, snapshot.payments?.[provider]?.[status] ?? 0]))),
    ...metric('peersupport_mentee_expired_pending_checkouts', 'Cashfree checkouts past expiry that still hold a payment-pending booking.',
      [['', snapshot.expiredCheckouts]]),
    ...metric('peersupport_mentee_payments_for_review', 'Payments currently disputed or flagged for manual refund review.',
      [['', snapshot.paymentsForReview]]),
    ...metric('peersupport_mentee_open_refunds', 'Refund requests still requested or pending.',
      refundStatuses.map((status) => [`{status="${status}"}`, snapshot.refunds?.[status] ?? 0])),
    ...metric('peersupport_mentee_recent_failed_refunds', 'Currently failed refund records updated in the past 24 hours.',
      [['', snapshot.recentFailedRefunds]]),
    ...metric('peersupport_mentee_oldest_open_refund_seconds', 'Age of the oldest outstanding refund request in seconds.',
      [['', snapshot.oldestRefund]]),
    ...metric('peersupport_mentee_open_support_tickets', 'Unresolved support tickets for mentee accounts by status.',
      ticketStatuses.map((status) => [`{status="${status}"}`, snapshot.tickets?.[status] ?? 0])),
    ...metric('peersupport_mentee_oldest_open_ticket_seconds', 'Age of the oldest unresolved mentee support ticket in seconds.',
      [['', snapshot.oldestTicket]]),
    ...metric('peersupport_mentee_sessions_next_24h', 'Confirmed mentee sessions starting in the next 24 hours.',
      [['', snapshot.sessionsNext24h]]),
  ];
}
