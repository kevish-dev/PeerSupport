"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { mentorProfileApi } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import styles from "../../../components/shared/Workspace.module.css";

function getExperience(profile) {
  if (profile.professionalExperience) {
    const { hasExperience, years, company, role, sector } = profile.professionalExperience;
    return { hasExperience, years: years ?? "", company: company || "", role: role || "", sector: sector || "" };
  }
  const [years = "", company = "", role = ""] = (profile.workExperience || "").split("|");
  return { hasExperience: Boolean(years || company || role), years, company, role, sector: "" };
}

export default function WorkExperiencePage() {
  const setUser = useAuthStore((state) => state.setUser);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    mentorProfileApi.getMine().then((result) => {
      if (active) setForm(getExperience(result.data.profile));
    }).catch(() => {
      if (active) setError("We couldn’t load your work experience.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  function field(name) {
    return {
      value: form[name],
      onChange: (event) => {
        const value = event.target.value;
        setForm((current) => ({ ...current, [name]: value }));
        setError("");
      },
    };
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await mentorProfileApi.update({
        professionalExperience: form.hasExperience
          ? {
            hasExperience: true,
            years: Number(form.years),
            company: form.company.trim(),
            role: form.role.trim(),
            sector: form.sector.trim(),
          }
          : { hasExperience: false },
      });
      setForm(getExperience(result.data.profile));
      if (result.data.user) setUser(result.data.user);
      toast.success("Work experience saved.");
    } catch (err) {
      setError(err.message || "We couldn’t save your work experience.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Work Experience" description="Add the role most relevant to the mentoring you offer." />
      <div className="max-w-2xl">
        {error && <p className={styles.notice} role="alert">{error}</p>}
        {loading ? <LoadingSkeleton kind="form" label="Loading your work experience" /> : form && (
          <form className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`} onSubmit={save} aria-busy={saving}>
            <fieldset className={styles.stack} disabled={saving}>
              <legend className={`${styles.sectionTitle} mb-3`}>Do you have work experience?</legend>
              <div className={styles.actions}>
                {[true, false].map((hasExperience) => (
                  <label key={String(hasExperience)} className={styles.secondary}>
                    <input type="radio" name="hasExperience" checked={form.hasExperience === hasExperience}
                      className="accent-[var(--accent)]"
                      onChange={() => setForm((current) => ({ ...current, hasExperience }))} />
                    {hasExperience ? "Yes" : "No"}
                  </label>
                ))}
              </div>
              {form.hasExperience && (
                <div className={styles.profileFields}>
                  <Field label="Years of experience" type="number" min={0} max={60} step="any" required {...field("years")} />
                  <Field label="Company" maxLength={120} required {...field("company")} />
                  <Field label="Role" maxLength={120} required {...field("role")} />
                  <Field label="Company sector" placeholder="E.g. financial services" maxLength={120} {...field("sector")} />
                </div>
              )}
            </fieldset>
            <div><button type="submit" className={styles.primary} disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
          </form>
        )}
      </div>
    </div>
  );
}
