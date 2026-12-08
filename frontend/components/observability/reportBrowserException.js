import { API_BASE_URL } from "../../lib/api";
import { SITE_URL } from "../../lib/seo";
import { journeyErrorContext } from "./journeyTelemetry";
import { telemetrySurface } from "./telemetrySurface";

const appChunk = /^\/_next\/static\/chunks\/(?:[a-zA-Z0-9_%\[\]()-]+\/)*[a-zA-Z0-9_.%-]+\.js$/;
const errorTypes = new Set([
  "Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError", "URIError",
  "EvalError", "AggregateError", "ChunkLoadError",
]);
const recentlyReported = new Map();

function applicationFrame(url, line, column) {
  try {
    const { origin, pathname } = new URL(url);
    if (origin !== SITE_URL || pathname.length > 300 || !appChunk.test(pathname)) return null;
    if (![line, column].every((value) => Number.isInteger(value) && value >= 0 && value <= 10_000_000)) return null;
    return { file: pathname, line, column };
  } catch {
    return null;
  }
}

function applicationFrames(error, event) {
  const stack = typeof error?.stack === "string" ? error.stack.slice(0, 8192) : "";
  const frames = [];
  for (const entry of stack.split("\n")) {
    const match = entry.match(/^(?:\s*at\s+(?:[^()]+\s+\()?|[^\s@]*@)(https?:\/\/[^\s()]+):(\d+):(\d+)\)?$/);
    if (!match) continue;
    const frame = applicationFrame(match[1], Number(match[2]), Number(match[3]));
    if (frame) frames.push(frame);
    if (frames.length === 5) break;
  }
  if (frames.length === 0 && event?.filename) {
    const frame = applicationFrame(event.filename, event.lineno, event.colno);
    if (frame) frames.push(frame);
  }
  return frames;
}

export function reportBrowserException(error, mechanism, event) {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_POSTHOG_ERROR_TRACKING === "false"
    || window.location.origin !== SITE_URL || navigator.globalPrivacyControl || navigator.doNotTrack === "1"
    || error?.name === "AbortError") return;

  const frames = applicationFrames(error, event);
  if (frames.length === 0) return;
  const type = errorTypes.has(error?.name) ? error.name : "Error";
  const surface = telemetrySurface(window.location.pathname);
  const key = JSON.stringify([surface, type, frames[0]]);
  const now = Date.now();
  if (now - (recentlyReported.get(key) ?? -Infinity) < 60_000) return;
  if (recentlyReported.size >= 100) recentlyReported.delete(recentlyReported.keys().next().value);
  recentlyReported.set(key, now);

  const send = (context) => fetch(`${API_BASE_URL}/telemetry/exceptions`, {
    method: "POST",
    credentials: "omit",
    keepalive: true,
    referrerPolicy: "no-referrer",
    body: JSON.stringify({ surface, type, mechanism, frames, ...context }),
  }).catch(() => {});
  void journeyErrorContext().then(send, () => send({}));
}
