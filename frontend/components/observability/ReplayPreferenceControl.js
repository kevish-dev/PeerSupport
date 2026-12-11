"use client";

import { useEffect, useState } from "react";
import { readReplayPermission, replayBlockedByBrowser, setReplayPermission } from "./replayPreference";
import workspace from "../shared/Workspace.module.css";

export default function ReplayPreferenceControl() {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setBlocked(replayBlockedByBrowser());
    setEnabled(readReplayPermission());
    setReady(true);
  }, []);

  function changePreference(event) {
    const allowed = event.target.checked;
    const saved = setReplayPermission(allowed);
    if (saved) setEnabled(allowed);
    setError(!saved);
  }

  return (
    <div id="replay-preference" className={`${workspace.panel} ${workspace.panelPadding} scroll-mt-20`}>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" checked={enabled} disabled={!ready || blocked} onChange={changePreference}
          className="size-4 shrink-0 accent-[var(--accent)]" aria-describedby="replay-explanation" />
        Allow optional session replay
      </label>
      <p id="replay-explanation" className={`${workspace.muted} mt-2`}>Share recordings that show public site content and short, masked clips after errors on selected account screens. Form entries stay hidden. You can switch this off at any time.</p>
      {blocked && <p className="mt-2">Your browser’s privacy preference keeps replay off.</p>}
      {error && <p role="status" className="mt-2">Your browser blocked saving this preference.</p>}
    </div>
  );
}
