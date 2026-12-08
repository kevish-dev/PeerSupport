import { z } from 'zod';

export const journeyName = z.enum([
  'public_discovery', 'authentication', 'onboarding', 'mentor_onboarding', 'mentee_onboarding',
  'mentor_dashboard', 'mentor_profile', 'mentor_availability', 'mentor_bookings', 'mentor_payouts',
  'mentor_analytics', 'mentor_mentees', 'mentee_dashboard', 'mentee_profile', 'mentee_sessions',
  'mentee_discovery', 'mentee_booking', 'payment_return', 'mentee_analytics', 'mentee_support', 'meeting',
]);

export const journeyAction = z.enum([
  'screen_entered', 'authentication_submit', 'mentor_search', 'profile_save', 'profile_load', 'upload',
  'services_save', 'services_load', 'availability_save', 'availability_load', 'slots_load',
  'booking_create', 'booking_reschedule', 'booking_cancel', 'sessions_load', 'dashboard_load',
  'payment_check', 'payment_confirmed', 'payment_review', 'payment_unconfirmed', 'payment_ended',
  'checkout_open', 'wallet_load', 'payout_request', 'meeting_access', 'meeting_join',
  'meeting_finish', 'feedback_save', 'feedback_load', 'documents_save', 'documents_load',
  'support_save', 'support_load',
]);

export const journeyOutcome = z.enum([
  'success', 'http_error', 'network_error', 'invalid_response', 'provider_error', 'blocked',
]);

export const journeyContext = {
  journeyVisitId: z.uuidv4().optional(),
  steps: z.array(z.strictObject({
    action: journeyAction,
    outcome: journeyOutcome,
    ageMs: z.number().int().min(0).max(60_000),
  })).max(8).optional(),
  replaySessionId: z.uuidv7().optional(),
  replayDistinctId: z.uuidv7().optional(),
};

export function pairedReplayIds(signal) {
  return Boolean(signal.replaySessionId) === Boolean(signal.replayDistinctId);
}

export function journeyEventProperties(signal, timestamp) {
  return {
    ...(signal.journey && { journey: signal.journey }),
    ...(signal.journeyVisitId && { journey_visit_id: signal.journeyVisitId }),
    ...(signal.replaySessionId && { $session_id: signal.replaySessionId }),
    ...(signal.steps?.length && {
      $exception_steps: signal.steps.map(({ action, outcome, ageMs }) => ({
        $timestamp: new Date(timestamp - ageMs).toISOString(),
        $message: `${action.replaceAll('_', ' ')} · ${outcome.replaceAll('_', ' ')}`,
      })),
    }),
  };
}
