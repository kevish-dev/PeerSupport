import { createServer } from 'node:http';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { isPostHogOnboardingEnabled, recordMentorOnboarding } from './posthogOnboarding.js';

const stages = [
  'invited', 'invitation_expired', 'profile_not_submitted', 'pending_review', 'rejected', 'suspended',
  'approved_needs_service', 'approved_needs_availability', 'booking_setup_ready',
];
const callStatuses = ['scheduled', 'completed', 'cancelled', 'no_show', 'rescheduled'];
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
  if (metricsEnabled()) {
    res.once('finish', () => {
      const statusClass = `${Math.floor(res.statusCode / 100)}xx`;
      if (statusClass in httpResponses) httpResponses[statusClass]++;
    });
  }
  next();
}

function metric(name, help, samples, type = 'gauge') {
  return [
    `# HELP ${name} ${help}`,
    `# TYPE ${name} ${type}`,
    ...samples.map(([labels, value]) => `${name}${labels} ${value}`),
  ];
}

export async function renderMentorOnboardingMetrics() {
  const [snapshot] = await prisma.$queryRaw`
    WITH mentors AS (${mentorStages()}),
    stage_counts AS (SELECT stage, count(*) FROM mentors GROUP BY stage),
    call_counts AS (
      SELECT lower(c.status::text) AS status, count(*)
      FROM "MentorVerificationCall" c JOIN mentors m ON m."profileId" = c."mentorProfileId"
      GROUP BY c.status
    )
    SELECT
      (SELECT jsonb_object_agg(stage, count) FROM stage_counts) AS stages,
      (SELECT jsonb_object_agg(status, count) FROM call_counts) AS calls,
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
    ...metric('peersupport_posthog_onboarding_enabled', 'Whether PostHog Cloud capture is configured.', [['', Number(isPostHogOnboardingEnabled())]]),
    ...metric('peersupport_posthog_onboarding_queue_depth', 'Mentor onboarding events awaiting PostHog delivery.', [['', snapshot.queueDepth]]),
    ...metric('peersupport_posthog_onboarding_oldest_event_seconds', 'Age of the oldest undelivered event in seconds.', [['', snapshot.queueAge]]),
    ...metric('peersupport_api_http_responses_total', 'API responses by HTTP status class.',
      Object.entries(httpResponses).map(([statusClass, count]) => [`{status_class="${statusClass}"}`, count]), 'counter'),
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
