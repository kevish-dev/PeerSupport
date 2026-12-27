"use client";

import { useState } from "react";
import { authApi } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import { OnboardingField as Field } from "../onboarding/OnboardingFlow";
import styles from "../shared/Workspace.module.css";

export default function ChangePasswordPanel() {
  const provider = useAuthStore(state => state.user?.provider);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);

  if (provider !== "LOCAL") return null;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setChanged(false);
    setError("");
    if (newPassword !== confirmation) {
      setError("Passwords must match.");
      return;
    }
    setSaving(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setChanged(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack} mt-4`} aria-labelledby="change-password-heading">
      <h2 id="change-password-heading" className={styles.sectionTitle}>Change password</h2>
      <form className={`${styles.stack} max-w-md`} onSubmit={submit} aria-busy={saving}>
        <Field label="Current password" type="password" autoComplete="current-password"
          value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required disabled={saving} />
        <Field label="New password" hint="Use at least 12 characters." type="password" autoComplete="new-password"
          value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={12} required disabled={saving} />
        <Field label="Confirm new password" type="password" autoComplete="new-password"
          value={confirmation} onChange={event => setConfirmation(event.target.value)} required disabled={saving} />
        {error && <p className={styles.notice} data-tone="error" role="alert">{error}</p>}
        {changed && <p className={styles.notice} role="status">Password changed. Other sessions have been signed out.</p>}
        <div><button type="submit" className={styles.primary} disabled={saving}>
          {saving ? "Saving…" : "Update password"}
        </button></div>
      </form>
    </section>
  );
}
