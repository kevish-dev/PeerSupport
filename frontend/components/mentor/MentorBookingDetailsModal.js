import { useEffect, useId, useState } from "react";
import { X, Calendar as CalendarIcon, Clock, Mail, FileText, ExternalLink, History } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { v2BookingApi, menteeDocumentApi } from "../../lib/api";
import { menteeDocumentLabel } from "../../lib/menteeDocuments";
import RescheduleModal from "../shared/RescheduleModal";
import SessionFeedbackModal from "../shared/SessionFeedbackModal";
import InteractionHistory from "../shared/InteractionHistory";

export default function MentorBookingDetailsModal({ session, mentee, onClose, onSessionUpdated }) {
  if (!session) return null;

  const titleId = useId();
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(session.feedbackSubmitted);
  const [showHistory, setShowHistory] = useState(false);
  const [sharedDocs, setSharedDocs] = useState([]);

  // Documents the mentee chose to share when booking.
  useEffect(() => {
    let cancelled = false;
    menteeDocumentApi
      .getShared(session.id)
      .then((res) => {
        if (!cancelled) setSharedDocs(res.data?.documents || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session.id]);

  const canCancel = ["PAYMENT_PENDING", "CONFIRMED"].includes(session.status);
  const canReschedule = session.status === "CONFIRMED" && Date.parse(session.startTime) > Date.now() &&
    !session.paymentUnderReview && !["REQUESTED", "PENDING"].includes(session.latestRefund?.status);
  const canLeaveFeedback = session.status === "COMPLETED";

  const handleCancel = async () => {
    try {
      setCancelling(true);
      const { data } = await v2BookingApi.cancelBooking(session.id, {
        cancelledReason: cancelReason || undefined,
      });
      toast.success(data?.refund?.eligible ? "Session cancelled. Refund requested." : "Session cancelled.");
      onSessionUpdated?.();
      onClose();
    } catch (err) {
      toast.error(err.message || "Failed to cancel session");
    } finally {
      setCancelling(false);
    }
  };

  const dateStr = format(new Date(session.startTime), "yyyy-MM-dd");
  const timeStr = format(new Date(session.startTime), "h:mm a");

  if (showFeedback) {
    return <SessionFeedbackModal bookingId={session.id} mode="write"
      onClose={() => setShowFeedback(false)} onSubmitted={() => {
        setFeedbackSubmitted(true);
        onSessionUpdated?.();
      }} />;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-[var(--surface)] border border-[var(--rule)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-4 pb-2">
          <h2 id={titleId} className="text-2xl font-extrabold text-[var(--ink)]">Booking Details</h2>
          <button 
            onClick={onClose}
            aria-label="Close booking details"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--rule)] bg-[var(--surface)] hover:bg-[var(--tint)] motion-safe:transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto p-4 sm:p-6 pt-4 space-y-6">
          {/* Top Info Box */}
          <div className="border border-[var(--rule)] bg-[var(--tint)] p-4 text-sm font-medium">
            <div className="flex justify-between py-1">
              <span className="text-[var(--muted)]">Mentee:</span>
              <span className="font-bold text-[var(--ink)]">{mentee?.name || session.menteeName || "Unknown Mentee"}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--muted)]">Duration:</span>
              <span className="font-bold text-[var(--ink)]">{session.durationMinutes || 60} minutes</span>
            </div>
          </div>

          {/* Contact Information */}
          <div>
            <h3 className="mb-3 text-sm font-extrabold text-[var(--ink)]">Contact Information</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3 border border-[var(--rule)] bg-[#FDF5F3] p-4">
                <Mail size={18} className="text-[var(--accent)]" />
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-[var(--muted)]">Email</p>
                  <p className="text-sm font-bold text-[var(--ink)]">{mentee?.email || session.menteeEmail || "N/A"}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Session Details */}
          <div>
            <h3 className="mb-3 text-sm font-extrabold text-[var(--ink)]">Session Details</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3 border border-[var(--rule)] bg-[#FFF5F3] p-4">
                <CalendarIcon size={18} className="text-[var(--accent)]" />
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-[var(--muted)]">Date & Time</p>
                  <p className="text-sm font-bold text-[var(--ink)]">{dateStr} at {timeStr}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 border border-[var(--rule)] bg-[#FFF5F3] p-4">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-[var(--muted)]">Topic</p>
                  <p className="text-sm font-bold text-[var(--ink)]">{session.serviceName || "Not available"}</p>
                </div>
              </div>
            </div>
          </div>

          {/* What Mentee Wants to Discuss */}
          {(session.discussionTopic || session.purposeOfCall) && (
            <div>
              <h3 className="mb-3 text-sm font-extrabold text-[var(--ink)]">What Mentee Wants to Discuss</h3>
              <div className="border border-[var(--rule)] bg-[var(--tint)] p-4">
                <p className="text-sm font-medium text-[var(--ink)] leading-relaxed whitespace-pre-wrap">
                  {session.discussionTopic || session.purposeOfCall}
                </p>
              </div>
            </div>
          )}

          {session.specificQuestions && (
            <div>
              <h3 className="mb-3 text-sm font-extrabold text-[var(--ink)]">Specific questions</h3>
              <p className="whitespace-pre-wrap border border-[var(--rule)] bg-[var(--surface)] p-4 text-sm leading-relaxed">
                {session.specificQuestions}
              </p>
            </div>
          )}

          {/* Shared documents */}
          {sharedDocs.length > 0 && (
            <div>
              <h3 className="mb-3 text-sm font-extrabold text-[var(--ink)]">Shared by Mentee</h3>
              <div className="space-y-2">
                {sharedDocs.map((doc) => (
                  <a
                    key={doc.id}
                    href={doc.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 border border-[var(--rule)] bg-[var(--surface)] p-3 transition-colors hover:border-[var(--accent)]"
                  >
                    <FileText size={16} className="shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--ink)]">{doc.name}</p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {menteeDocumentLabel(doc)}
                      </p>
                    </div>
                    <ExternalLink size={14} className="shrink-0 text-[var(--muted)]" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Past interactions */}
          <div>
            <button
              onClick={() => setShowHistory((v) => !v)}
              className="flex w-full items-center justify-between border border-[var(--rule)] bg-[var(--surface)] p-3 transition-colors hover:border-[var(--accent)]"
            >
              <span className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                <History size={16} className="text-[var(--accent)]" />
                Session history with this mentee
              </span>
              <span className="text-xs font-bold text-[var(--accent)]">
                {showHistory ? "Hide" : "View"}
              </span>
            </button>

            {showHistory && (mentee?.id || session.menteeId) && (
              <div className="mt-3">
                <InteractionHistory counterpartId={mentee?.id || session.menteeId} />
              </div>
            )}
          </div>

          {/* Cancel Confirmation */}
          {showCancelConfirm && (
            <div className="border border-red-200 bg-red-50 p-5 space-y-3 mt-4 animate-in fade-in zoom-in-95 duration-200">
              <p className="text-sm font-bold text-red-700">Are you sure you want to cancel this session?</p>
              <p className="text-xs text-red-600">The mentee will receive a full 100% refund. This action cannot be undone.</p>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation (optional)"
                className="w-full border border-red-200 bg-[var(--surface)] p-3 text-sm outline-none focus:ring-2 focus:ring-red-300 resize-none"
                rows={2}
              />
              <div className="flex gap-3">
                <button
                  onClick={handleCancel}
                  disabled={cancelling}
                  className="flex-1 bg-red-500 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-50 transition-colors"
                >
                  {cancelling ? "Cancelling..." : "Yes, Cancel Session"}
                </button>
                <button
                  onClick={() => setShowCancelConfirm(false)}
                  className="flex-1 border border-[var(--rule)] bg-[var(--surface)] py-2.5 text-sm font-bold text-[var(--ink)] hover:bg-[var(--tint)] transition-colors"
                >
                  No, Keep It
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {canLeaveFeedback && !showCancelConfirm && (
          <div className="border-t border-[var(--rule)] bg-[var(--tint)] p-6">
            <button
              onClick={() => setShowFeedback(true)}
              className="flex w-full items-center justify-center gap-2 border border-[var(--rule)] bg-[var(--ink)] py-3 text-sm font-extrabold text-white transition-transform cursor-pointer"
            >
              <FileText size={16} />
              {feedbackSubmitted ? "View or edit feedback" : "Write feedback"}
            </button>
            <p className="mt-2 text-center text-[11px] font-medium text-[var(--muted)]">
              {feedbackSubmitted ? "Feedback shared with your mentee." : "Submit feedback to make this booking eligible for earnings release."}
            </p>
          </div>
        )}

        {canCancel && !showCancelConfirm && (
          <div className="flex flex-wrap gap-3 border-t border-[var(--rule)] bg-[var(--tint)] p-6">
            {canReschedule && (
              <button
                onClick={() => setShowReschedule(true)}
                className="flex-1 border border-[var(--rule)] bg-[var(--surface)] py-3 text-sm font-extrabold text-[var(--ink)] hover:bg-[var(--tint)] transition-transform cursor-pointer"
              >
                Reschedule Session
              </button>
            )}
            <button
              onClick={() => setShowCancelConfirm(true)}
              className="flex-1 border border-[var(--rule)] bg-[#EF4444] py-3 text-sm font-extrabold text-white hover:bg-red-600 transition-transform cursor-pointer"
            >
              Cancel Session
            </button>
          </div>
        )}
      </div>

      {/* Reschedule Modal */}
      {showReschedule && (
        <RescheduleModal
          session={session}
          onClose={() => setShowReschedule(false)}
          onSuccess={() => {
            onSessionUpdated?.();
            onClose();
          }}
        />
      )}
    </div>
  );
}
