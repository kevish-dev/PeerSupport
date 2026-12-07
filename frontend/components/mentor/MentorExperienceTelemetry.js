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

function getSurface(path) {
  const [, group, page, detail] = path.split("/");
  if (group === "onboarding") return "onboarding";
  if (group === "meeting") return "meeting";
  if (group !== "mentor") return null;
  if (page === "profile" && detail === "availability") return "availability";
  return mentorSurfaces.get(page) || "dashboard";
}

function errorType(error, fallback) {
  if (error?.name === "TypeError") return "type_error";
  if (error?.name === "ReferenceError") return "reference_error";
  return fallback;
}

export default function MentorExperienceTelemetry() {
  const pathname = usePathname();
  const isMentor = useAuthStore((state) => state.hasCheckedSession && state.user?.role === "MENTOR");
  const surface = isMentor && pathname ? getSurface(pathname) : null;

  useEffect(() => {
    if (!surface) return;
    const lastReported = new Map();

    const report = (type) => {
      const now = Date.now();
      if (now - (lastReported.get(type) ?? -Infinity) < 60_000) return;
      lastReported.set(type, now);

      void fetch(`${API_BASE_URL}/mentor-profile/diagnostics`, {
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
  }, [surface]);

  return null;
}
