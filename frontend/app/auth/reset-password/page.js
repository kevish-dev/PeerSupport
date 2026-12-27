"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authApi } from "../../../lib/api";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import styles from "../../../components/shared/Workspace.module.css";

export default function ResetPasswordPage() {
  const token = useRef("");
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const { hash, pathname, search } = window.location;
    if (hash) {
      const value = hash.slice(1);
      if (/^[A-Za-z0-9_-]{43}$/.test(value)) token.current = value;
      window.history.replaceState(window.history.state, "", pathname + search);
    }
    setReady(true);
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!token.current || saving) return;
    if (password !== confirmation) {
      setError("Passwords must match.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await authApi.resetPassword({ token: token.current, password });
      token.current = "";
      setPassword("");
      setConfirmation("");
      setComplete(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={`${styles.palette} ${styles.page}`}>
      <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack} mx-auto max-w-xl`}>
        <h1 className={styles.title}>Reset your password</h1>
        {!ready ? <LoadingSkeleton kind="signin" label="Loading password reset" /> : complete ? (
          <>
            <p role="status">Your password has been reset. Sign in with your new password.</p>
            <div><Link className={styles.primary} href="/auth?mode=login">Sign in</Link></div>
          </>
        ) : (
          <>
            {token.current ? (
              <form className={styles.stack} onSubmit={submit} aria-busy={saving}>
                <Field label="New password" hint="Use at least 12 characters." type="password" autoComplete="new-password"
                  value={password} onChange={event => setPassword(event.target.value)} minLength={12} required disabled={saving} />
                <Field label="Confirm password" type="password" autoComplete="new-password"
                  value={confirmation} onChange={event => setConfirmation(event.target.value)} required disabled={saving} />
                {error && <p className={styles.notice} data-tone="error" role="alert">{error}</p>}
                <div><button type="submit" className={styles.primary} disabled={saving}>
                  {saving ? "Resetting…" : "Reset password"}
                </button></div>
              </form>
            ) : <p className={styles.muted}>Open the reset link from your email or request a new one.</p>}
            <div><Link className={styles.secondary} href="/auth/forgot-password">Request a new reset link</Link></div>
          </>
        )}
      </section>
    </main>
  );
}
