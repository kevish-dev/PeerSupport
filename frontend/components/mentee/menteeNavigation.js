import { isStaff, staffHome } from "../../lib/staffRoles";

export const MENTEE_NAV_ITEMS = [
  { label: "Dashboard", href: "/mentee/dashboard" },
  { label: "My Sessions", href: "/mentee/sessions" },
  { label: "Analytics", href: "/mentee/analytics" },
  { label: "Explore Mentors", href: "/mentee/find-mentors" },
  { label: "Profile", href: "/mentee/profile" },
  { label: "Support", href: "/mentee/support" },
];

export const normalizeMenteePath = (path) => {
  if (!path) {
    return "/mentee";
  }

  const normalized = path.endsWith("/") ? path.slice(0, -1) : path;
  return normalized || "/mentee";
};

export const getWorkspaceRouteByRole = (role) => {
  if (role === "MENTOR") {
    return "/mentor/dashboard";
  }

  if (role === "MENTEE") {
    return "/mentee/dashboard";
  }

  if (isStaff(role)) {
    return staffHome(role);
  }

  return "/auth?mode=login";
};
