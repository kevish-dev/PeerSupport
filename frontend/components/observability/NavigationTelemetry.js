"use client";

import { useEffect, useRef } from "react";
import { API_BASE_URL } from "../../lib/api";
import { PUBLIC_ROUTES, SITE_URL } from "../../lib/seo";
import { editorialCollections } from "../../lib/editorialGuides";

const publicPaths = new Set([...PUBLIC_ROUTES, ...Object.values(editorialCollections).map(({ path }) => path)]);
const idleTimeout = 30 * 60 * 1000;
const sessionLifetime = 24 * 60 * 60 * 1000;

function publicPath(pathname) {
  const path = pathname?.replace(/\/+$/, "") || "/";
  if (publicPaths.has(path)) return path;
  if (/^\/resources\/[^/]+$/.test(path)) return "/resources/:article";
  if (/^\/mentors\/[^/]+$/.test(path)) return "/mentors/:mentor";
  return null;
}

function startSession(now) {
  const timestamp = now.toString(16).padStart(12, "0");
  const random = window.crypto.randomUUID();
  const id = `${timestamp.slice(0, 8)}-${timestamp.slice(8)}-7${random.slice(15)}`;
  return { id, startedAt: now, lastActiveAt: now };
}

function sendNavigation(properties) {
  return fetch(`${API_BASE_URL}/telemetry/navigation`, {
    method: "POST",
    credentials: "omit",
    keepalive: true,
    referrerPolicy: "no-referrer",
    body: JSON.stringify(properties),
  });
}

function report(properties, context) {
  void sendNavigation({ ...properties, ...context }).then((response) => {
    // Frontend and API releases can overlap while the older validator is still serving requests.
    if (response.status === 400 && context) return sendNavigation(properties);
  }).catch(() => {});
}

function entryReferrerDomain() {
  try {
    const referrer = new URL(document.referrer);
    const siteHost = window.location.hostname;
    if (["https:", "http:"].includes(referrer.protocol)
      && /\.[a-z][a-z0-9-]*$/i.test(referrer.hostname)
      && referrer.hostname !== siteHost && !referrer.hostname.endsWith(`.${siteHost}`)) {
      return referrer.hostname;
    }
  } catch {
    // Direct visits and unavailable referrers do not have a source domain.
  }
}

function currentUtmSource() {
  const [source, duplicate] = new URLSearchParams(window.location.search).getAll("utm_source");
  const label = source?.trim().toLowerCase();
  if (duplicate === undefined && label && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(label)) return label;
}

export default function NavigationTelemetry({ pathname }) {
  const session = useRef(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !pathname || window.location.origin !== SITE_URL || !window.crypto?.randomUUID
      || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;

    const path = publicPath(pathname);
    if (!path) return;

    let visit;
    let frame;

    function measureScroll() {
      frame = undefined;
      if (!visit) return;
      const root = document.scrollingElement || document.documentElement;
      const height = Math.max(root.scrollHeight, root.clientHeight, 1);
      const offset = Math.max(0, root.scrollTop);
      const scrollable = height - root.clientHeight;
      visit.scrollDepth = Math.max(visit.scrollDepth, scrollable > 0 ? Math.min(1, offset / scrollable) : 0);
      visit.contentSeen = Math.max(visit.contentSeen, Math.min(1, (offset + root.clientHeight) / height));
    }

    function onScroll() {
      frame ??= window.requestAnimationFrame(measureScroll);
    }

    function startVisit() {
      if (visit) return;
      const now = Date.now();
      const activeSession = session.current;
      if (!activeSession || now - activeSession.lastActiveAt >= idleTimeout || now - activeSession.startedAt >= sessionLifetime) {
        session.current = startSession(now);
      }
      session.current.lastActiveAt = now;
      const fields = { path, sessionId: session.current.id, pageviewId: window.crypto.randomUUID() };
      visit = { fields, startedAt: performance.now(), scrollDepth: 0, contentSeen: 0 };
      measureScroll();
      report({ event: "$pageview", ...fields }, {
        device: window.matchMedia("(max-width: 767px)").matches ? "Mobile" : "Desktop",
        referrerDomain: entryReferrerDomain(),
        utmSource: currentUtmSource(),
      });
    }

    function endVisit() {
      if (!visit) return;
      const { fields, startedAt, scrollDepth, contentSeen } = visit;
      visit = null;
      report({
        event: "$pageleave", ...fields, scrollDepth, contentSeen,
        durationSeconds: Math.min(sessionLifetime, performance.now() - startedAt) / 1000,
      });
    }

    function onPageShow(event) {
      if (event.persisted) startVisit();
    }

    startVisit();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", endVisit);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", endVisit);
      window.removeEventListener("pageshow", onPageShow);
      endVisit();
    };
  }, [pathname]);

  return null;
}
