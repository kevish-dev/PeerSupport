import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../config/database.js';

const hosts = new Set(['https://us.i.posthog.com', 'https://eu.i.posthog.com']);
const steps = z.enum(['basic_info', 'education', 'professional_background', 'expertise']);
const startSignal = z.object({ event: z.literal('started') }).strict();
const stepSignal = z.object({
  event: z.literal('step_completed'),
  step: z.enum(['basic_info', 'education', 'professional_background']),
}).strict();
const validationSignal = z.object({ event: z.literal('validation_failed'), step: steps }).strict();
const submissionSignal = z.object({ event: z.literal('submission_failed'), step: z.literal('expertise') }).strict();
const signalSchema = z.union([startSignal, stepSignal, validationSignal, submissionSignal]);
const eventSchemas = {
  mentor_signup_completed: z.object({ method: z.enum(['email', 'google', 'invitation', 'role_selection']) }),
  mentor_onboarding_started: z.object({}),
  mentor_onboarding_step_completed: z.object({ step: steps }),
  mentor_onboarding_validation_failed: z.object({ step: steps }),
  mentor_onboarding_submission_failed: z.object({ step: steps }),
  mentor_application_submitted: z.object({}),
  mentor_application_resubmitted: z.object({}),
  mentor_application_approved: z.object({ method: z.enum(['manual', 'automatic']) }),
  mentor_application_rejected: z.object({}),
  mentor_verification_call_updated: z.object({ status: z.enum(['scheduled', 'rescheduled', 'cancelled', 'completed', 'no_show']) }),
  mentor_booking_setup_ready: z.object({}),
};

function config() {
  const token = process.env.POSTHOG_PROJECT_TOKEN?.trim();
  const secret = process.env.POSTHOG_ONBOARDING_ID_SECRET;
  const host = process.env.POSTHOG_HOST?.trim().replace(/\/$/, '') || 'https://us.i.posthog.com';
  return token && secret?.length >= 32 && hosts.has(host) ? { token, secret, host } : null;
}

export function isPostHogOnboardingEnabled() {
  return Boolean(config());
}

export async function recordMentorOnboarding(userId, event, properties = {}, occurrence = '') {
  const settings = config();
  if (!settings) return;

  try {
    const hash = (parts) => createHmac('sha256', settings.secret).update(JSON.stringify(parts)).digest('hex');
    await prisma.mentorOnboardingEvent.createMany({
      data: [{
        eventKey: hash(['event', userId, event, occurrence]),
        distinctId: hash(['mentor', userId]),
        event,
        properties: eventSchemas[event].parse(properties),
      }],
      skipDuplicates: true,
    });
  } catch {
    console.error('[Mentor onboarding] Could not queue analytics event', event);
  }
}

export async function recordWizardSignal(req, res) {
  const signal = signalSchema.safeParse(req.body);
  if (!signal.success) return res.status(400).json({ message: 'Invalid mentor onboarding event' });

  const { event, step } = signal.data;
  const bucket = Math.floor(Date.now() / (5 * 60 * 1000));
  const occurrence = event.endsWith('_failed') ? `${step}:${bucket}` : step;
  await recordMentorOnboarding(req.user.id, `mentor_onboarding_${event}`, step ? { step } : {}, occurrence);
  return res.sendStatus(204);
}

export async function recordVerificationCall(call, status = call.status.toLowerCase()) {
  if (!isPostHogOnboardingEnabled()) return;
  try {
    const mentor = await prisma.mentorProfile.findUnique({
      where: { id: call.mentorProfileId },
      select: { userId: true },
    });
    if (mentor) await recordMentorOnboarding(mentor.userId, 'mentor_verification_call_updated', { status }, `${call.id}:${status}`);
  } catch {
    console.error('[Mentor onboarding] Could not queue verification call event');
  }
}

let delivering = false;

export async function deliverMentorOnboardingEvents() {
  const settings = config();
  if (!settings || delivering) return;
  delivering = true;
  try {
    const events = await prisma.$queryRaw`
      WITH candidates AS (
        SELECT id FROM "MentorOnboardingEvent"
        WHERE "deliveredAt" IS NULL AND "nextAttemptAt" <= (now() AT TIME ZONE 'UTC')
        ORDER BY "nextAttemptAt", "createdAt"
        LIMIT 50
        FOR UPDATE SKIP LOCKED
      )
      UPDATE "MentorOnboardingEvent" AS event
      SET "nextAttemptAt" = (now() AT TIME ZONE 'UTC')
          + make_interval(secs => LEAST(3600, 30 * (2 ^ LEAST(event.attempts + 2, 7))::integer)),
          attempts = event.attempts + 1
      FROM candidates WHERE event.id = candidates.id
      RETURNING event.*
    `;
    if (events.length === 0) return;

    const response = await fetch(`${settings.host}/batch/`, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        api_key: settings.token,
        batch: events.map(({ id, event, distinctId, properties, createdAt }) => ({
          uuid: id,
          event,
          timestamp: createdAt.toISOString(),
          distinct_id: distinctId,
          properties: {
            ...properties,
            $process_person_profile: false,
            $geoip_disable: true,
          },
        })),
      }),
    });
    if (response.body) await response.body.cancel();
    if (!response.ok) {
      console.error('[Mentor onboarding] PostHog did not accept the batch', response.status);
      return;
    }

    await prisma.mentorOnboardingEvent.updateMany({
      where: { id: { in: events.map(({ id }) => id) } },
      data: { deliveredAt: new Date() },
    });
  } catch {
    console.error('[Mentor onboarding] PostHog delivery failed, will retry');
  } finally {
    delivering = false;
  }
}
