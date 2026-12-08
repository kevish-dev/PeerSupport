"use client";

import { useEffect, useState } from "react";
import { readReplayPermission, replayBlockedByBrowser, setReplayPermission } from "./replayPreference";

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
    <div id="replay-preference" className="scroll-mt-20 rounded-lg border border-gray-200 p-4">
      <label className="flex items-center gap-3 font-semibold text-gray-900">
        <input type="checkbox" checked={enabled} disabled={!ready || blocked} onChange={changePreference}
          className="h-4 w-4 accent-indigo-700" aria-describedby="replay-explanation" />
        Allow optional session replay
      </label>
      <p id="replay-explanation" className="mt-2">Share a masked recording of clicks, scrolling and layout on selected public pages with PostHog to help diagnose usability issues. You can switch this off at any time.</p>
      {blocked && <p className="mt-2">Your browser’s privacy preference keeps replay off.</p>}
      {error && <p role="status" className="mt-2">Your browser blocked saving this preference.</p>}
    </div>
  );
}
