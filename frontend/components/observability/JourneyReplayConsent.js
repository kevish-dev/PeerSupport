"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import brand from "../../app/landingTheme.module.css";
import workspace from "../shared/Workspace.module.css";
import {
  REPLAY_PREFERENCE_EVENT, REPLAY_PREFERENCE_KEY, setReplayPermission, shouldAskForReplay,
} from "./replayPreference";

export default function JourneyReplayConsent({ visibleOnPage }) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const update = () => setShow(visibleOnPage && shouldAskForReplay());
    const onStorage = (event) => {
      if (event.key === REPLAY_PREFERENCE_KEY || event.key === null) update();
    };
    update();
    window.addEventListener(REPLAY_PREFERENCE_EVENT, update);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(REPLAY_PREFERENCE_EVENT, update);
      window.removeEventListener("storage", onStorage);
    };
  }, [visibleOnPage]);

  if (!show) return null;

  return (
    <aside aria-labelledby="journey-replay-consent-title"
      className={`${brand.theme} ${workspace.palette} ${workspace.panelPadding} fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto max-h-[calc(100dvh-2rem)] max-w-md overflow-auto border border-[var(--rule)] border-t-[3px] border-t-[var(--accent)] bg-[var(--paper)] text-sm text-[var(--ink)] shadow-lg sm:inset-x-auto sm:right-4`}>
      <h2 id="journey-replay-consent-title" className={workspace.sectionTitle}>Help us diagnose problems</h2>
      <p className={`${workspace.muted} mt-2 leading-relaxed`}>Allow recordings that show public site content and short, masked clips after errors on selected account screens. Form entries stay hidden.</p>
      <div className={`${workspace.actions} mt-4`}>
        <button type="button" onClick={() => setError(!setReplayPermission(true))}
          className={workspace.primary}>Allow replay</button>
        <button type="button" onClick={() => setError(!setReplayPermission(false))}
          className={workspace.secondary}>Decline</button>
      </div>
      <Link href="/cookie-policy#replay-preference" className="mt-3 inline-block font-semibold text-[var(--accent)] underline underline-offset-4">Privacy settings</Link>
      {error && <p role="status" className={`${workspace.notice} mt-3 mb-0`} data-tone="error">Your browser blocked saving this preference.</p>}
    </aside>
  );
}
