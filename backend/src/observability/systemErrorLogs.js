const capacity = 400;
const batchSize = 80;
const queue = [];
let dropped = 0;
let delivered = 0;
let sending = false;
let timer;
let lastTimestamp = 0n;

export function queueApiError({ method, route, status, durationSeconds, category, requestId }) {
  if (queue.length >= capacity) {
    dropped++;
    return;
  }

  const now = BigInt(Date.now()) * 1_000_000n;
  lastTimestamp = now > lastTimestamp ? now : lastTimestamp + 1n;
  queue.push({
    level: status >= 500 ? 'error' : 'warn',
    entry: [lastTimestamp.toString(), JSON.stringify({
      method, route, status, category, request_id: requestId, duration_ms: Math.round(durationSeconds * 1000),
    })],
  });
}

async function sendErrorBatch() {
  if (sending || queue.length === 0) return;
  sending = true;
  const batch = queue.splice(0, batchSize);
  try {
    const streams = ['warn', 'error'].map((level) => ({
      stream: { app: 'peersupport-api', level },
      values: batch.filter((item) => item.level === level).map((item) => item.entry),
    })).filter(({ values }) => values.length);

    const response = await fetch('http://127.0.0.1:3100/loki/api/v1/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'error',
      body: JSON.stringify({ streams }),
      signal: AbortSignal.timeout(3_000),
    });
    if (response.ok) delivered += batch.length;
    else dropped += batch.length;
    if (response.body) await response.body.cancel().catch(() => {});
  } catch {
    dropped += batch.length;
  } finally {
    sending = false;
  }
}

export function startSystemErrorLogDelivery() {
  timer ??= setInterval(sendErrorBatch, 5_000).unref();
}

export function systemErrorLogCounts() {
  return { queued: queue.length, dropped, delivered };
}
