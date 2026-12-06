"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authApi } from "../../../lib/api";
import { Button, Field, Input } from "../../../components/ui/kit";

export default function InvitationPage() {
  const [token, setToken] = useState("");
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
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-bold">Set up your PeerSupport account</h1>
      {complete ? (
        <p className="mt-4">Your password is set. <Link className="underline" href="/auth?mode=login">Sign in</Link>.</p>
      ) : token ? (
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <Field label="New password" hint="Use at least 12 characters." required>
            <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={12} required />
          </Field>
          <Field label="Confirm password" required>
            <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </Field>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <Button type="submit" loading={saving}>Set password</Button>
        </form>
      ) : <p className="mt-4">Open the invitation link sent to your email to continue.</p>}
    </main>
  );
}
