"use client";

import { useLayoutEffect, useRef } from "react";
import { API_BASE_URL } from "../../lib/apiBaseUrl";
import { SITE_URL } from "../../lib/seo";
import { classifyJourney } from "./journeyCoverage.mjs";
import { maskReplayText } from "./maskReplayText.mjs";
import { configureJourneyReplay } from "./journeyTelemetry";
import JourneyReplayConsent from "./JourneyReplayConsent";
import { readReplayPermission, REPLAY_PREFERENCE_EVENT, REPLAY_PREFERENCE_KEY } from "./replayPreference";

const ingestHosts = new Set(["https://us.i.posthog.com", "https://eu.i.posthog.com"]);
const errorRecordingMs = 60_000;

function currentJourney(role) {
  const { origin, pathname, search, hash } = window.location;
  if (origin !== SITE_URL || search || hash) return null;
  return classifyJourney(pathname, role);
}

function recordingOptions(privatePage, safeUrl, mayShowPublicCopy) {
  return {
    maskAllInputs: true,
    maskTextSelector: "*",
    maskTextFn: privatePage ? null : (text, element) => maskReplayText(text, mayShowPublicCopy() ? element : undefined),
    blockSelector: "form, iframe, video, audio, canvas, object, embed, [contenteditable], [data-replay-private]"
      + (privatePage ? ", img, picture, svg, table" : ""),
    ...(privatePage ? { maskAllElementAttributes: true } : {
      maskAttributeFn: (name, value) => {
        if (name === "href" || name === "src") return value.split(/[?#]/, 1)[0];
        if (name === "title" || name === "aria-label" || name === "alt" || name === "data-value") return "";
        return value;
      },
    }),
    slimDOMOptions: { script: true },
    captureCanvas: { enabled: false },
    recordCrossOriginIframes: false,
    captureJsonLd: false,
    recordHeaders: false,
    recordBody: false,
    maskCapturedNetworkRequestFn: (request) => {
      if (Object.keys(request).length !== 1 || !request.name) return null;
      try {
        const url = new URL(request.name, SITE_URL);
        return url.origin === SITE_URL && url.pathname === window.location.pathname ? { name: safeUrl } : null;
      } catch {
        return null;
      }
    },
  };
}

function initializeReplay(posthog, config, mayUpload) {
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
    before_send: (event) => event?.event === "$snapshot" && mayUpload() ? event : null,
  });
}

export default function JourneySessionReplay({ pathname, role }) {
  const recorder = useRef(null);
  const uploadAllowed = useRef(() => false);

  useLayoutEffect(() => {
    if (process.env.NODE_ENV !== "production" || !pathname || window.location.origin !== SITE_URL) return;
    let pending;
    let setup;
    let timer;
    let recording = false;
    let configured = false;

    const eligible = () => {
      const journey = window.location.pathname === pathname && currentJourney(role);
      return journey?.replay && readReplayPermission() ? journey : null;
    };

    const stop = () => {
      pending?.abort();
      pending = undefined;
      recording = false;
      configured = false;
      clearTimeout(timer);
      timer = undefined;
      recorder.current?.stopSessionRecording();
    };

    uploadAllowed.current = () => recording && Boolean(eligible());

    function start(onError) {
      const journey = eligible();
      const instance = recorder.current;
      if (!journey || !instance || (journey.replay === "on_error" && !onError)) return {};
      if (!recording) {
        recording = true;
        instance.startSessionRecording();
        if (journey.replay === "on_error") timer = setTimeout(stop, errorRecordingMs);
      }
      return { replaySessionId: instance.get_session_id(), replayDistinctId: instance.get_distinct_id() };
    }

    function prepareRecording() {
      const journey = eligible();
      if (!journey) {
        stop();
        return;
      }
      if (pending || configured) return setup;
      const request = new AbortController();
      pending = request;
      setup = configureRecorder(journey, request);
      return setup;
    }

    async function configureRecorder(journey, request) {
      try {
        if (!recorder.current) {
          const response = await fetch(`${API_BASE_URL}/telemetry/replay-config`, {
            credentials: "omit", cache: "no-store",
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
          });
          if (!response.ok) return;
          const config = await response.json();
          if (!/^phc_[a-zA-Z0-9_-]+$/.test(config.projectToken) || !ingestHosts.has(config.apiHost)) return;
          const { default: posthog } = await import("posthog-js");
          if (request.signal.aborted || !eligible()) return;
          recorder.current = initializeReplay(posthog, config, () => uploadAllowed.current());
        }
        const safeUrl = new URL(journey.replayPath, SITE_URL).href;
        recorder.current.set_config({
          get_current_url: () => safeUrl,
          session_recording: recordingOptions(journey.replay === "on_error" || journey.strictMasking,
            safeUrl, () => Boolean(eligible())),
        });
        configured = true;
        if (journey.replay === "public") start(false);
      } catch {
        // Optional recording cannot interrupt the underlying user flow.
      } finally {
        if (pending === request) pending = undefined;
      }
    }

    configureJourneyReplay(async (errorPath, errorRole) => {
      if (errorPath !== pathname || errorRole !== role || !eligible()) return {};
      if (!configured) {
        let waitTimer;
        try {
          await Promise.race([
            prepareRecording(),
            new Promise((resolve) => { waitTimer = setTimeout(resolve, 1500); }),
          ]);
        } finally {
          clearTimeout(waitTimer);
        }
      }
      return configured ? start(true) : {};
    });
    const onStorage = (event) => {
      if (event.key === REPLAY_PREFERENCE_KEY || event.key === null) void prepareRecording();
    };
    void prepareRecording();
    window.addEventListener(REPLAY_PREFERENCE_EVENT, prepareRecording);
    window.addEventListener("storage", onStorage);
    window.addEventListener("hashchange", prepareRecording);
    return () => {
      configureJourneyReplay(undefined);
      stop();
      uploadAllowed.current = () => false;
      window.removeEventListener(REPLAY_PREFERENCE_EVENT, prepareRecording);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("hashchange", prepareRecording);
    };
  }, [pathname, role]);

  const journey = pathname && classifyJourney(pathname, role);
  return <JourneyReplayConsent visibleOnPage={process.env.NODE_ENV === "production" && Boolean(journey?.replay)} />;
}
