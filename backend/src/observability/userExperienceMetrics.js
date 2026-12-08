import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { metric } from './prometheusText.js';
import { isPostHogPerformanceEnabled, queuePerformanceEvent } from './posthogPerformance.js';
import { rememberApiException } from './posthogErrorTracking.js';

const mentorAreas = [
  'account', 'profile', 'profile_uploads', 'dashboard', 'analytics', 'mentee_records', 'services',
  'availability', 'bookings', 'meeting', 'feedback', 'wallet', 'payouts', 'support',
];
const menteeAreas = [
  'account', 'profile', 'profile_uploads', 'dashboard', 'analytics', 'discovery', 'availability',
  'checkout', 'payment_confirmation', 'bookings', 'meeting', 'feedback', 'documents', 'support',
];
const readMethods = new Set(['GET', 'HEAD']);
const writeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const outcomes = ['success', 'redirect', 'client_error', 'server_error', 'aborted'];
const boundaries = [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 15, 30];

const mentorSurfaces = [
  'onboarding', 'profile', 'dashboard', 'analytics', 'bookings', 'availability', 'mentees', 'wallet', 'meeting',
];
const menteeSurfaces = [
  'onboarding', 'profile', 'dashboard', 'analytics', 'discovery', 'checkout', 'bookings', 'meeting', 'support',
];
const browserErrors = [
  'type_error', 'reference_error', 'runtime_error', 'unhandled_rejection', 'network_error', 'invalid_response',
];

const statusErrors = new Map([
  [400, 'invalid_request'], [401, 'authentication'], [403, 'access_denied'], [404, 'not_found'],
  [405, 'invalid_request'], [409, 'conflict'], [413, 'payload_too_large'], [422, 'validation'],
  [429, 'rate_limited'], [502, 'upstream_error'], [503, 'unavailable'], [504, 'timeout'],
]);
const namedErrors = new Map([
  ['ZodError', 'validation'], ['MulterError', 'upload_error'], ['TypeError', 'type_error'],
  ['ReferenceError', 'reference_error'], ['TokenExpiredError', 'session_expired'],
  ['JsonWebTokenError', 'authentication'], ['TimeoutError', 'timeout'],
]);
const databaseErrors = new Set([
  'PrismaClientKnownRequestError', 'PrismaClientUnknownRequestError',
  'PrismaClientInitializationError', 'PrismaClientRustPanicError', 'PrismaClientValidationError',
]);
const errorTypes = [
  ...new Set([...statusErrors.values(), ...namedErrors.values(), 'database_error', 'maintenance', 'client_error', 'internal_error']),
];

const mentorRoutes = new Map([
  ['mentor-profile', 'profile'],
  ['mentor-services', 'services'],
  ['mentor-availability', 'availability'],
  ['wallet', 'wallet'],
]);
const mentorBookingAreas = new Map([
  ['dashboard', 'dashboard'], ['analytics', 'analytics'], ['mentees', 'mentee_records'], ['earnings', 'wallet'],
]);
const menteeRoutes = new Map([
  ['mentee-profile', 'profile'], ['mentee-dashboard', 'dashboard'],
  ['mentee-analytics', 'analytics'], ['mentee-bookings', 'bookings'],
]);
const sharedRoutes = new Map([
  ['auth', 'account'], ['bookings', 'bookings'], ['cancellations', 'bookings'], ['meetings', 'meeting'],
  ['feedback', 'feedback'], ['upload', 'profile_uploads'],
]);

const browserLimits = new Map();

function createExperience(name, areas, surfaces, classify) {
  return {
    name,
    classify,
    requests: new Map(areas.map((area) => [area, new Map(['read', 'write'].map((operation) => [
      operation,
      {
        outcomes: new Map(outcomes.map((outcome) => [outcome, 0])),
        errors: new Map(errorTypes.map((type) => [type, 0])),
        buckets: boundaries.map(() => 0),
        count: 0,
        sum: 0,
      },
    ]))])),
    browserSignal: z.strictObject({ surface: z.enum(surfaces), error_type: z.enum(browserErrors) }),
    browserCounts: new Map(surfaces.map((surface) => [surface, new Map(browserErrors.map((type) => [type, 0]))])),
  };
}

function mentorExperienceArea([, group, section, detail], identified) {
  if (group === 'mentor-profile' && ['onboarding-events', 'diagnostics'].includes(section)) return null;
  if (group === 'mentor-bookings') return mentorBookingAreas.get(section) || 'bookings';
  if (group === 'payouts' && (!section || section === 'my')) return 'payouts';
  if (group === 'v2' && section === 'mentor' && (detail === 'availability' || detail === 'services')) return detail;

  const mentorArea = mentorRoutes.get(group);
  if (mentorArea) return mentorArea;

  // Shared endpoints are attributed only after the application establishes the caller's role.
  if (!identified) return null;
  if (group === 'v2' && section === 'bookings') return 'bookings';
  if (group === 'content' && section === 'support') return 'support';
  return sharedRoutes.get(group);
}

function menteeExperienceArea([, group, section, detail], identified, method) {
  if (group === 'mentee-profile' && ['onboarding-events', 'diagnostics'].includes(section)) return null;

  const menteeArea = menteeRoutes.get(group);
  if (menteeArea) return menteeArea;

  // The interactive catalogue is part of discovery, including visits before sign-in.
  // Search profile listings also serve sitemaps and crawlers and are excluded.
  if (group === 'mentors' && section !== 'search-profiles' && readMethods.has(method)) return 'discovery';
  if (group === 'v2' && section === 'mentors' && readMethods.has(method)) return 'availability';
  if (group === 'bookings' && section === 'mentors' && readMethods.has(method)) return 'availability';
  if (method === 'POST' && ((group === 'v2' && section === 'bookings' && !detail)
    || (group === 'bookings' && !section))) return 'checkout';
  if (group === 'payments' && section === 'checkout') return method === 'POST' ? 'checkout' : 'payment_confirmation';
  if (group === 'payments' && (section === 'verify' || section === 'failure')) return 'payment_confirmation';
  if (!identified) return null;
  if (group === 'v2' && section === 'bookings') return 'bookings';
  if (group === 'content' && section === 'support') return 'support';
  if (group === 'mentee-documents') return 'documents';
  return sharedRoutes.get(group);
}

const experiences = new Map([
  ['MENTOR', createExperience('mentor', mentorAreas, mentorSurfaces, mentorExperienceArea)],
  ['MENTEE', createExperience('mentee', menteeAreas, menteeSurfaces, menteeExperienceArea)],
]);

export function recordExperienceError(res, error) {
  rememberApiException(res, error);
  if (databaseErrors.has(error?.name)) res.locals.experienceErrorType = 'database_error';
  else if (error?.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE') res.locals.experienceErrorType = 'payload_too_large';
  else if (error?.type === 'entity.parse.failed') res.locals.experienceErrorType = 'invalid_request';
  else if (namedErrors.has(error?.name)) res.locals.experienceErrorType = namedErrors.get(error.name);
}

export function recordExperienceMaintenance(res) {
  res.locals.experienceErrorType = 'maintenance';
}

function requestObservation(path, method, operation, role) {
  const segments = path.toLowerCase().split('/');
  if (role) {
    const experience = experiences.get(role);
    if (!experience) return null;
    return experience.requests.get(experience.classify(segments, true, method))?.get(operation);
  }
  for (const experience of experiences.values()) {
    const area = experience.classify(segments, false, method);
    if (area) return experience.requests.get(area).get(operation);
  }
  return null;
}

function countRequest(observation, res, startedAt, aborted) {
  if (!observation) return;
  const status = res.statusCode;
  const outcome = aborted ? 'aborted'
    : status >= 500 ? 'server_error'
    : status >= 400 ? 'client_error'
    : status >= 300 ? 'redirect'
    : 'success';
  observation.outcomes.set(outcome, observation.outcomes.get(outcome) + 1);
  if (aborted) return;

  const duration = (performance.now() - startedAt) / 1000;
  observation.sum += duration;
  observation.count++;
  for (const [index, boundary] of boundaries.entries()) {
    if (duration <= boundary) observation.buckets[index]++;
  }

  if (status < 400) return;
  const fallback = status >= 500 ? 'internal_error' : 'client_error';
  const type = res.locals.experienceErrorType || statusErrors.get(status) || fallback;
  observation.errors.set(type, observation.errors.get(type) + 1);
}

// Mounted at /api so req.path is relative to that prefix and excludes query strings.
export function observeUserExperience(req, res) {
  const operation = readMethods.has(req.method) ? 'read' : writeMethods.has(req.method) ? 'write' : null;
  if (!operation) return;
  const startedAt = performance.now();
  const path = req.path;
  const observe = (aborted) => countRequest(
    requestObservation(path, req.method, operation, req.user?.role), res, startedAt, aborted,
  );
  res.once('finish', () => observe(false));
  res.once('close', () => {
    if (!res.writableFinished) observe(true);
  });
}

export function recordBrowserSignal(req, res) {
  const grafana = process.env.GRAFANA_METRICS_ENABLED === 'true';
  const postHog = isPostHogPerformanceEnabled();
  if (!grafana && !postHog) return res.sendStatus(204);
  const experience = experiences.get(req.user.role);
  const signal = experience?.browserSignal.safeParse(req.body);
  if (!signal?.success) return res.status(400).json({ message: 'Invalid browser diagnostics event' });

  const now = Date.now();
  const userId = req.user.id;
  let limit = browserLimits.get(userId);
  if (!limit || limit.expiresAt <= now) {
    if (browserLimits.size >= 2048) browserLimits.delete(browserLimits.keys().next().value);
    browserLimits.delete(userId);
    limit = { expiresAt: now + 60_000, count: 0 };
    browserLimits.set(userId, limit);
  }
  if (limit.count >= 12) return res.sendStatus(429);
  limit.count++;

  const { surface, error_type: type } = signal.data;
  const counts = experience.browserCounts.get(surface);
  if (grafana) counts.set(type, counts.get(type) + 1);
  if (postHog) queuePerformanceEvent('platform_browser_error', { audience: experience.name, surface, category: type });
  return res.sendStatus(204);
}

function experienceMetricLines({ name, requests, browserCounts }) {
  const httpCounts = [];
  const apiErrors = [];
  const prefix = `peersupport_${name}`;
  const label = name === 'mentor' ? 'Mentor' : 'Mentee';
  const timing = `${prefix}_api_duration_seconds`;
  const histogram = [
    `# HELP ${timing} Server response time for completed ${name} API requests in seconds.`,
    `# TYPE ${timing} histogram`,
  ];

  for (const [area, operations] of requests) {
    for (const [operation, values] of operations) {
      const labels = `area="${area}",operation="${operation}"`;
      for (const [outcome, value] of values.outcomes) {
        httpCounts.push([`{${labels},outcome="${outcome}"}`, value]);
      }
      for (const [type, value] of values.errors) {
        apiErrors.push([`{${labels},error_type="${type}"}`, value]);
      }
      for (const [index, boundary] of boundaries.entries()) {
        histogram.push(`${timing}_bucket{${labels},le="${boundary}"} ${values.buckets[index]}`);
      }
      histogram.push(
        `${timing}_bucket{${labels},le="+Inf"} ${values.count}`,
        `${timing}_sum{${labels}} ${values.sum}`,
        `${timing}_count{${labels}} ${values.count}`,
      );
    }
  }

  return [
    ...metric(`${prefix}_api_requests_total`, `${label} API requests by area, operation and outcome.`, httpCounts, 'counter'),
    ...metric(`${prefix}_api_errors_total`, `${label} API errors by safe category.`, apiErrors, 'counter'),
    ...histogram,
    ...metric(`${prefix}_browser_errors_total`, `Accepted ${name} browser diagnostics by surface and safe error category.`,
      [...browserCounts].flatMap(([surface, counts]) => [...counts].map(([type, count]) =>
        [`{surface="${surface}",error_type="${type}"}`, count])), 'counter'),
  ];
}

export function userExperienceMetricLines() {
  return [...experiences.values()].flatMap(experienceMetricLines);
}
