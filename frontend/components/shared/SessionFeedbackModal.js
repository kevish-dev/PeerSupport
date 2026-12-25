"use client";

import LoadingSkeleton from "./LoadingSkeleton";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { feedbackApi } from "../../lib/api";

import WorkspaceDialog from "./WorkspaceDialog";
import { OnboardingField as Field } from "../onboarding/OnboardingFlow";
import workspace from "./Workspace.module.css";

const MIN_LENGTH = 20;

const FIELDS = [
  {
    key: "strengths",
    label: "Strengths",
    hint: "What did the mentee do well?",
  },
  {
    key: "weaknesses",
    label: "Areas for Improvement",
    hint: "Where should they focus next?",
  },
  {
    key: "recommendations",
    label: "Recommendations & Next Steps",
    hint: "Concrete actions, resources, or practice areas.",
  },
];

const EMPTY = { strengths: "", weaknesses: "", recommendations: "" };

/**
 * Post-session feedback. Mentors fill it in (mode="write"); mentees read it and
 * download the PDF (mode="read").
 */
export default function SessionFeedbackModal({
  bookingId,
  mode = "read",
  onClose,
  onSubmitted,
}) {
  const [form, setForm] = useState(EMPTY);
  const [existing, setExisting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const isWrite = mode === "write";

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setLoadError("");
    setExisting(null);
    setForm(EMPTY);

    (async () => {
      try {
        const res = await feedbackApi.get(bookingId, { signal: request.signal });
        if (request.signal.aborted) return;
        if (isWrite && res.data?.canSubmit === false) {
          setLoadError("Feedback can be submitted after the session is marked complete.");
          return;
        }
        const feedback = res.data?.feedback;
        if (!feedback) return;
        setExisting(feedback);
        setForm({
          strengths: feedback.strengths || "",
          weaknesses: feedback.weaknesses || "",
          recommendations: feedback.recommendations || "",
        });
      } catch (error) {
        // Older API instances use a 404 for a booking with no feedback yet.
        if (error.status === 404 && error.message === "No feedback has been submitted for this session yet") return;
        if (!request.signal.aborted) setLoadError(error.message || "Couldn’t load session feedback.");
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    })();

    return () => request.abort();
  }, [bookingId, isWrite, loadAttempt]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isWrite || saving || loading || loadError) return;
    const short = FIELDS.find((f) => form[f.key].trim().length < MIN_LENGTH);
    if (short) {
      toast.error(`${short.label} must be at least ${MIN_LENGTH} characters`);
      return;
    }

    setSaving(true);
    try {
      const res = await feedbackApi.submit(bookingId, {
        strengths: form.strengths.trim(),
        weaknesses: form.weaknesses.trim(),
        recommendations: form.recommendations.trim(),
      });
      setExisting(res.data?.feedback || null);
      toast.success(existing ? "Feedback updated" : "Feedback shared with your mentee");
      onSubmitted?.();
      onClose?.();
    } catch (err) {
      toast.error(err.message || "Failed to submit feedback");
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await feedbackApi.downloadPdf(bookingId);
    } catch (err) {
      toast.error(err.message || "Failed to download feedback PDF");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <WorkspaceDialog title={isWrite ? "Session feedback" : "Feedback from your mentor"}
      description={isWrite ? "Share practical next steps. This booking’s earnings stay pending until you submit feedback and the earnings hold clears." : undefined}
      onClose={onClose} busy={saving}>
      {loading ? <LoadingSkeleton className={workspace.dialogBody} kind={isWrite ? "form" : "details"} label="Loading feedback" /> : loadError ? (
        <div className={`${workspace.dialogBody} ${workspace.stack}`}>
          <p role="alert">{loadError}</p>
          <div><button type="button" className={workspace.secondary} onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Try again</button></div>
        </div>
      ) : isWrite ? (
        <form onSubmit={handleSubmit}>
          <fieldset className={`${workspace.dialogBody} ${workspace.stack}`} disabled={saving}>
            {FIELDS.map(({ key, label, hint }) => (
              <Field key={key} label={label}
                hint={`${hint} At least ${MIN_LENGTH} characters.`}
                as="textarea" rows={3} maxLength={2000} minLength={MIN_LENGTH} required showCount
                value={form[key]} onChange={(event) => {
                  const value = event.target.value;
                  setForm((previous) => ({ ...previous, [key]: value }));
                }} />
            ))}
          </fieldset>
          <div className={workspace.dialogActions}>
            {existing && <button type="button" onClick={handleDownload} className={workspace.secondary} disabled={downloading || saving}>
              <Download size={16} aria-hidden="true" /> {downloading ? "Preparing PDF…" : "Download PDF"}
            </button>}
            <button type="submit" className={workspace.primary} disabled={saving}>
              {saving ? "Saving…" : existing ? "Update feedback" : "Share feedback"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className={`${workspace.dialogBody} ${workspace.stack}`}>
            {existing ? FIELDS.map(({ key, label }) => (
              <section key={key} className={workspace.profileGroup}>
                <h3>{label}</h3>
                <p className={workspace.bio}>{existing[key] || "Not provided."}</p>
              </section>
            )) : <p className={workspace.muted}>Your mentor hasn’t shared feedback for this session yet.</p>}
          </div>
          <div className={workspace.dialogActions}>
            {existing && <button type="button" onClick={handleDownload} className={workspace.secondary} disabled={downloading}>
              <Download size={16} aria-hidden="true" /> {downloading ? "Preparing PDF…" : "Download PDF"}
            </button>}
            <button type="button" className={workspace.primary} onClick={onClose}>Close</button>
          </div>
        </>
      )}
    </WorkspaceDialog>
  );
}
