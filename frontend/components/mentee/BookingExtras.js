"use client";

import LoadingSkeleton from "../shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { FileText, MessageSquareQuote, Plus } from "lucide-react";
import Link from "next/link";
import { menteeDocumentApi } from "../../lib/api";
import { MENTEE_DOCUMENT_TYPES, menteeDocumentLabel } from "../../lib/menteeDocuments";
import { AddDocumentModal } from "./DocumentManager";
import { cx, formatDate } from "../ui/kit";

import styles from "../shared/Workspace.module.css";

/**
 * The optional extras a mentee can attach while booking:
 *   - share resumes, SOPs and application forms with the mentor
 *   - resurface feedback from their last session with this mentor
 *
 * Reports selections upward via `onChange`; it owns no booking state itself.
 */
export default function BookingExtras({ mentorProfileId, value, onChange }) {
  const [documents, setDocuments] = useState([]);
  const [documentError, setDocumentError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [previousFeedback, setPreviousFeedback] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setDocumentError(null);
    setPreviousFeedback(null);

    (async () => {
      const [docsRes, prevRes] = await Promise.allSettled([
        menteeDocumentApi.list(),
        menteeDocumentApi.getPreviousFeedback(mentorProfileId),
      ]);

      if (cancelled) return;

      if (docsRes.status === "fulfilled") {
        const data = docsRes.value.data;
        const available = Object.values(MENTEE_DOCUMENT_TYPES).flatMap(({ collection }) => data?.[collection] || []);
        setDocuments(available);
        const availableIds = new Set(available.map(({ id }) => id));
        onChange((current) => {
          const ids = current.sharedDocumentIds || [];
          const validIds = ids.filter((id) => availableIds.has(id));
          return ids.length === validIds.length ? current : { ...current, sharedDocumentIds: validIds };
        });
      } else {
        setDocumentError(docsRes.reason?.status || "failed");
      }
      const previous = prevRes.status === "fulfilled" ? prevRes.value.data?.previous : null;
      if (previous) {
        setPreviousFeedback(previous);
        onChange((current) => Object.hasOwn(current, "sharedFeedbackBookingId")
          ? current
          : { ...current, sharedFeedbackBookingId: previous.bookingId });
      }

      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [mentorProfileId, onChange, loadAttempt]);

  const selected = value.sharedDocumentIds || [];
  const limitReached = selected.length >= 10;

  function toggleDocument(id) {
    onChange((current) => {
      const ids = current.sharedDocumentIds || [];
      if (ids.includes(id)) return { ...current, sharedDocumentIds: ids.filter((item) => item !== id) };
      return ids.length < 10 ? { ...current, sharedDocumentIds: [...ids, id] } : current;
    });
  }

  if (loading) return <LoadingSkeleton kind="details" label="Loading documents and previous feedback" />;

  return (
    <div className="space-y-4">
      {/* ── Share documents ── */}
      <section className={`${styles.panel} ${styles.panelPadding}`}>
        <div className={styles.serviceHeader}>
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="text-sm font-bold">Documents to share <span className={styles.muted}>(optional)</span></h3>
            </div>
            <p className={`mt-1 text-xs ${styles.muted}`}>
              Choose up to 10 resumes, SOPs, or application forms for your mentor to review.
            </p>
          </div>
          {!documentError && <button type="button" className={styles.secondary} onClick={() => setAddOpen(true)}>
            <Plus size={16} aria-hidden="true" /> Add document
          </button>}
        </div>

        {documentError === 404 ? (
          <Link href="/mentee/profile" className="text-sm font-bold text-[var(--accent)] underline">Complete your profile to add documents</Link>
        ) : documentError ? (
          <div className={styles.actions}>
            <p role="alert" className="text-sm">We couldn’t load your documents.</p>
            <button type="button" className={styles.secondary} onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Try again</button>
          </div>
        ) : documents.length === 0 ? (
          <p className={`text-sm ${styles.muted}`}>No documents added yet.</p>
        ) : (
          <div className="space-y-2">
            {limitReached && <p className={`text-xs ${styles.muted}`}>Remove a selection to share a different document.</p>}
            {documents.map((doc) => (
              <label
                key={doc.id}
                className={cx(
                  "flex cursor-pointer items-center gap-3 border p-3 motion-safe:transition-colors",
                  selected.includes(doc.id)
                    ? "border-[var(--accent)] bg-[var(--tint)]"
                    : "border-[var(--rule)] hover:border-[var(--rule)]"
                )}
              >
                <input
                  type="checkbox"
                  checked={selected.includes(doc.id)}
                  disabled={limitReached && !selected.includes(doc.id)}
                  onChange={() => toggleDocument(doc.id)}
                  className="h-4 w-4 shrink-0 cursor-pointer border-[var(--rule)] accent-[var(--accent)]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--ink)]">{doc.name}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {menteeDocumentLabel(doc)}
                  </p>
                </div>
              </label>
            ))}
          </div>
        )}
      </section>

      {addOpen && <AddDocumentModal onClose={() => setAddOpen(false)} onAdded={(document) => {
        if (document) setDocuments((current) => [document, ...current]);
        else setLoadAttempt((attempt) => attempt + 1);
        setAddOpen(false);
      }} />}

      {/* ── Resurface previous feedback ── */}
      {previousFeedback && (
        <section className={`${styles.panel} ${styles.panelPadding}`}>
          <div className="mb-3 flex items-center gap-2">
            <MessageSquareQuote className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-sm font-bold text-[var(--ink)]">Previous feedback</h3>
          </div>

          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
              checked={value.sharedFeedbackBookingId === previousFeedback.bookingId}
              onChange={(event) => {
                const checked = event.target.checked;
                onChange((current) => ({
                  ...current,
                  sharedFeedbackBookingId: checked ? previousFeedback.bookingId : undefined,
                }));
              }} />
            <span>
              <span className="block text-sm font-bold">Share the feedback from our last session</span>
              <span className={`text-xs ${styles.muted}`}>{previousFeedback.serviceName} on {formatDate(previousFeedback.sessionDate)}</span>
            </span>
          </label>
        </section>
      )}
    </div>
  );
}
