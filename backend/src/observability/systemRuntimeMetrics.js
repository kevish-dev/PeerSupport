import { performance, monitorEventLoopDelay } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { metric } from './prometheusText.js';
import { queueApiError, startSystemErrorLogDelivery, systemErrorLogCounts } from './systemErrorLogs.js';
import { isPostHogPerformanceEnabled, performanceDeliveryCounts, queuePerformanceEvent } from './posthogPerformance.js';
import { queueApiException } from './posthogErrorTracking.js';

const restMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const routeGroups = new Set([
  'admin', 'auth', 'bookings', 'cancellations', 'content', 'feedback', 'meetings', 'mentee-analytics',
  'mentee-bookings', 'mentee-dashboard', 'mentee-documents', 'mentee-profile', 'mentees',
  'mentor-availability', 'mentor-bookings', 'mentor-profile', 'mentor-services', 'mentors',
  'payments', 'payouts', 'upload', 'v2', 'wallet',
]);
const durationBounds = [0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 15, 30];
const processStartTime = Date.now() / 1000 - process.uptime();
const eventLoop = monitorEventLoopDelay({ resolution: 20 });
const routeStats = new Map();
const requestTotals = new Map();
let inFlight = 0;
let aborted = 0;

function histogram() {
  return { buckets: durationBounds.map(() => 0), count: 0, sum: 0 };
}

const databaseQuery = histogram();

function observe(hist, seconds) {
  hist.count++;
  hist.sum += seconds;
  for (const [i, limit] of durationBounds.entries()) {
    if (seconds <= limit) hist.buckets[i]++;
  }
}

export function observePostgresQuery(durationMs) {
  if (Number.isFinite(durationMs) && durationMs >= 0) observe(databaseQuery, durationMs / 1000);
}

export function startSystemRuntimeMetrics() {
  eventLoop.enable();
  startSystemErrorLogDelivery();
}

function routeName(path, template) {
  if (path === '/') return '/api';
  if (path === '/maintenance') return '/api/maintenance';
  const [, group] = path.split('/');
  if (!routeGroups.has(group)) return '/api/<unmatched>';

  // Express route declarations are source-controlled; path parameters and query strings never enter labels.
  if (typeof template !== 'string' || !/^\/[a-zA-Z0-9_:/-]*$/.test(template)) {
    return `/api/${group}/<unresolved>`;
  }
  if (template.startsWith(`/api/${group}/`)) return template;
  return `/api/${group}${template === '/' ? '' : template}`;
}

export function observeSystemApiRequest(req, res, metricsEnabled) {
  const postHog = isPostHogPerformanceEnabled();
  if (!metricsEnabled && !postHog) return;
  const path = req.path.replace(/\/+$/, '').toLowerCase() || '/';
  if (req.method === 'HEAD' || path === '/health' || path === '/ready') return;
  if (path === '/telemetry/web-vitals' || path === '/telemetry/navigation' || path === '/telemetry/replay-config'
    || path === '/telemetry/exceptions' || path === '/telemetry/journey'
    || /^\/(?:mentor|mentee)-profile\/(?:diagnostics|onboarding-events)$/.test(path)) return;
  const started = performance.now();
  const method = restMethods.has(req.method) ? req.method : 'OTHER';
  const requestId = randomUUID();
  res.setHeader('X-Request-Id', requestId);
  if (metricsEnabled) inFlight++;
  res.once('finish', () => {
    const status = res.statusCode;
    const route = routeName(path, req.route?.path);
    const durationSeconds = (performance.now() - started) / 1000;
    const category = res.locals.experienceErrorType || (status >= 500 ? 'server_error' : 'client_error');
    if (postHog && (status >= 500 || Math.random() < 0.1)) {
      const role = req.user?.role;
      const audience = role === 'MENTOR' || role === 'MENTEE' ? role.toLowerCase() : role ? 'staff' : 'public';
      if (status >= 500 && category !== 'maintenance') {
        queueApiException(res, { method, route, status, audience, category, request_id: requestId });
      }
      queuePerformanceEvent('platform_api_request', {
        method, route, status, audience, duration_ms: Math.round(durationSeconds * 1000),
        sample_rate: status >= 500 ? 1 : 0.1,
        ...(status >= 400 ? { category, request_id: requestId } : {}),
      }, { failure: status >= 500 });
    }

    if (!metricsEnabled) return;
    const labels = `method="${method}",route="${route}"`;
    const statusLabels = `${labels},status="${status}"`;
    requestTotals.set(statusLabels, (requestTotals.get(statusLabels) || 0) + 1);
    if (status >= 200 && status < 300) {
      if (!routeStats.has(labels)) routeStats.set(labels, histogram());
      observe(routeStats.get(labels), durationSeconds);
    } else if (status >= 400) {
      queueApiError({ method, route, status, durationSeconds, category, requestId });
    }
  });
  if (metricsEnabled) res.once('close', () => {
    inFlight--;
    if (!res.writableFinished) aborted++;
  });
}

function histogramLines(name, help, values) {
  const lines = [`# HELP ${name} ${help}`, `# TYPE ${name} histogram`];
  for (const [labels, hist] of values) {
    const prefix = labels ? `${labels},` : '';
    for (const [i, limit] of durationBounds.entries()) {
      lines.push(`${name}_bucket{${prefix}le="${limit}"} ${hist.buckets[i]}`);
    }
    lines.push(
      `${name}_bucket{${prefix}le="+Inf"} ${hist.count}`,
      `${name}_sum${labels ? `{${labels}}` : ''} ${hist.sum}`,
      `${name}_count${labels ? `{${labels}}` : ''} ${hist.count}`,
    );
  }
  return lines;
}

export function systemRuntimeMetricLines(pool) {
  const memory = process.memoryUsage();
  const cpu = process.cpuUsage();
  const sampledDelay = [50, 99].map((percentile) => [
    `{percentile="p${percentile}"}`,
    eventLoop.count ? eventLoop.percentile(percentile) / 1e9 : 0,
  ]);
  eventLoop.reset();
  const logs = systemErrorLogCounts();
  const postHog = performanceDeliveryCounts();

  return [
    ...metric('peersupport_system_http_requests_total', 'Completed API requests by HTTP method, route template and status.',
      [...requestTotals].map(([labels, value]) => [`{${labels}}`, value]), 'counter'),
    ...histogramLines('peersupport_system_http_success_duration_seconds', 'Response time of completed HTTP 2xx requests in seconds.', routeStats),
    ...metric('peersupport_system_http_in_flight_requests', 'Current application HTTP requests.', [['', inFlight]]),
    ...metric('peersupport_system_http_aborted_requests_total', 'Application requests disconnected before completion.', [['', aborted]], 'counter'),
    ...histogramLines('peersupport_system_postgres_query_duration_seconds', 'Prisma SQL query duration in seconds.', [['', databaseQuery]]),
    ...metric('peersupport_system_postgres_pool_connections', 'PostgreSQL connections in the API pool, by state.',
      [['{state="idle"}', pool.idleCount], ['{state="in_use"}', pool.totalCount - pool.idleCount], ['{state="limit"}', pool.options.max]]),
    ...metric('peersupport_system_postgres_pool_waiters', 'Operations waiting to acquire a connection from the API pool.',
      [['', pool.waitingCount]]),
    ...metric('peersupport_system_process_start_time_seconds', 'Unix time when the API process started.', [['', processStartTime]]),
    ...metric('peersupport_system_node_event_loop_delay_seconds', 'Node.js event-loop delay since the last scrape.', sampledDelay),
    ...metric('peersupport_system_node_memory_bytes', 'Node.js process memory in bytes.',
      [['{kind="resident"}', memory.rss], ['{kind="heap_used"}', memory.heapUsed], ['{kind="heap_total"}', memory.heapTotal], ['{kind="external"}', memory.external]]),
    ...metric('peersupport_system_node_cpu_seconds_total', 'Cumulative API process CPU seconds by mode.',
      [['{mode="user"}', cpu.user / 1e6], ['{mode="system"}', cpu.system / 1e6]], 'counter'),
    ...metric('peersupport_system_node_active_resources', 'Node.js resources currently keeping the event loop alive.',
      [['', process.getActiveResourcesInfo().length]]),
    ...metric('peersupport_system_error_logs_queued', 'Structured API error logs buffered for Loki.', [['', logs.queued]]),
    ...metric('peersupport_system_error_logs_total', 'Structured API error logs handled by the Loki sender.',
      [['{outcome="delivered"}', logs.delivered], ['{outcome="dropped"}', logs.dropped]], 'counter'),
    ...metric('peersupport_posthog_performance_queued', 'Performance events buffered for PostHog Cloud.', [['', postHog.queued]]),
    ...metric('peersupport_posthog_performance_delivery_total', 'Performance events handled by the PostHog sender.',
      [['{outcome="delivered"}', postHog.delivered], ['{outcome="dropped"}', postHog.dropped]], 'counter'),
  ];
}
