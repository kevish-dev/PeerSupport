"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import brand from "../../app/landingTheme.module.css";
import workspace from "../shared/Workspace.module.css";
import styles from "./JourneyReplayConsent.module.css";
import {
  REPLAY_PREFERENCE_EVENT, REPLAY_PREFERENCE_KEY, setReplayPermission, shouldAskForReplay,
} from "./replayPreference";

export default function JourneyReplayConsent({ visibleOnPage }) {
  const pathname = usePathname();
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
    <aside aria-label="Cookie preferences" className={`${brand.theme} ${workspace.palette} ${styles.banner}`}>
      <p>Cookies and optional session replay help us enhance your experience and improve our website.</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => setError(!setReplayPermission(true))}
          className={workspace.primary}>Accept</button>
        <button type="button" onClick={() => setError(!setReplayPermission(false))}
          className={workspace.secondary}>Decline</button>
        <Link href="/cookie-policy#replay-preference" scroll={pathname === "/cookie-policy"} className={styles.more}>Cookie settings</Link>
      </div>
      {error && <p role="status" className={styles.error}>Your browser blocked saving this preference.</p>}
    </aside>
  );
}
