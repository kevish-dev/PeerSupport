"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { API_BASE_URL, API_TRANSPORT_FAILURE_EVENT } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";

const mentorSurfaces = new Map([
  ["dashboard", "dashboard"], ["profile", "profile"], ["work-experience", "profile"],
  ["analytics", "analytics"], ["bookings", "bookings"], ["availability", "availability"],
  ["mentees", "mentees"], ["payments", "wallet"], ["wallet", "wallet"],
]);
const menteeSurfaces = new Map([
  ["dashboard", "dashboard"], ["profile", "profile"], ["analytics", "analytics"], ["book", "checkout"],
  ["find-mentors", "discovery"], ["payments", "checkout"], ["sessions", "bookings"], ["support", "support"],
]);

function getSurface(path, audience) {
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

function errorType(error, fallback) {
  if (error?.name === "TypeError") return "type_error";
  if (error?.name === "ReferenceError") return "reference_error";
  return fallback;
}

export default function UserExperienceTelemetry() {
  const pathname = usePathname();
  const role = useAuthStore((state) => state.hasCheckedSession ? state.user?.role : null);
  const audience = role === "MENTOR" ? "mentor" : role === "MENTEE" ? "mentee" : null;
  const surface = audience && pathname ? getSurface(pathname, audience) : null;

  useEffect(() => {
    if (!surface) return;
    const lastReported = new Map();

    const report = (type) => {
      const now = Date.now();
      if (now - (lastReported.get(type) ?? -Infinity) < 60_000) return;
      lastReported.set(type, now);

      void fetch(`${API_BASE_URL}/${audience}-profile/diagnostics`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({ surface, error_type: type }),
      }).catch(() => {});
    };

    const onError = (event) => report(errorType(event.error, "runtime_error"));
    const onRejection = (event) => {
      if (event.reason?.name !== "AbortError") report(errorType(event.reason, "unhandled_rejection"));
    };
    const onTransportFailure = (event) => {
      if (["network_error", "invalid_response"].includes(event.detail)) report(event.detail);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener(API_TRANSPORT_FAILURE_EVENT, onTransportFailure);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener(API_TRANSPORT_FAILURE_EVENT, onTransportFailure);
    };
  }, [audience, surface]);

  return null;
}
