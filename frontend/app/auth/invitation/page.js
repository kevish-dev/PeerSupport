"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { authApi } from "../../../lib/api";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import workspace from "../../../components/shared/Workspace.module.css";

export default function InvitationPage() {
  const [token, setToken] = useState(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    setToken(window.location.hash.slice(1));
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!token || saving) return;
    setError("");
    if (password !== confirm) {
      setError("Passwords must match.");
      return;
    }
    setSaving(true);
    try {
      await authApi.acceptInvitation({ token, password });
      window.history.replaceState(null, "", window.location.pathname);
      setComplete(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={`${workspace.palette} ${workspace.page}`}>
      <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack} mx-auto max-w-xl`}>
        <h1 className={workspace.title}>Set up your account</h1>
        {complete ? (
          <>
            <p role="status">Your password is set.</p>
            <div><Link className={workspace.primary} href="/auth?mode=login">Sign in</Link></div>
          </>
        ) : token === null ? <LoadingSkeleton kind="signin" label="Checking invitation" /> : token ? (
          <form className={workspace.stack} onSubmit={submit} aria-busy={saving}>
            <Field label="New password" hint="Use at least 12 characters." type="password" autoComplete="new-password"
              value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} required disabled={saving} />
            <Field label="Confirm password" type="password" autoComplete="new-password"
              value={confirm} onChange={(event) => setConfirm(event.target.value)} required disabled={saving} />
            {error && <p role="alert" className={workspace.notice} data-tone="error">{error}</p>}
            <div><button type="submit" className={workspace.primary} disabled={saving}>{saving ? "Setting password…" : "Set password"}</button></div>
          </form>
        ) : <p className={workspace.muted}>Open the invitation link sent to your email to continue.</p>}
      </section>
    </main>
  );
}
