import { createServer } from 'node:http';
import { Prisma } from '@prisma/client';
import { databasePool, prisma } from '../config/database.js';
import { isPostHogOnboardingEnabled, recordMentorOnboarding } from './posthogOnboarding.js';
import { observeUserExperience, userExperienceMetricLines } from './userExperienceMetrics.js';
import { menteeSnapshotMetricLines } from './menteeSnapshotMetrics.js';
import { metric } from './prometheusText.js';
import { requireCashfree } from '../config/cashfree.js';
import { getMaintenanceStatus } from '../services/MaintenanceService.js';
import { observeSystemApiRequest, startSystemRuntimeMetrics, systemRuntimeMetricLines } from './systemRuntimeMetrics.js';
import { emailSnapshotMetricLines, emailSmtpMetricLines } from './emailDeliveryMetrics.js';

const stages = [
  'invited', 'invitation_expired', 'profile_not_submitted', 'pending_review', 'rejected', 'suspended',
  'approved_needs_service', 'approved_needs_availability', 'booking_setup_ready',
];
const callStatuses = ['scheduled', 'completed', 'cancelled', 'no_show', 'rescheduled'];
const sessionStatuses = ['completed', 'cancelled_by_mentor', 'cancelled_by_mentee', 'no_show_mentor', 'no_show_mentee'];
const payoutStatuses = ['requested', 'approved', 'processing'];
const httpResponses = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
const metricsEnabled = () => process.env.GRAFANA_METRICS_ENABLED === 'true';

function mentorStages(userId) {
  return Prisma.sql`
    SELECT u.id AS "userId", p.id AS "profileId",
      COALESCE(p."onboardingSubmittedAt", p."createdAt") AS submitted,
      CASE
        WHEN p.id IS NULL AND invitation."expiresAt" <= (now() AT TIME ZONE 'UTC') THEN 'invitation_expired'
        WHEN p.id IS NULL AND invitation."userId" IS NOT NULL THEN 'invited'
        WHEN p.id IS NULL THEN 'profile_not_submitted'
        WHEN p."approvalStatus" = 'REJECTED' THEN 'rejected'
        WHEN p."approvalStatus" = 'SUSPENDED' THEN 'suspended'
        WHEN p."approvalStatus" <> 'APPROVED' OR NOT p."isVerified" THEN 'pending_review'
        WHEN NOT EXISTS (
          SELECT 1 FROM "MentorService" s WHERE s."mentorProfileId" = p.id AND s."isActive"
        ) THEN 'approved_needs_service'
        WHEN EXISTS (
          SELECT 1 FROM "AvailabilityWindow" w
          JOIN "AvailabilityWindowService" ws ON ws."windowId" = w.id
          JOIN "MentorService" s ON s.id = ws."mentorServiceId" AND s."mentorProfileId" = p.id
          WHERE w."mentorProfileId" = p.id AND s."isActive"
            AND w."specificDate" >= (now() AT TIME ZONE 'Asia/Kolkata')::date
            AND w."endTime" >= w."startTime" + make_interval(mins => s."durationMinutes")
            -- Align the last possible slot to the same duration and buffer as booking.
            AND w."specificDate" + w."startTime"::time + make_interval(mins =>
              floor((extract(epoch FROM (w."endTime" - w."startTime")) / 60 - s."durationMinutes")
                / NULLIF(s."durationMinutes" + s."bufferMinutes", 0))::integer
                * (s."durationMinutes" + s."bufferMinutes")
            ) >= (now() AT TIME ZONE 'Asia/Kolkata') + interval '15 minutes'
        ) THEN 'booking_setup_ready'
        ELSE 'approved_needs_availability'
      END AS stage
    FROM "User" u
    LEFT JOIN "MentorProfile" p ON p."userId" = u.id
    LEFT JOIN "UserInvitation" invitation ON invitation."userId" = u.id
    WHERE u.role = 'MENTOR' AND u."isActive" AND u."deletedAt" IS NULL
    ${userId ? Prisma.sql`AND u.id = ${userId}` : Prisma.empty}
  `;
}

async function recordBookingSetup(userId) {
  if (!isPostHogOnboardingEnabled()) return;
  try {
    const [mentor] = await prisma.$queryRaw`${mentorStages(userId)}`;
    if (mentor?.stage === 'booking_setup_ready') {
      await recordMentorOnboarding(userId, 'mentor_booking_setup_ready');
    }
  } catch {
    console.error('[Mentor onboarding] Could not check booking setup');
  }
}

export function trackBookingSetupAfterSuccess(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && isPostHogOnboardingEnabled()) {
    res.once('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) void recordBookingSetup(req.user.id);
    });
  }
  next();
}

export function countApiResponses(req, res, next) {
  const enabled = metricsEnabled();
  observeSystemApiRequest(req, res, enabled);
  if (enabled) {
    observeUserExperience(req, res);
    res.once('finish', () => {
      const statusClass = `${Math.floor(res.statusCode / 100)}xx`;
      if (statusClass in httpResponses) httpResponses[statusClass]++;
    });
  }
  next();
}

async function mentorSnapshotMetricLines() {
  const [snapshot] = await prisma.$queryRaw`
    WITH mentors AS (${mentorStages()}),
    time_bounds AS (SELECT now() AT TIME ZONE 'UTC' AS now_utc),
    stage_counts AS (SELECT stage, count(*) FROM mentors GROUP BY stage),
    call_counts AS (
      SELECT lower(c.status::text) AS status, count(*)
      FROM "MentorVerificationCall" c JOIN mentors m ON m."profileId" = c."mentorProfileId"
      GROUP BY c.status
    ),
    session_counts AS (
      SELECT lower(b.status::text) AS status, count(*)
      FROM "Booking" b CROSS JOIN time_bounds t
      WHERE b."endTime" >= t.now_utc - interval '24 hours' AND b."endTime" < t.now_utc
        AND b.status IN ('COMPLETED', 'CANCELLED_BY_MENTOR', 'CANCELLED_BY_MENTEE', 'NO_SHOW_MENTOR', 'NO_SHOW_MENTEE')
      GROUP BY b.status
    ),
    payout_counts AS (
      SELECT lower(p.status::text) AS status, count(*)
      FROM "Payout" p WHERE p.status IN ('REQUESTED', 'APPROVED', 'PROCESSING')
      GROUP BY p.status
    )
    SELECT
      (SELECT jsonb_object_agg(stage, count) FROM stage_counts) AS stages,
      (SELECT jsonb_object_agg(status, count) FROM call_counts) AS calls,
      (SELECT jsonb_object_agg(status, count) FROM session_counts) AS sessions,
      (SELECT jsonb_object_agg(status, count) FROM payout_counts) AS payouts,
      (SELECT count(*) FROM "Booking" b CROSS JOIN time_bounds t
        WHERE b.status IN ('CONFIRMED', 'RESCHEDULE_ACCEPTED')
          AND b."startTime" >= t.now_utc AND b."startTime" < t.now_utc + interval '7 days') AS "upcomingSessions",
      (SELECT count(*) FROM "Booking" WHERE status = 'RESCHEDULE_REQUESTED') AS "pendingReschedules",
      (SELECT greatest(0, extract(epoch FROM (now() AT TIME ZONE 'UTC') - min("requestedAt")))
        FROM "Payout" WHERE status IN ('REQUESTED', 'APPROVED', 'PROCESSING')) AS "oldestPayout",
      (SELECT count(*) FROM mentors WHERE stage = 'pending_review'
        AND submitted < (now() AT TIME ZONE 'UTC') - interval '24 hours') AS "pendingOverdue",
      (SELECT greatest(0, extract(epoch FROM (now() AT TIME ZONE 'UTC') - min(submitted)))
        FROM mentors WHERE stage = 'pending_review') AS "oldestPending",
      (SELECT count(*) FROM "MentorVerificationCall" c JOIN mentors m ON m."profileId" = c."mentorProfileId"
        WHERE c.status = 'SCHEDULED' AND c."endsAt" < (now() AT TIME ZONE 'UTC')) AS "callsOverdue",
      (SELECT count(*) FROM "MentorOnboardingEvent" WHERE "deliveredAt" IS NULL) AS "queueDepth",
      (SELECT greatest(0, extract(epoch FROM (now() AT TIME ZONE 'UTC') - min("createdAt")))
        FROM "MentorOnboardingEvent" WHERE "deliveredAt" IS NULL) AS "queueAge"
  `;

  return [
    ...metric('peersupport_mentor_onboarding_stage', 'Active mentors in each current onboarding stage.',
      stages.map((stage) => [`{stage="${stage}"}`, snapshot.stages?.[stage] ?? 0])),
    ...metric('peersupport_mentor_reviews_overdue', 'Mentor applications pending for over 24 hours.', [['', snapshot.pendingOverdue]]),
    ...metric('peersupport_mentor_oldest_pending_review_seconds', 'Age of the oldest pending application in seconds.', [['', snapshot.oldestPending]]),
    ...metric('peersupport_mentor_verification_calls', 'Verification calls by current status for active mentors.',
      callStatuses.map((status) => [`{status="${status}"}`, snapshot.calls?.[status] ?? 0])),
    ...metric('peersupport_mentor_verification_calls_overdue', 'Scheduled verification calls past their end time.', [['', snapshot.callsOverdue]]),
    ...metric('peersupport_posthog_onboarding_queue_depth', 'Mentor and mentee onboarding events awaiting PostHog delivery.', [['', snapshot.queueDepth]]),
    ...metric('peersupport_posthog_onboarding_oldest_event_seconds', 'Age of the oldest undelivered event in seconds.', [['', snapshot.queueAge]]),
    ...metric('peersupport_mentor_upcoming_sessions', 'Confirmed mentor sessions starting in the next seven days.', [['', snapshot.upcomingSessions]]),
    ...metric('peersupport_mentor_sessions_ended_last_24h', 'Sessions ending in the past 24 hours by current terminal session status.',
      sessionStatuses.map((status) => [`{status="${status}"}`, snapshot.sessions?.[status] ?? 0])),
    ...metric('peersupport_mentor_pending_reschedules', 'Bookings with a reschedule request awaiting a decision.', [['', snapshot.pendingReschedules]]),
    ...metric('peersupport_mentor_outstanding_payouts', 'Mentor withdrawals in progress by status.',
      payoutStatuses.map((status) => [`{status="${status}"}`, snapshot.payouts?.[status] ?? 0])),
    ...metric('peersupport_mentor_oldest_outstanding_payout_seconds', 'Age of the oldest outstanding mentor withdrawal in seconds.', [['', snapshot.oldestPayout]]),
  ];
}

function snapshotReader(loadMetrics) {
  let pending;
  return () => {
    pending ??= loadMetrics().catch(() => null).finally(() => { pending = null; });
    let timeout;
    return Promise.race([
      pending,
      new Promise((resolve) => { timeout = setTimeout(resolve, 2_000, null); }),
    ]).finally(() => clearTimeout(timeout));
  };
}

const readMentorSnapshot = snapshotReader(mentorSnapshotMetricLines);
const readMenteeSnapshot = snapshotReader(menteeSnapshotMetricLines);
const readEmailSnapshot = snapshotReader(emailSnapshotMetricLines);
const readSystemSnapshot = snapshotReader(async () => {
  const { active } = await getMaintenanceStatus();
  return metric('peersupport_system_maintenance_active', 'Whether the API is in read-only maintenance mode.', [['', Number(active)]]);
});

function cashfreeCheckoutConfigured() {
  try {
    requireCashfree('pg');
    return 1;
  } catch {
    return 0;
  }
}

export async function renderMentorOnboardingMetrics() {
  const [mentorSnapshot, menteeSnapshot, systemSnapshot, emailSnapshot] = await Promise.all([
    readMentorSnapshot(), readMenteeSnapshot(), readSystemSnapshot(), readEmailSnapshot(),
  ]);

  // Keep serving process counters while the database is unavailable or slow.
  return [
    ...metric('peersupport_mentor_snapshot_available', 'Whether the mentor database snapshot was available during this scrape.', [['', Number(Boolean(mentorSnapshot))]]),
    ...(mentorSnapshot ?? []),
    ...metric('peersupport_mentee_snapshot_available', 'Whether the mentee database snapshot was available during this scrape.', [['', Number(Boolean(menteeSnapshot))]]),
    ...(menteeSnapshot ?? []),
    ...metric('peersupport_mentee_cashfree_checkout_configured', 'Whether Cashfree checkout is enabled and its API credentials are present.', [['', cashfreeCheckoutConfigured()]]),
    ...metric('peersupport_posthog_onboarding_enabled', 'Whether PostHog Cloud capture is configured.', [['', Number(isPostHogOnboardingEnabled())]]),
    ...metric('peersupport_api_http_responses_total', 'API responses by HTTP status class.',
      Object.entries(httpResponses).map(([statusClass, count]) => [`{status_class="${statusClass}"}`, count]), 'counter'),
    ...userExperienceMetricLines(),
    ...systemRuntimeMetricLines(databasePool),
    ...(systemSnapshot ?? []),
    ...metric('peersupport_email_snapshot_available', 'Whether the email queue snapshot was available during this scrape.', [['', Number(Boolean(emailSnapshot))]]),
    ...(emailSnapshot ?? []),
    ...emailSmtpMetricLines(),
    '',
  ].join('\n');
}

export function startMentorOnboardingMetrics() {
  if (!metricsEnabled()) return;
  const port = Number(process.env.GRAFANA_METRICS_PORT || 9464);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('[Mentor onboarding] Invalid Grafana metrics port');
    return;
  }
  startSystemRuntimeMetrics();

  let scrape;
  const server = createServer(async (req, res) => {
    if (req.method !== 'GET' || req.url !== '/metrics') {
      res.writeHead(404).end();
      return;
    }

    try {
      scrape ??= renderMentorOnboardingMetrics().finally(() => { scrape = null; });
      const body = await scrape;
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' }).end(body);
    } catch {
      res.writeHead(503).end('Metrics unavailable\n');
    }
  });
  server.on('error', (error) => console.error('[Mentor onboarding] Metrics listener error', error.code));
  server.listen(port, '127.0.0.1');
  return server;
}
