"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "./Workspace.module.css";

// Pass a stable loader. Each retry or unmount invalidates the previous response.
export function useWorkspaceData(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!load) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    load({ signal }).then((data) => {
      if (!data) throw new Error("Missing workspace data");
      if (!signal.aborted) setResult({ data });
    }).catch((error) => {
      if (!signal.aborted) setResult({ error });
    });
    return () => controller.abort();
  }, [load, attempt]);

  const refresh = useCallback(() => {
    setAttempt(value => value + 1);
  }, []);

  function retry() {
    setResult(null);
    refresh();
  }

  return { ...result, loading: result === null, retry, refresh };
}

export function WorkspaceError({ error, name, retry }) {
  const expired = error.status === 401;
  return (
    <div role="alert" className={`${styles.notice} ${styles.actions}`}>
      <span>{expired ? "Please sign in again to continue." : error.name === "TimeoutError"
        ? `Your ${name} took too long to load.` : `We couldn’t load your ${name}.`}</span>
      {expired
        ? <a className={styles.primary} href="/auth?mode=login">Sign in</a>
        : <button type="button" className={styles.secondary} onClick={retry}>Try again</button>}
    </div>
  );
}
