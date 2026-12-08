"use client";

import { useLayoutEffect, useRef } from "react";
import { API_BASE_URL } from "../../lib/api";
import { SITE_URL } from "../../lib/seo";
import { readReplayPermission, REPLAY_PREFERENCE_EVENT, REPLAY_PREFERENCE_KEY } from "./replayPreference";

const replayPaths = new Set(["/", "/about", "/cat-mentorship", "/mba-mock-interviews", "/resources"]);
const ingestHosts = new Set(["https://us.i.posthog.com", "https://eu.i.posthog.com"]);

function eligible() {
  return window.location.origin === SITE_URL
    && replayPaths.has(window.location.pathname)
    && !window.location.search && !window.location.hash
    && readReplayPermission();
}

function initializeReplay(posthog, config) {
  return posthog.init(config.projectToken, {
    api_host: config.apiHost,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_performance: false,
    disable_surveys: true,
    disable_web_experiments: true,
    advanced_disable_feature_flags: true,
    disable_capture_url_hashes: true,
    disable_session_recording: true,
    enable_recording_console_log: false,
    persistence: "memory",
    person_profiles: "never",
    save_referrer: false,
    store_google: false,
    respect_dnt: true,
    ip: false,
    before_send: (event) => event?.event === "$snapshot" && eligible() ? event : null,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "*",
      blockSelector: "form, iframe, video, canvas, [contenteditable], [data-replay-private]",
      slimDOMOptions: { script: true },
      maskAttributeFn: (name, value) => {
        if (name === "href" || name === "src") return value.split(/[?#]/, 1)[0];
        if (name === "title" || name === "aria-label" || name === "alt" || name === "data-value") return "";
        return value;
      },
      captureCanvas: { enabled: false },
      recordCrossOriginIframes: false,
      captureJsonLd: false,
      recordHeaders: false,
      recordBody: false,
      maskCapturedNetworkRequestFn: (request) => {
        if (Object.keys(request).length !== 1 || !request.name) return null;
        try {
          const url = new URL(request.name, SITE_URL);
          return url.origin === SITE_URL && replayPaths.has(url.pathname)
            ? { name: new URL(url.pathname, SITE_URL).href }
            : null;
        } catch {
          return null;
        }
      },
    },
  });
}

export default function PublicSessionReplay({ pathname }) {
  const recorder = useRef(null);

  useLayoutEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    let pending;

    async function updateRecording() {
      if (!eligible()) {
        pending?.abort();
        pending = undefined;
        recorder.current?.stopSessionRecording();
        return;
      }
      if (recorder.current) {
        recorder.current.startSessionRecording();
        return;
      }
      if (pending) return;

      const request = new AbortController();
      pending = request;
      try {
        const response = await fetch(`${API_BASE_URL}/telemetry/replay-config`, {
          credentials: "omit", cache: "no-store",
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
        });
        if (!response.ok) return;
        const config = await response.json();
        if (!/^phc_[a-zA-Z0-9_-]+$/.test(config.projectToken) || !ingestHosts.has(config.apiHost)) return;
        const { default: posthog } = await import("posthog-js");
        if (request.signal.aborted || !eligible()) return;
        recorder.current = initializeReplay(posthog, config);
        recorder.current?.startSessionRecording();
      } catch {
        // Optional instrumentation must never interrupt a visit.
      } finally {
        if (pending === request) pending = undefined;
      }
    }

    const onStorage = (event) => {
      if (event.key === REPLAY_PREFERENCE_KEY || event.key === null) void updateRecording();
    };
    void updateRecording();
    window.addEventListener(REPLAY_PREFERENCE_EVENT, updateRecording);
    window.addEventListener("storage", onStorage);
    window.addEventListener("hashchange", updateRecording);
    return () => {
      pending?.abort();
      recorder.current?.stopSessionRecording();
      window.removeEventListener(REPLAY_PREFERENCE_EVENT, updateRecording);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("hashchange", updateRecording);
    };
  }, [pathname]);

  return null;
}
