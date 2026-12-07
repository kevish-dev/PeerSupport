import { prisma } from '../config/database.js';
import notifications, { emailNotificationEvents } from '../services/NotificationService.js';
import { metric } from './prometheusText.js';

const eventTypes = [...emailNotificationEvents, 'OTHER'];
const statuses = ['PENDING', 'PROCESSING', 'SENT', 'FAILED'];

export async function emailSnapshotMetricLines() {
  const rows = await prisma.$queryRaw`
    WITH clock AS (SELECT now() AT TIME ZONE 'UTC' AS utc_now),
    deliveries AS (
      SELECT
        CASE WHEN event = ANY(${emailNotificationEvents}::text[]) THEN event ELSE 'OTHER' END AS event_type,
        status, attempts, "createdAt", "nextAttemptAt", "sentAt", utc_now
      FROM "EmailDelivery" CROSS JOIN clock
      WHERE status IN ('PENDING', 'PROCESSING') OR "createdAt" >= utc_now - interval '24 hours'
    )
    SELECT event_type AS event, status::text AS status,
      count(*) FILTER (WHERE "createdAt" >= utc_now - interval '24 hours')::float AS recent,
      count(*) FILTER (WHERE status IN ('PENDING', 'PROCESSING'))::float AS queued,
      count(*) FILTER (WHERE status IN ('PENDING', 'PROCESSING') AND attempts > 0)::float AS retrying,
      count(*) FILTER (WHERE status IN ('PENDING', 'PROCESSING') AND "nextAttemptAt" <= utc_now)::float AS due,
      max(extract(epoch FROM utc_now - "createdAt")) FILTER (WHERE status IN ('PENDING', 'PROCESSING'))::float AS oldest,
      percentile_cont(0.50) WITHIN GROUP (ORDER BY extract(epoch FROM "sentAt" - "createdAt"))
        FILTER (WHERE status = 'SENT' AND "sentAt" >= "createdAt") AS p50,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY extract(epoch FROM "sentAt" - "createdAt"))
        FILTER (WHERE status = 'SENT' AND "sentAt" >= "createdAt") AS p95
    FROM deliveries GROUP BY event_type, status
  `;
  const state = new Map(rows.map((row) => [`${row.event}:${row.status}`, row]));
  const waiting = rows.filter(({ status }) => status === 'PENDING' || status === 'PROCESSING');

  return [
    ...metric('peersupport_email_messages_24h', 'Messages enqueued in the past 24 hours by type and current status.',
      eventTypes.flatMap((event) => statuses.map((status) => [
        `{event="${event}",status="${status}"}`, state.get(`${event}:${status}`)?.recent ?? 0,
      ]))),
    ...metric('peersupport_email_queue_messages', 'Unfinished emails by type and queue state, regardless of age.',
      eventTypes.flatMap((event) => ['PENDING', 'PROCESSING'].map((status) => [
        `{event="${event}",status="${status}"}`, state.get(`${event}:${status}`)?.queued ?? 0,
      ]))),
    ...metric('peersupport_email_queue_retrying_messages', 'Unfinished emails with a counted attempt, including in-progress sends.',
      [['', waiting.reduce((sum, row) => sum + row.retrying, 0)]]),
    ...metric('peersupport_email_queue_due_messages', 'Unfinished emails ready to attempt or with an expired worker lease.',
      [['', waiting.reduce((sum, row) => sum + row.due, 0)]]),
    ...metric('peersupport_email_queue_oldest_age_seconds', 'Age of the oldest unfinished email in seconds.',
      [['', Math.max(0, ...waiting.map(({ oldest }) => oldest ?? 0))]]),
    ...metric('peersupport_email_queue_to_smtp_24h_seconds', 'Queue-to-SMTP acceptance time for sent messages enqueued in the past 24 hours.',
      eventTypes.flatMap((event) => {
        const sent = state.get(`${event}:SENT`);
        return sent?.p50 == null ? [] : [
          [`{event="${event}",percentile="p50"}`, sent.p50],
          [`{event="${event}",percentile="p95"}`, sent.p95],
        ];
      })),
  ];
}

export function emailSmtpMetricLines() {
  const { configured, authBackoff, attempts } = notifications.smtpStatus();
  return [
    ...metric('peersupport_email_smtp_configured', 'Whether an SMTP transport has been configured.', [['', Number(configured)]]),
    ...metric('peersupport_email_smtp_auth_backoff', 'Whether the worker is paused after an SMTP authentication rejection.', [['', Number(authBackoff)]]),
    ...metric('peersupport_email_smtp_attempts_total', 'SMTP send attempts by result, excluding queue and database errors.',
      Object.entries(attempts).map(([outcome, count]) => [`{outcome="${outcome}"}`, count]), 'counter'),
  ];
}
