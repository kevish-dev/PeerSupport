import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { postHogConfig, sendPostHogBatch } from './posthogCapture.js';

const steps = z.enum(['basic_info', 'education', 'professional_background', 'expertise']);
const menteeFields = z.enum(['basic_info', 'education', 'exam_scores']);
const signup = z.object({ method: z.enum(['email', 'google', 'invitation', 'role_selection']) });
const startSignal = z.object({ event: z.literal('started') }).strict();
const stepSignal = z.object({
  event: z.literal('step_completed'),
  step: z.enum(['basic_info', 'education', 'professional_background']),
}).strict();
const validationSignal = z.object({ event: z.literal('validation_failed'), step: steps }).strict();
const submissionSignal = z.object({ event: z.literal('submission_failed'), step: z.literal('expertise') }).strict();
const signalSchema = z.union([startSignal, stepSignal, validationSignal, submissionSignal]);
const menteeSignalSchema = z.union([
  startSignal,
  z.strictObject({ event: z.literal('validation_failed'), step: menteeFields }),
  z.strictObject({ event: z.literal('submission_failed') }),
]);
const eventSchemas = {
  mentor_signup_completed: signup,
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
  mentee_signup_completed: signup,
  mentee_onboarding_started: z.object({}),
  mentee_onboarding_validation_failed: z.object({ step: menteeFields }),
  mentee_onboarding_submission_failed: z.object({}),
  mentee_profile_completed: z.object({}),
};

function config() {
  const capture = postHogConfig();
  const secret = process.env.POSTHOG_ONBOARDING_ID_SECRET;
  return capture && secret?.length >= 32 ? { ...capture, secret } : null;
}

export function isPostHogOnboardingEnabled() {
  return Boolean(config());
}

async function recordOnboarding(role, userId, event, properties = {}, occurrence = '') {
  const settings = config();
  if (!settings) return;

  try {
    const hash = (parts) => createHmac('sha256', settings.secret).update(JSON.stringify(parts)).digest('hex');
    await prisma.mentorOnboardingEvent.createMany({
      data: [{
        eventKey: hash(['event', userId, event, occurrence]),
        distinctId: hash([role, userId]),
        event,
        properties: eventSchemas[event].parse(properties),
      }],
      skipDuplicates: true,
    });
  } catch {
    console.error('[PostHog onboarding] Could not queue analytics event', event);
  }
}

export function recordMentorOnboarding(userId, event, properties, occurrence) {
  return recordOnboarding('mentor', userId, event, properties, occurrence);
}

export function recordMenteeProfileCompleted(userId) {
  return recordOnboarding('mentee', userId, 'mentee_profile_completed');
}

export function recordOnboardingSignup(userId, role, method) {
  if (role !== 'MENTOR' && role !== 'MENTEE') return;
  const audience = role.toLowerCase();
  return recordOnboarding(audience, userId, `${audience}_signup_completed`, { method });
}

export function recordWizardSignal(role) {
  const schema = role === 'mentor' ? signalSchema : menteeSignalSchema;
  return async (req, res) => {
    const signal = schema.safeParse(req.body);
    if (!signal.success) return res.status(400).json({ message: `Invalid ${role} onboarding event` });

    const { event, step } = signal.data;
    const bucket = Math.floor(Date.now() / (5 * 60 * 1000));
    const occurrence = event.endsWith('_failed') ? `${step || ''}:${bucket}` : step;
    await recordOnboarding(role, req.user.id, `${role}_onboarding_${event}`, step ? { step } : {}, occurrence);
    return res.sendStatus(204);
  };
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

export async function deliverOnboardingEvents() {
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

    const accepted = await sendPostHogBatch(settings, events.map(({ id, event, distinctId, properties, createdAt }) => ({
      uuid: id,
      event,
      timestamp: createdAt.toISOString(),
      distinct_id: distinctId,
      properties,
    })));
    if (!accepted) {
      console.error('[PostHog onboarding] PostHog did not accept the batch, will retry');
      return;
    }

    await prisma.mentorOnboardingEvent.updateMany({
      where: { id: { in: events.map(({ id }) => id) } },
      data: { deliveredAt: new Date() },
    });
  } catch {
    console.error('[PostHog onboarding] PostHog delivery failed, will retry');
  } finally {
    delivering = false;
  }
}
