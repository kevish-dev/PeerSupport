"use client";

import { useEffect, useState } from "react";
import { FileText, MessageSquareQuote } from "lucide-react";
import Link from "next/link";
import { menteeDocumentApi } from "../../lib/api";
import { cx, formatDate } from "../ui/kit";

import styles from "../shared/Workspace.module.css";

/**
 * The optional extras a mentee can attach while booking:
 *   - share resumes / SOPs with the mentor
 *   - resurface feedback from their last session with this mentor
 *
 * Reports selections upward via `onChange`; it owns no booking state itself.
 */
export default function BookingExtras({ mentorProfileId, value, onChange }) {
  const [documents, setDocuments] = useState({ resumes: [], sops: [] });
  const [previousFeedback, setPreviousFeedback] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [docsRes, prevRes] = await Promise.allSettled([
        menteeDocumentApi.list(),
        menteeDocumentApi.getPreviousFeedback(mentorProfileId),
      ]);

      if (cancelled) return;

      if (docsRes.status === "fulfilled") {
        setDocuments({
          resumes: docsRes.value.data?.resumes || [],
          sops: docsRes.value.data?.sops || [],
        });
      }
      if (prevRes.status === "fulfilled" && prevRes.value.data?.previous) {
        const previous = prevRes.value.data.previous;
        setPreviousFeedback(previous);
        // Default once so going back a step keeps an explicit choice to unshare.
        if (!Object.hasOwn(value, "sharedFeedbackBookingId")) {
          onChange({ ...value, sharedFeedbackBookingId: previous.bookingId });
        }
      }

      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
    // Intentionally keyed on the mentor only — re-running on every
    // `value` change would fight the caller's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mentorProfileId]);

  const allDocuments = [...documents.resumes, ...documents.sops];

  const toggleDocument = (id) => {
    const selected = value.sharedDocumentIds ?? [];
    onChange({
      ...value,
      sharedDocumentIds: selected.includes(id)
        ? selected.filter((d) => d !== id)
        : [...selected, id],
    });
  };

  if (loading) return <p role="status">Loading documents and previous feedback…</p>;

  return (
    <div className="space-y-4">
      {/* ── Share documents ── */}
      <section className={`${styles.panel} ${styles.panelPadding}`}>
        <div className="mb-1 flex items-center gap-2">
          <FileText className="h-4 w-4 text-[var(--accent)]" />
          <h3 className="text-sm font-bold text-[var(--ink)]">Share your profile</h3>
        </div>
        <p className="mb-3 text-xs text-[var(--muted)]">
          Pick what the mentor should read before the session. Optional.
        </p>

        {allDocuments.length === 0 ? (
          <div className="border border-dashed border-[var(--rule)] px-4 py-5 text-center">
            <p className="text-xs text-[var(--muted)]">You haven&apos;t uploaded any documents yet.</p>
            <Link
              href="/mentee/profile"
              className="mt-1.5 inline-block text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Add a resume or SOP
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {allDocuments.map((doc) => (
              <label
                key={doc.id}
                className={cx(
                  "flex cursor-pointer items-center gap-3 border p-3 motion-safe:transition-colors",
                  (value.sharedDocumentIds ?? []).includes(doc.id)
                    ? "border-[var(--accent)] bg-[var(--tint)]"
                    : "border-[var(--rule)] hover:border-[var(--rule)]"
                )}
              >
                <input
                  type="checkbox"
                  checked={(value.sharedDocumentIds ?? []).includes(doc.id)}
                  onChange={() => toggleDocument(doc.id)}
                  className="h-4 w-4 shrink-0 cursor-pointer border-[var(--rule)] accent-[var(--accent)]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--ink)]">{doc.name}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {doc.type === "SOP" ? `SOP · ${doc.targetCollege}` : "Resume"}
                  </p>
                </div>
              </label>
            ))}
          </div>
        )}
      </section>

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
              onChange={(event) => onChange({
                ...value,
                sharedFeedbackBookingId: event.target.checked ? previousFeedback.bookingId : undefined,
              })} />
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
