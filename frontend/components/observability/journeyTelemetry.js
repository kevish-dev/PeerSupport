import { API_BASE_URL } from "../../lib/apiBaseUrl";
import { SITE_URL } from "../../lib/seo";
import { classifyJourney, classifyJourneyRequest } from "./journeyCoverage.mjs";
import { replayBlockedByBrowser } from "./replayPreference";

const maxSteps = 8;
const stepLifetime = 60_000;
let screen = null;
let steps = [];
let replayOnError;
let lastFailure;
let visit;

export function configureJourneyReplay(start) {
  replayOnError = start;
}

export function setJourneyScreen(pathname, role) {
  if (screen?.pathname === pathname && screen.role === role) return;
  const previous = screen;
  screen = { pathname, role, journey: classifyJourney(pathname, role) };
  const name = screen.journey?.name;
  const resolvedRole = previous?.pathname === pathname && previous.journey?.name === name && !previous.role && role;
  const requiresRole = name?.startsWith("mentor_") || name?.startsWith("mentee_");
  if (resolvedRole && !requiresRole) return;
  if (!resolvedRole) {
    steps = [];
    lastFailure = null;
  }
  const roleMatches = !requiresRole || name.startsWith(`${role?.toLowerCase()}_`);
  if (name && roleMatches && name !== "public_discovery" && name !== "onboarding" && mayReport()) {
    recordAction(screen, "screen_entered", "success");
  }
}

function mayReport() {
  return process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_POSTHOG_ERROR_TRACKING !== "false"
    && typeof window !== "undefined" && window.location.origin === SITE_URL && !replayBlockedByBrowser();
}

function currentScreen() {
  if (screen?.pathname !== window.location.pathname) setJourneyScreen(window.location.pathname, screen?.role);
  return screen;
}

function telemetryVisitId() {
  const now = Date.now();
  if (typeof window.crypto?.randomUUID !== "function") return undefined;
  if (!visit || now - visit.lastSeen >= 30 * 60_000) visit = { id: window.crypto.randomUUID() };
  visit.lastSeen = now;
  return visit.id;
}

export async function journeyErrorContext(startReplay = true) {
  const current = currentScreen();
  if (!current.journey) return {};
  const now = Date.now();
  const recent = steps.filter(({ time }) => now - time <= stepLifetime)
    .map(({ action, outcome, time }) => ({ action, outcome, ageMs: now - time }));
  const replay = startReplay ? await replayOnError?.(current.pathname, current.role) : null;
  return { journey: current.journey.name, journeyVisitId: telemetryVisitId(), steps: recent, ...replay };
}

function sendAction(body) {
  void fetch(`${API_BASE_URL}/telemetry/journey`, {
    method: "POST", credentials: "omit", keepalive: true, referrerPolicy: "no-referrer",
    body: JSON.stringify(body),
  }).catch(() => {});
}

function recordAction(current, action, outcome, { elapsedMs, status, requestId } = {}) {
  if (!current.journey || current !== currentScreen()) return;
  const time = Date.now();
  steps = [...steps.slice(1 - maxSteps), { action, outcome, time }];

  if (outcome !== "success") {
    const key = `${action}:${outcome}:${status ?? ""}`;
    if (lastFailure?.key === key && time - lastFailure.time < 3000) return;
    lastFailure = { key, time };
  }

  const properties = {
    journey: current.journey.name, journeyVisitId: telemetryVisitId(), action, outcome, elapsedMs, status,
    ...(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestId || "") && { requestId }),
  };
  if (outcome === "success") sendAction(properties);
  else void journeyErrorContext(outcome !== "blocked").then(
    (context) => sendAction({ ...properties, ...context }),
    () => sendAction(properties),
  );
}

export function observeJourneyRequest(path, method) {
  if (!mayReport()) return null;
  const current = currentScreen();
  const action = current.journey && classifyJourneyRequest(path, method);
  if (!action) return null;
  const started = performance.now();
  return (outcome, response, payload) => {
    if (payload?.code === "MAINTENANCE_READ_ONLY") outcome = "blocked";
    // The onboarding wizard uses missing profiles to decide whether to show setup.
    if (action === "profile_load" && response?.status === 404 && window.location.pathname === "/onboarding") return;
    // Routine authentication challenges are already explained by the sign-in UI.
    if (response?.status === 401 && action !== "authentication_submit") return;
    const elapsedMs = Math.min(300_000, Math.round(performance.now() - started));
    if (outcome === "success" && method === "GET" && !["slots_load", "mentor_search", "meeting_access"].includes(action)) {
      if (current === currentScreen()) steps = [...steps.slice(1 - maxSteps), { action, outcome, time: Date.now() }];
      return;
    }
    recordAction(current, action, outcome, {
      elapsedMs, status: response?.status, requestId: response?.headers.get("X-Request-Id"),
    });
  };
}

export function reportJourneyAction(action, outcome) {
  if (mayReport()) recordAction(currentScreen(), action, outcome);
}
