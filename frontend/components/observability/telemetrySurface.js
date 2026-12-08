const mentorSurfaces = new Map([
  ["dashboard", "dashboard"], ["profile", "profile"], ["work-experience", "profile"],
  ["analytics", "analytics"], ["bookings", "bookings"], ["availability", "availability"],
  ["mentees", "mentees"], ["payments", "wallet"], ["wallet", "wallet"],
]);
const menteeSurfaces = new Map([
  ["dashboard", "dashboard"], ["profile", "profile"], ["analytics", "analytics"], ["book", "checkout"],
  ["find-mentors", "discovery"], ["payments", "checkout"], ["sessions", "bookings"], ["support", "support"],
]);

export function getSurface(path, audience) {
  const [, group, page, detail, action] = path.split("/");
  if (group === "onboarding") return "onboarding";
  if (group === "meeting") return "meeting";
  if (audience === "mentee" && ["find-mentors", "mentors"].includes(group)) return "discovery";
  if (group !== audience) return null;
  if (audience === "mentee") {
    if (page === "find-mentors" && action === "book") return "checkout";
    return menteeSurfaces.get(page) || "dashboard";
  }
  if (page === "profile" && detail === "availability") return "availability";
  return mentorSurfaces.get(page) || "dashboard";
}

const discoveryPages = new Set(["find-mentors", "mentors", "explore-mentor", "cat-mentorship", "mba-mock-interviews"]);

export function telemetrySurface(path) {
  const [, group] = path.split("/");
  if (!group) return "landing";
  if (discoveryPages.has(group)) return "discovery";
  if (group === "resources" || group === "cat-mock-analysis") return "article";
  if (group === "mentee") return getSurface(path, "mentee") === "checkout" ? "checkout" : "mentee";
  if (["auth", "onboarding", "mentor", "meeting", "admin"].includes(group)) return group;
  return "other";
}
