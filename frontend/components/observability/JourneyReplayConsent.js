"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
    <aside aria-label="Optional session replay"
      className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-800 shadow-lg sm:inset-x-auto sm:right-4">
      <p className="font-semibold">Help us diagnose problems</p>
      <p className="mt-1">Allow recordings that show public site content and short, masked clips after errors on selected account screens. Form entries stay hidden.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setError(!setReplayPermission(true))}
          className="rounded-md bg-[#5061E4] px-3 py-2 font-semibold text-white">Allow replay</button>
        <button type="button" onClick={() => setError(!setReplayPermission(false))}
          className="rounded-md border border-gray-300 px-3 py-2 font-semibold">Decline</button>
        <Link href="/cookie-policy#replay-preference" className="px-1 text-indigo-700 underline">Privacy settings</Link>
      </div>
      {error && <p role="status" className="mt-2">Your browser blocked saving this preference.</p>}
    </aside>
  );
}
