const KEY = "peersupport:feedback-return";
const MAX_AGE_MS = 30 * 60_000;
const BOOKING_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

const pages = { MENTOR: "/mentor/bookings", MENTEE: "/mentee/sessions" };

export function rememberFeedbackLink(role, pathname) {
  if (pathname !== pages[role]) return;
  const bookingId = new URLSearchParams(window.location.search).get("feedback") || "";
  if (!BOOKING_ID.test(bookingId)) return;

  try {
    sessionStorage.setItem(KEY, JSON.stringify({ role, bookingId, createdAt: Date.now() }));
  } catch {
    // The feedback link can still be reopened after signing in.
  }
}

export function takeFeedbackLink(role) {
  try {
    const intent = JSON.parse(sessionStorage.getItem(KEY) || "null");
    sessionStorage.removeItem(KEY);
    const age = Date.now() - intent?.createdAt;
    if (intent?.role === role && pages[role] && age >= 0 && age < MAX_AGE_MS && BOOKING_ID.test(intent.bookingId)) {
      return `${pages[role]}?feedback=${encodeURIComponent(intent.bookingId)}`;
    }
  } catch {
    // Fall back to the workspace when storage is unavailable.
  }
  return null;
}
