"use client";

import LoadingSkeleton from "./LoadingSkeleton";
import { useEffect, useState } from "react";
import { Star, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { feedbackApi } from "../../lib/api";
import { cx, formatDate } from "../ui/kit";

import workspace from "./Workspace.module.css";

/**
 * The running record of every session between the viewer and one counterpart,
 * laid out as a thread: the mentor's feedback on one side, the mentee's review
 * on the other.
 */
export default function InteractionHistory({ counterpartId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(null);

  useEffect(() => {
    let cancelled = false;

    feedbackApi
      .getHistory(counterpartId)
      .then((res) => {
        if (!cancelled) setData(res.data);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [counterpartId]);

  const handleDownload = async (bookingId) => {
    setDownloading(bookingId);
    try {
      await feedbackApi.downloadPdf(bookingId);
    } catch (err) {
      toast.error(err.message || "Could not download that feedback");
    } finally {
      setDownloading(null);
    }
  };

  if (loading) return <LoadingSkeleton kind="rows" label="Loading session history" />;
  const sessions = data?.sessions ?? [];
  if (!sessions.length) return <p className={workspace.muted}>Feedback and reviews will appear after your first session together.</p>;

  return (
    <div className="space-y-4">
      {sessions.map((session) => (
        <article key={session.bookingId} className={`${workspace.panel} ${workspace.panelPadding}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule)] pb-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[var(--ink)]">{session.serviceName}</p>
              <p className="mt-0.5 text-[11px] text-[var(--muted)]">{formatDate(session.startTime)}</p>
            </div>
            <span className={workspace.badge} data-tone={session.status === "COMPLETED" ? "success" : undefined}>
              {session.status.replace(/_/g, " ").toLowerCase()}
            </span>
          </div>

          <div className="mt-3 space-y-3">
            {session.feedback ? (
              <Bubble side="left" author="Mentor feedback">
                <Section label="Strengths" value={session.feedback.strengths} />
                <Section label="Areas to improve" value={session.feedback.weaknesses} />
                <Section label="Recommendations" value={session.feedback.recommendations} />

                <button
                  onClick={() => handleDownload(session.bookingId)}
                  disabled={downloading === session.bookingId}
                  className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)] transition-colors hover:text-[var(--ink)] disabled:opacity-50"
                >
                  {downloading === session.bookingId ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                  Download PDF
                </button>
              </Bubble>
            ) : (
              <p className="rounded-lg bg-[var(--tint)] px-3 py-2 text-[11px] text-[var(--muted)]">
                No mentor feedback for this session.
              </p>
            )}

            {session.review && (
              <Bubble side="right" author="Mentee review">
                <div className="mb-1.5 flex items-center gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={
                        i < session.review.rating
                          ? "h-3 w-3 fill-[#F59E0B] text-[#F59E0B]"
                          : "h-3 w-3 text-gray-300"
                      }
                    />
                  ))}
                </div>
                {session.review.review && (
                  <p className="text-xs leading-relaxed">{session.review.review}</p>
                )}
              </Bubble>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function Bubble({ side, author, children }) {
  const isLeft = side === "left";
  return (
    <div className={cx("flex", isLeft ? "justify-start" : "justify-end")}>
      <div
        className={cx(
          "max-w-[88%] min-w-0 border border-[var(--rule)] px-3.5 py-3",
          isLeft ? "bg-[var(--tint)] text-[var(--ink)]" : "bg-[var(--plum-tint)] text-[var(--ink)]"
        )}
      >
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
          {author}
        </p>
        {children}
      </div>
    </div>
  );
}

function Section({ label, value }) {
  if (!value) return null;
  return (
    <div className="mb-2 last:mb-0">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}</p>
      <p className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed">{value}</p>
    </div>
  );
}
