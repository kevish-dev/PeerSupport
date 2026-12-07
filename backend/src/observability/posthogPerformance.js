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

export function queuePerformanceEvent(event, properties, failure = false) {
  const queue = failure ? failures : samples;
  if (queue.length >= capacity) {
    dropped++;
    return;
  }

  const id = randomUUID();
  queue.push({ uuid: id, event, distinct_id: id, timestamp: new Date().toISOString(), properties });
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

const vitalSignal = z.strictObject({
  surface: z.enum(['landing', 'discovery', 'article', 'auth', 'onboarding', 'mentor', 'mentee', 'checkout', 'meeting', 'admin', 'other']),
  device: z.enum(['mobile', 'desktop']),
  metric: z.enum(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']),
  value: z.number().min(0).max(300_000),
}).refine(({ metric, value }) => metric !== 'CLS' || value <= 100);

let vitalWindow = 0;
let vitalsReceived = 0;

export function recordWebVital(req, res) {
  if (!isPostHogPerformanceEnabled()) return res.sendStatus(204);

  const configuredOrigin = process.env.FRONTEND_URL || 'http://localhost:3000';
  if (req.get('origin') !== configuredOrigin.replace(/\/$/, '')) return res.sendStatus(403);

  const signal = vitalSignal.safeParse(req.body);
  if (!signal.success) return res.sendStatus(400);

  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== vitalWindow) {
    vitalWindow = minute;
    vitalsReceived = 0;
  }
  if (vitalsReceived >= 300) return res.sendStatus(429);
  vitalsReceived++;

  queuePerformanceEvent('platform_web_vital', signal.data);
  return res.sendStatus(204);
}
