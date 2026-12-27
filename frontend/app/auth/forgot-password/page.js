"use client";

import { useState } from "react";
import Link from "next/link";
import { authApi } from "../../../lib/api";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import styles from "../../../components/shared/Workspace.module.css";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    setError("");
    setSending(true);
    try {
      const result = await authApi.forgotPassword({ email: email.trim() });
      setMessage(result.message);
    } catch (error) {
      setError(error.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <main className={`${styles.palette} ${styles.page}`}>
      <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack} mx-auto max-w-xl`}>
        <h1 className={styles.title}>Forgot your password?</h1>
        {message ? <p className={styles.notice} role="status">{message}</p> : (
          <>
            <p className={styles.muted}>Enter the email address you use to sign in to PeerSupport.</p>
            <form className={styles.stack} onSubmit={submit} aria-busy={sending}>
              <Field label="Email address" type="email" autoComplete="email" maxLength={254}
                value={email} onChange={event => setEmail(event.target.value)} required disabled={sending} />
              {error && <p className={styles.notice} data-tone="error" role="alert">{error}</p>}
              <div><button type="submit" className={styles.primary} disabled={sending}>
                {sending ? "Sending…" : "Send reset link"}
              </button></div>
            </form>
          </>
        )}
        <div><Link className={styles.secondary} href="/auth?mode=login">Back to sign in</Link></div>
      </section>
    </main>
  );
}
