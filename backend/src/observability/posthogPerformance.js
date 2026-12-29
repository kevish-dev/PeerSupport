import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { postHogConfig, sendPostHogBatch } from './posthogCapture.js';

const samples = [];
const failures = [];
const capacity = 250;
const batchSize = 100;
let delivering = false;
let dropped = 0;
let delivered = 0;

export function isPostHogPerformanceEnabled() {
  return Boolean(postHogConfig());
}

export function queuePerformanceEvent(event, properties, { failure = false, distinctId, timestamp = Date.now() } = {}) {
  const queue = failure ? failures : samples;
  if (queue.length >= capacity) {
    dropped++;
    return;
  }

  const id = randomUUID();
  queue.push({ uuid: id, event, distinct_id: distinctId || id, timestamp: new Date(timestamp).toISOString(), properties });
}

export async function deliverPerformanceEvents() {
  const settings = postHogConfig();
  if (!settings || delivering || (!samples.length && !failures.length)) return;

  delivering = true;
  const batch = [...failures.splice(0, batchSize), ...samples.splice(0, batchSize)];
  try {
    if (await sendPostHogBatch(settings, batch)) delivered += batch.length;
    else dropped += batch.length;
  } catch {
    dropped += batch.length;
  } finally {
    delivering = false;
  }
}

export function performanceDeliveryCounts() {
  return { queued: samples.length + failures.length, delivered, dropped };
}

export const browserSurface = z.enum([
  'landing', 'discovery', 'article', 'auth', 'onboarding', 'mentor', 'mentee', 'checkout', 'meeting', 'admin', 'other',
]);

const vitalSignal = z.strictObject({
  surface: browserSurface,
  device: z.enum(['mobile', 'desktop']),
  metric: z.enum(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']),
  value: z.number().min(0).max(300_000),
}).refine(({ metric, value }) => metric !== 'CLS' || value <= 100);

const publicPaths = z.enum([
  '/', '/about', '/services', '/cat-mentorship', '/mba-mock-interviews', '/find-mentors',
  '/cat-mock-analysis', '/resources', '/resources/iim-interview-preparation',
  '/resources/cat-study-plan', '/resources/mba-interview-questions', '/resources/mba-interview-experiences',
  '/resources/cat-percentile-checker', '/resources/mba-profile-checklist', '/resources/gdpi-wat-preparation',
  '/resources/:article', '/student-stories',
  '/mentors/:mentor', '/faq', '/privacy-policy', '/terms-of-service',
  '/refund-policy', '/cookie-policy',
]);
const sessionStartTime = (id) => Number.parseInt(id.slice(0, 13).replace('-', ''), 16);
const navigationFields = {
  path: publicPaths,
  sessionId: z.uuidv7().refine((id) => {
    const age = Date.now() - sessionStartTime(id);
    return age >= -120_000 && age < 24 * 60 * 60 * 1000;
  }),
  pageviewId: z.uuidv4(),
};
const navigationSignal = z.discriminatedUnion('event', [
  z.strictObject({
    ...navigationFields,
    event: z.literal('$pageview'),
    device: z.enum(['Mobile', 'Desktop']).optional(),
    referrerDomain: z.hostname().max(253).regex(/\.[a-z][a-z0-9-]*$/i).optional(),
    utmSource: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/).optional(),
  }),
  z.strictObject({
    ...navigationFields, event: z.literal('$pageleave'),
    durationSeconds: z.number().min(0).max(86_400),
    scrollDepth: z.number().min(0).max(1),
    contentSeen: z.number().min(0).max(1),
  }),
]);

export function browserTelemetry(schema, eventsPerMinute, record) {
  let windowStart = 0;
  let received = 0;
  return (req, res) => {
    if (!isPostHogPerformanceEnabled()) return res.sendStatus(204);
    const origin = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
    if (req.get('origin') !== origin) return res.sendStatus(403);

    const signal = schema.safeParse(req.body);
    if (!signal.success) return res.sendStatus(400);

    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== windowStart) {
      windowStart = minute;
      received = 0;
    }
    if (received >= eventsPerMinute) return res.sendStatus(429);
    received++;

    record(signal.data, origin, req);
    return res.sendStatus(204);
  };
}

export const recordWebVital = browserTelemetry(vitalSignal, 300, (signal) => {
  queuePerformanceEvent('platform_web_vital', signal);
});

export const recordWebNavigation = browserTelemetry(navigationSignal, 180, (signal, origin, req) => {
  if (req.get('sec-gpc') === '1' || req.get('dnt') === '1') return;

  const frontend = new URL(origin);
  const apiHost = req.hostname;
  const properties = {
    $current_url: new URL(signal.path, frontend).href,
    $pathname: signal.path,
    $host: frontend.hostname,
    $session_id: signal.sessionId,
    $pageview_id: signal.pageviewId,
  };
  if (frontend.protocol === 'https:' && apiHost === `api.${frontend.hostname}`) {
    properties.$lib_custom_api_host = `https://${apiHost}`;
  }
  if (signal.event === '$pageview') {
    if (signal.device) properties.$device_type = signal.device;
    if (signal.utmSource) properties.utm_source = signal.utmSource;
    const domain = signal.referrerDomain?.toLowerCase();
    if (domain && domain !== frontend.hostname && !domain.endsWith(`.${frontend.hostname}`)) {
      properties.$referring_domain = domain;
      properties.$referrer = `https://${domain}/`;
    }
  }
  if (signal.event === '$pageleave') {
    properties.$prev_pageview_id = signal.pageviewId;
    properties.$prev_pageview_pathname = signal.path;
    properties.$prev_pageview_duration = signal.durationSeconds;
    properties.$prev_pageview_max_content_percentage = signal.contentSeen;
    properties.$prev_pageview_max_scroll_percentage = signal.scrollDepth;
  }
  queuePerformanceEvent(signal.event, properties, {
    distinctId: signal.sessionId,
    timestamp: Math.max(Date.now(), sessionStartTime(signal.sessionId)),
  });
});
