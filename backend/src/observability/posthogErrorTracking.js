import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { browserSurface, browserTelemetry, isPostHogPerformanceEnabled, queuePerformanceEvent } from './posthogPerformance.js';

import { journeyAction, journeyContext, journeyEventProperties, journeyName, journeyOutcome, pairedReplayIds } from './journeyTelemetry.js';

const apiExceptions = new WeakMap();
const sourceRoot = fileURLToPath(new URL('../', import.meta.url));
const sourceUrl = new URL('../', import.meta.url).href;
const builtInErrors = z.enum([
  'Error', 'TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'URIError',
  'EvalError', 'AggregateError', 'ChunkLoadError',
]);
const framePosition = z.number().int().min(0).max(10_000_000);
const browserException = z.strictObject({
  surface: browserSurface,
  type: builtInErrors,
  mechanism: z.enum(['window_error', 'unhandled_rejection', 'react_boundary']),
  journey: journeyName.optional(),
  ...journeyContext,
  frames: z.array(z.strictObject({
    file: z.string().max(300).regex(/^\/_next\/static\/chunks\/(?:[a-zA-Z0-9_%\[\]()-]+\/)*[a-zA-Z0-9_.%-]+\.js$/),
    line: framePosition,
    column: framePosition,
  })).min(1).max(5),
}).refine(pairedReplayIds);

const journeySignal = z.strictObject({
  journey: journeyName,
  action: journeyAction,
  outcome: journeyOutcome,
  elapsedMs: z.number().int().min(0).max(300_000).optional(),
  status: z.number().int().min(100).max(599).optional(),
  requestId: z.uuid().optional(),
  ...journeyContext,
}).refine(pairedReplayIds);

function enabled() {
  return process.env.POSTHOG_ERROR_TRACKING !== 'false' && isPostHogPerformanceEnabled();
}

function exceptionType(name) {
  const result = builtInErrors.safeParse(name);
  return result.success ? result.data : 'Error';
}

function queueException({ source, type, mechanism, value, frames, group, context, distinctId, timestamp }) {
  const top = frames[0];
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([source, type, ...group, top?.filename, top?.lineno, top?.colno]))
    .digest('hex');

  queuePerformanceEvent('$exception', {
    ...context,
    source,
    $issue_name: value,
    $exception_fingerprint: fingerprint,
    $exception_level: 'error',
    $exception_list: [{
      type,
      value,
      mechanism: { type: mechanism, handled: ['express', 'react_boundary', 'journey_action'].includes(mechanism), synthetic: !frames.length },
      ...(frames.length > 0 && {
        stacktrace: {
          type: 'raw',
          // PostHog requires a function field, even when the frame is anonymous.
          frames: frames.map((frame) => ({ ...frame, function: '?' })).reverse(),
        },
      }),
    }],
  }, { failure: true, distinctId: distinctId || (source === 'backend' ? 'peersupport-backend' : undefined), timestamp });
}

const acceptBrowserException = browserTelemetry(browserException, 90, (signal, origin, req) => {
  if (req.get('sec-gpc') === '1' || req.get('dnt') === '1') return;

  const timestamp = Date.now();
  const frames = signal.frames.map(({ file, line, column }) => ({
    platform: 'web:javascript',
    filename: new URL(file, origin).href,
    lineno: line,
    colno: column,
    in_app: true,
  }));
  queueException({
    source: 'frontend',
    type: signal.type,
    mechanism: signal.mechanism,
    value: `${signal.type} on ${signal.surface}`,
    frames,
    group: [signal.surface, signal.journey],
    context: { surface: signal.surface, ...journeyEventProperties(signal, timestamp) },
    distinctId: signal.replayDistinctId,
    timestamp,
  });
});

export function recordBrowserException(req, res) {
  if (!enabled()) return res.sendStatus(204);
  return acceptBrowserException(req, res);
}

const acceptJourneyAction = browserTelemetry(journeySignal, 180, (signal, _origin, req) => {
  if (req.get('sec-gpc') === '1' || req.get('dnt') === '1') return;
  const { journey, action, outcome, elapsedMs, status, requestId, replayDistinctId } = signal;
  const timestamp = Date.now();
  const { $exception_steps: recentSteps, ...context } = journeyEventProperties(signal, timestamp);
  const detail = {
    ...context, action, outcome,
    ...(elapsedMs !== undefined && { duration_ms: elapsedMs }),
    ...(status !== undefined && { status }),
    ...(requestId && { request_id: requestId }),
  };
  const failed = !['success', 'blocked'].includes(outcome);
  queuePerformanceEvent('platform_journey_action', detail, { failure: failed, distinctId: replayDistinctId, timestamp });

  const technical = outcome === 'http_error' ? status >= 500
    : ['network_error', 'invalid_response', 'provider_error'].includes(outcome);
  if (!technical) return;

  queueException({
    source: 'frontend',
    type: 'JourneyActionError',
    mechanism: 'journey_action',
    value: `${action.replaceAll('_', ' ')} · ${outcome.replaceAll('_', ' ')} on ${journey.replaceAll('_', ' ')}`,
    frames: [],
    group: [journey, action, outcome, status],
    context: { ...detail, ...(recentSteps && { $exception_steps: recentSteps }) },
    distinctId: replayDistinctId,
    timestamp,
  });
});

export function recordJourneyAction(req, res) {
  if (!enabled()) return res.sendStatus(204);
  return acceptJourneyAction(req, res);
}

export function rememberApiException(res, error) {
  if (enabled() && error instanceof Error) apiExceptions.set(res, error);
}

function apiFrames(error) {
  const stack = typeof error?.stack === 'string' ? error.stack.slice(0, 8192) : '';
  const frames = [];
  for (const line of stack.split('\n').slice(1)) {
    const root = line.includes(sourceUrl) ? sourceUrl : sourceRoot;
    const start = line.indexOf(root);
    if (start === -1 || !/^\s*at\s+/.test(line)) continue;
    const match = line.slice(start + root.length)
      .match(/^((?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.js):(\d+):(\d+)\)?$/);
    if (!match) continue;
    const [, file, lineno, colno] = match;
    frames.push({ platform: 'node:javascript', filename: `src/${file}`, lineno: Number(lineno), colno: Number(colno), in_app: true });
    if (frames.length === 5) break;
  }
  return frames;
}

export function queueApiException(res, context) {
  if (!enabled()) return;
  const error = apiExceptions.get(res);
  apiExceptions.delete(res);
  const type = error ? exceptionType(error.name) : 'HttpServerError';

  queueException({
    source: 'backend',
    type,
    mechanism: 'express',
    value: `${type} · ${context.method} ${context.route} · HTTP ${context.status}`,
    frames: apiFrames(error),
    group: [context.method, context.route, context.status],
    context,
  });
}
