"use client";

import { useEffect } from "react";
import { reportBrowserException } from "../components/observability/reportBrowserException";

import brand from "./landingTheme.module.css";
import workspace from "../components/shared/Workspace.module.css";
import styles from "../components/public/Public.module.css";

export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    reportBrowserException(error, "react_boundary");
  }, [error]);

  return (
    <main className={`${brand.theme} ${workspace.palette} bg-[var(--paper)] text-[var(--ink)]`}>
      <div className={`${workspace.page} ${styles.missing}`}>
        <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack} max-w-xl`}>
          <h1 className={workspace.title}>Something went wrong</h1>
          <p className={workspace.muted}>This page couldn’t finish loading.</p>
          <div><button type="button" onClick={reset} className={workspace.primary}>Try again</button></div>
        </section>
      </div>
    </main>
  );
}
