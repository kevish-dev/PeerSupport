import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { metric } from './prometheusText.js';

const areas = [
  'account', 'profile', 'profile_uploads', 'dashboard', 'analytics', 'mentee_records', 'services',
  'availability', 'bookings', 'meeting', 'feedback', 'wallet', 'payouts', 'support',
];
const readMethods = new Set(['GET', 'HEAD']);
const writeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const outcomes = ['success', 'redirect', 'client_error', 'server_error', 'aborted'];
const boundaries = [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 15, 30];

const browserSurfaces = [
  'onboarding', 'profile', 'dashboard', 'analytics', 'bookings', 'availability', 'mentees', 'wallet', 'meeting',
];
const browserErrors = [
  'type_error', 'reference_error', 'runtime_error', 'unhandled_rejection', 'network_error', 'invalid_response',
];
const browserSignal = z.strictObject({
  surface: z.enum(browserSurfaces),
  error_type: z.enum(browserErrors),
});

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
const sharedRoutes = new Map([
  ['auth', 'account'], ['bookings', 'bookings'], ['cancellations', 'bookings'], ['meetings', 'meeting'],
  ['feedback', 'feedback'], ['upload', 'profile_uploads'],
]);

const requests = new Map(areas.map((area) => [area, new Map(['read', 'write'].map((operation) => [
  operation,
  {
    outcomes: new Map(outcomes.map((outcome) => [outcome, 0])),
    errors: new Map(errorTypes.map((type) => [type, 0])),
    buckets: boundaries.map(() => 0),
    count: 0,
    sum: 0,
  },
]))]));
const browserCounts = new Map(browserSurfaces.map((surface) => [
  surface, new Map(browserErrors.map((type) => [type, 0])),
]));
const browserLimits = new Map();

function mentorExperienceArea(path, role) {
  if (role && role !== 'MENTOR') return null;

  const [, group, section, detail] = path.toLowerCase().split('/');
  if (group === 'mentor-profile' && ['onboarding-events', 'diagnostics'].includes(section)) return null;
  if (group === 'mentor-bookings') return mentorBookingAreas.get(section) || 'bookings';
  if (group === 'payouts' && (!section || section === 'my')) return 'payouts';
  if (group === 'v2' && section === 'mentor' && (detail === 'availability' || detail === 'services')) return detail;

  const mentorArea = mentorRoutes.get(group);
  if (mentorArea) return mentorArea;

  // Shared endpoints are attributed only after the application establishes the caller's role.
  if (role !== 'MENTOR') return null;
  if (group === 'v2' && section === 'bookings') return 'bookings';
  if (group === 'content' && section === 'support') return 'support';
  return sharedRoutes.get(group);
}

export function recordExperienceError(res, error) {
  if (databaseErrors.has(error?.name)) res.locals.experienceErrorType = 'database_error';
  else if (error?.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE') res.locals.experienceErrorType = 'payload_too_large';
  else if (error?.type === 'entity.parse.failed') res.locals.experienceErrorType = 'invalid_request';
  else if (namedErrors.has(error?.name)) res.locals.experienceErrorType = namedErrors.get(error.name);
}

export function recordExperienceMaintenance(res) {
  res.locals.experienceErrorType = 'maintenance';
}

function countRequest(path, operation, role, res, startedAt, aborted) {
  const area = mentorExperienceArea(path, role);
  if (!area) return;

  const observation = requests.get(area).get(operation);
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
export function observeMentorExperience(req, res) {
  const operation = readMethods.has(req.method) ? 'read' : writeMethods.has(req.method) ? 'write' : null;
  if (!operation) return;
  const startedAt = performance.now();
  const path = req.path;
  res.once('finish', () => countRequest(path, operation, req.user?.role, res, startedAt, false));
  res.once('close', () => {
    if (!res.writableFinished) countRequest(path, operation, req.user?.role, res, startedAt, true);
  });
}

export function recordMentorBrowserSignal(req, res) {
  if (process.env.GRAFANA_METRICS_ENABLED !== 'true') return res.sendStatus(204);
  const signal = browserSignal.safeParse(req.body);
  if (!signal.success) return res.status(400).json({ message: 'Invalid browser diagnostics event' });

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
  const counts = browserCounts.get(surface);
  counts.set(type, counts.get(type) + 1);
  return res.sendStatus(204);
}

export function mentorExperienceMetricLines() {
  const httpCounts = [];
  const apiErrors = [];
  const timing = 'peersupport_mentor_api_duration_seconds';
  const histogram = [
    `# HELP ${timing} Server response time for completed mentor API requests in seconds.`,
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
    ...metric('peersupport_mentor_api_requests_total', 'Mentor API requests by area, operation and outcome.', httpCounts, 'counter'),
    ...metric('peersupport_mentor_api_errors_total', 'Mentor API errors by safe category.', apiErrors, 'counter'),
    ...histogram,
    ...metric('peersupport_mentor_browser_errors_total', 'Accepted mentor browser diagnostics by surface and safe error category.',
      [...browserCounts].flatMap(([surface, counts]) => [...counts].map(([type, count]) =>
        [`{surface="${surface}",error_type="${type}"}`, count])), 'counter'),
  ];
}
