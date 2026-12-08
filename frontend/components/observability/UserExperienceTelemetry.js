"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { API_BASE_URL, API_TRANSPORT_FAILURE_EVENT } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import NavigationTelemetry from "./NavigationTelemetry";
import JourneySessionReplay from "./JourneySessionReplay";
import { setJourneyScreen } from "./journeyTelemetry";
import { getSurface, telemetrySurface } from "./telemetrySurface";
import { reportBrowserException } from "./reportBrowserException";

const vitalNames = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);

function WebVitals() {
  const documentContext = useRef(null);
  useEffect(() => {
    documentContext.current = {
      surface: telemetrySurface(window.location.pathname),
      device: window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop",
    };
  }, []);

  const report = useCallback(({ name, value }) => {
    if (!documentContext.current || !vitalNames.has(name) || !Number.isFinite(value)) return;
    void fetch(`${API_BASE_URL}/telemetry/web-vitals`, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({ ...documentContext.current, metric: name, value }),
    }).catch(() => {});
  }, []);

  useReportWebVitals(report);
  return null;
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

  useLayoutEffect(() => {
    if (pathname) setJourneyScreen(pathname, role);
  }, [pathname, role]);

  useEffect(() => {
    const onError = (event) => reportBrowserException(event.error, "window_error", event);
    const onRejection = (event) => reportBrowserException(event.reason, "unhandled_rejection");
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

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

  return (
    <>
      {process.env.NEXT_PUBLIC_POSTHOG_WEB_VITALS === "true" && <WebVitals />}
      {process.env.NEXT_PUBLIC_POSTHOG_WEB_ANALYTICS !== "false" && <NavigationTelemetry pathname={pathname} />}
      {process.env.NEXT_PUBLIC_POSTHOG_SESSION_REPLAY !== "false" && <JourneySessionReplay pathname={pathname} role={role} />}
    </>
  );
}
