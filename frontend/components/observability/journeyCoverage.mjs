const publicPages = new Set([
  "/", "/about", "/services", "/cat-mentorship", "/mba-mock-interviews", "/find-mentors", "/faq",
  "/resources", "/cat-mock-analysis", "/student-stories", "/privacy-policy", "/terms-of-service", "/refund-policy",
]);

const mentorPages = new Map([
  ["dashboard", "mentor_dashboard"], ["profile", "mentor_profile"], ["work-experience", "mentor_profile"],
  ["availability", "mentor_availability"], ["bookings", "mentor_bookings"], ["payments", "mentor_payouts"],
  ["analytics", "mentor_analytics"], ["mentees", "mentor_mentees"], ["wallet", "mentor_payouts"],
]);

const menteePages = new Map([
  ["dashboard", "mentee_dashboard"], ["profile", "mentee_profile"], ["sessions", "mentee_sessions"],
  ["find-mentors", "mentee_discovery"], ["book", "mentee_booking"], ["payments", "payment_return"],
  ["analytics", "mentee_analytics"], ["support", "mentee_support"],
]);

export function classifyJourney(pathname, role = null) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/resources/mba-transition-guide") {
    return { name: "public_discovery", replay: "always", replayPath: path };
  }
  if (publicPages.has(path) || /^\/resources\/[a-z0-9-]+$/.test(path)) {
    return { name: "public_discovery", replay: "always", replayPath: path };
  }

  const [, group, page, , action] = path.split("/");
  if (/^\/mentors\/[^/]+$/.test(path)) {
    return { name: "public_discovery", replay: "always", replayPath: "/mentors/profile" };
  }
  if (group === "mentees") return { name: "mentor_mentees", replay: "always", replayPath: "/mentees" };
  if (group === "auth") return { name: "authentication", replay: "always", replayPath: "/auth" };
  if (group === "meeting") return { name: "meeting", replay: "always", replayPath: "/meeting" };
  if (group === "onboarding") {
    return {
      name: role === "MENTOR" ? "mentor_onboarding" : role === "MENTEE" ? "mentee_onboarding" : "onboarding",
      replay: "always", replayPath: "/onboarding",
    };
  }

  const name = group === "mentor" ? mentorPages.get(page) : group === "mentee" ? menteePages.get(page) : null;
  if (!name) return { name: "other", replay: "always", replayPath: "/other" };
  const journey = { name: group === "mentee" && page === "find-mentors" && action === "book" ? "mentee_booking"
    : path === "/mentor/profile/availability" ? "mentor_availability" : name };

  // Only a fixed route label may reach PostHog for pages with profile and booking IDs.
  const bookingPath = /^\/mentee\/book\/[^/]+$/.test(path)
    || /^\/mentee\/find-mentors\/[^/]+\/book$/.test(path);
  const mentorPreview = /^\/mentee\/find-mentors\/[^/]+$/.test(path);
  const routeIsKnown = path === `/${group}/${page}` || path === "/mentor/profile/availability" || bookingPath || mentorPreview;
  if (!routeIsKnown) return { ...journey, replay: "always", replayPath: `/${group}/${page}` };
  const replayPath = bookingPath ? "/mentee/book" : mentorPreview ? "/mentee/find-mentors/profile" : path;
  return { ...journey, replay: "always", replayPath };
}

const requests = [
  [/^\/auth\/(?:login|register|select-role|accept-invitation)$/, ["authentication_submit"]],
  [/^\/mentors(?:\/[^/]+)?$/, ["mentor_search", "mentor_search"]],
  [/^\/mentees\/[^/]+$/, ["dashboard_load", "dashboard_load"]],
  [/^\/(?:auth\/update-profile|mentor-profile|mentee-profile)$/, ["profile_save", "profile_load"]],
  [/^\/mentor-profile\/search-visibility$/, ["profile_save"]],
  [/^\/upload(?:\/[^/]+)?$/, ["upload"]],
  [/^\/(?:v2\/mentor\/services|mentor-services)(?:\/[^/]+){0,2}$/, ["services_save", "services_load"]],
  [/^\/v2\/mentor\/availability(?:\/[^/]+){0,2}$/, ["availability_save", "availability_load"]],
  [/^\/(?:bookings\/mentors\/[^/]+\/available-slots|v2\/mentors\/[^/]+\/slots)$/, ["slots_load", "slots_load"]],
  [/^\/(?:v2\/)?bookings$/, ["booking_create", "sessions_load"]],
  [/^\/(?:v2\/)?bookings\/[^/]+\/reschedule$/, ["booking_reschedule"]],
  [/^\/(?:v2\/)?bookings\/[^/]+\/cancel$/, ["booking_cancel"]],
  [/^\/(?:v2\/)?bookings\/[^/]+$/, ["sessions_load", "sessions_load"]],
  [/^\/(?:mentee-bookings|mentor-bookings)\/(?:my-sessions|sessions)$/, ["sessions_load", "sessions_load"]],
  [/^\/(?:mentor-bookings\/(?:dashboard|mentees(?:\/[^/]+)?|analytics)|mentee-dashboard|mentee-analytics)$/, ["dashboard_load", "dashboard_load"]],
  [/^\/(?:payments\/checkout\/[^/]+(?:\/resume)?|payments\/verify|payments\/failure)$/, ["payment_check", "payment_check"]],
  [/^\/(?:wallet(?:\/transactions)?|payouts\/my|mentor-bookings\/earnings)$/, ["wallet_load", "wallet_load"]],
  [/^\/payouts$/, ["payout_request"]],
  [/^\/meetings\/[^/]+\/token$/, ["meeting_access", "meeting_access"]],
  [/^\/meetings\/[^/]+\/finish$/, ["meeting_finish"]],
  [/^\/feedback(?:\/[^/]+){1,2}$/, ["feedback_save", "feedback_load"]],
  [/^\/mentee-documents(?:\/[^/]+){0,3}$/, ["documents_save", "documents_load"]],
  [/^\/content\/support\/tickets(?:\/[^/]+){0,2}$/, ["support_save", "support_load"]],
];

export function classifyJourneyRequest(path, method) {
  const pathname = path.split("?", 1)[0];
  return requests.find(([pattern]) => pattern.test(pathname))?.[1][method === "GET" ? 1 : 0];
}
