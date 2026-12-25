"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  Clock,
  Video,
  Star,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  IndianRupee,
  Mail,
  Phone,
  CheckCircle,
  AlertTriangle,
  XCircle,
  FileText,
  Download,
} from "lucide-react";
import { menteeBookingApi, resolveUploadUrl, feedbackApi } from "../../../lib/api";
import { canJoinSession, joinDisabledReason } from "../../../lib/sessionUtils";
import { isRefundActive, refundProgressLabel, refundStatusLabel } from "../../../lib/refundStatus";
import useSocket from "../../../lib/useSocket";
import useRefundStatusRefresh from "../../../hooks/useRefundStatusRefresh";
import { format } from "date-fns";
import { toast } from "sonner";
import { v2BookingApi } from "../../../lib/api";
import RescheduleModal from "../../../components/shared/RescheduleModal";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import WorkspaceDialog from "../../../components/shared/WorkspaceDialog";
import SessionFeedbackModal from "../../../components/shared/SessionFeedbackModal";
import styles from "../../../components/shared/Workspace.module.css";
/* ─── Status Badge ──────────────────────────────────────────── */
const statusConfig = {
  CONFIRMED: { label: "Confirmed", icon: CheckCircle, tone: "success" },
  PAYMENT_PENDING: { label: "Payment Pending", icon: Clock, tone: "warning" },
  IN_PROGRESS: { label: "In Progress", icon: Video, tone: "success" },
  COMPLETED: { label: "Completed", icon: CheckCircle },
  RESCHEDULE_REQUESTED: { label: "Reschedule Requested", icon: Clock, tone: "warning" },
  RESCHEDULE_ACCEPTED: { label: "Rescheduled", icon: CalendarIcon },
  RESCHEDULE_REJECTED: { label: "Reschedule Rejected", icon: XCircle, tone: "error" },
  CANCELLED_BY_MENTOR: { label: "Cancelled by Mentor", icon: XCircle, tone: "error" },
  CANCELLED_BY_MENTEE: { label: "Cancelled", icon: XCircle, tone: "error" },
  NO_SHOW_MENTOR: { label: "Mentor No-Show", icon: AlertTriangle, tone: "error" },
  NO_SHOW_MENTEE: { label: "No-Show", icon: AlertTriangle, tone: "error" },
  REFUND_INITIATED: { label: "Refund Requested", icon: Clock, tone: "warning" },
  REFUND_COMPLETED: { label: "Refunded", icon: CheckCircle, tone: "success" },
};

function StatusBadge({ status, refundStatus }) {
  const cfg = statusConfig[status] || statusConfig.PAYMENT_PENDING;
  const label = (status === "REFUND_INITIATED" && refundStatusLabel(refundStatus)) || cfg.label;
  const failed = status === "REFUND_INITIATED" && refundStatus === "FAILED";
  const Icon = failed ? AlertTriangle : cfg.icon;
  return (
    <span className={`${styles.badge} items-center gap-1`} data-tone={failed ? "error" : cfg.tone}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" /> {label}
    </span>
  );
}

/* ─── Feedback Modal ────────────────────────────────────────── */
function FeedbackModal({ session, onClose, onRefresh }) {
  const [downloading, setDownloading] = useState(false);

  if (!session) return null;
  const fb = session.feedback;
  const rv = session.review;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await feedbackApi.downloadPdf(session.id);
    } catch (err) {
      toast.error(err.message || "Failed to download feedback PDF");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <WorkspaceDialog title="Session feedback" onClose={onClose}
      description={`${session.mentorName || "Mentor"} · ${format(new Date(session.startTime), "MMM d, yyyy")}`}>
      <div className={`${styles.dialogBody} ${styles.stack} min-h-0 overflow-y-auto`}>
          {/* Your Review */}
          {rv ? (
            <div>
              <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-[var(--muted)]">Your Review</p>
              <div className="border border-[var(--rule)] bg-[var(--tint)] p-4">
                <div className="flex items-center gap-1 mb-2">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`h-4 w-4 ${i < rv.rating ? "fill-[var(--soft)] text-[#72521f]" : "text-gray-200"}`} />
                  ))}
                  <span className="ml-2 text-sm font-bold text-[var(--ink)]">{rv.rating}/5</span>
                </div>
                {rv.review && <p className="text-sm text-[var(--muted)] leading-relaxed">{rv.review}</p>}
              </div>
            </div>
          ) : (
            <div className="border border-dashed border-[var(--rule)] bg-[var(--tint)] p-4 text-center">
              <Star className="mx-auto h-6 w-6 text-gray-300 mb-1" />
              <p className="text-sm font-bold text-[var(--muted)]">You haven't reviewed this session yet</p>
            </div>
          )}

          {/* Mentor Feedback */}
          {fb ? (
            <div>
              <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-[var(--muted)]">Mentor's Feedback</p>
              <div className="space-y-3">
                {fb.strengths && (
                  <div className="border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-xs font-bold text-emerald-600 mb-1">Strengths</p>
                    <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap">{fb.strengths}</p>
                  </div>
                )}
                {fb.weaknesses && (
                  <div className="border border-amber-200 bg-amber-50 p-4">
                    <p className="text-xs font-bold text-amber-600 mb-1">Areas to improve</p>
                    <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap">{fb.weaknesses}</p>
                  </div>
                )}
                {fb.recommendations && (
                  <div className="border border-[var(--rule)] bg-[var(--tint)] p-4">
                    <p className="text-xs font-bold text-[var(--accent)] mb-1">Recommendations</p>
                    <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap">{fb.recommendations}</p>
                  </div>
                )}
                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className={`${styles.secondary} w-full`}
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading ? "Preparing PDF…" : "Download as PDF"}
                </button>
              </div>
            </div>
          ) : (
            <div className="border border-dashed border-[var(--rule)] bg-[var(--tint)] p-4 text-center">
              <MessageSquare className="mx-auto h-6 w-6 text-gray-300 mb-1" />
              <p className="text-sm font-bold text-[var(--muted)]">Your mentor hasn’t shared feedback yet.</p>
              <button type="button" className={`${styles.secondary} mt-3`} onClick={onRefresh}>Check again</button>
            </div>
          )}
        </div>
    </WorkspaceDialog>
  );
}

/* ─── Session Card ──────────────────────────────────────────── */
function SessionCard({ session, isUpcoming, onFeedbackClick, onSessionUpdated }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const latestRefund = session.payment?.refunds?.[0];

  const canCancel = ['PAYMENT_PENDING', 'CONFIRMED'].includes(session.status);
  const cashfreePending = session.payment?.provider === "CASHFREE" && session.status === "PAYMENT_PENDING";
  const canReschedule = session.status === "CONFIRMED" && Date.parse(session.startTime) > Date.now() &&
    !session.payment?.needsRefundReview && !isRefundActive(latestRefund);
  const meetingWindowOpen = canJoinSession(session.startTime, session.endTime);
  const joinLabel = meetingWindowOpen
    ? (session.meetingLink ? "Join Session" : "Meeting link pending")
    : joinDisabledReason(session.startTime);

  const handleCancel = async () => {
    try {
      setCancelling(true);
      const res = await v2BookingApi.cancelBooking(session.id, {
        cancelledReason: cancelReason || undefined,
      });
      toast.success("Session cancelled successfully");
      const refund = res.data?.refund;
      if (refund?.eligible) {
        toast.info(`Refund of ₹${refund.amount} requested`);
      }
      setShowCancelConfirm(false);
      onSessionUpdated?.();
    } catch (err) {
      toast.error(err.message || "Failed to cancel session");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--rule)] bg-[var(--surface)] overflow-hidden motion-safe:transition-colors">
      {/* Main row */}
      <div className={`${styles.panelPadding} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
          {/* Avatar */}
          <div className="h-14 w-14 overflow-hidden border border-[var(--rule)] bg-[var(--tint)] shrink-0">
            {session.mentorPicture ? (
              <img src={resolveUploadUrl(session.mentorPicture)} alt={session.mentorName} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[var(--muted)]">
                {session.mentorName?.charAt(0) || "M"}
              </div>
            )}
          </div>
          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-[var(--ink)] text-sm">{session.mentorName}</h4>
              <StatusBadge status={session.status} refundStatus={latestRefund?.status} />
              {latestRefund && !["REFUND_INITIATED", "REFUND_COMPLETED"].includes(session.status) && (
                <span className="text-[11px] font-semibold text-[var(--muted)]">{refundStatusLabel(latestRefund.status)}</span>
              )}
            </div>
            <p className="text-xs font-semibold text-[var(--accent)] mt-0.5">{session.serviceType}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[var(--muted)]">
              <span className="flex items-center gap-1">
                <CalendarIcon className="h-3.5 w-3.5" />
                {format(new Date(session.startTime), "EEE, MMM d")}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {format(new Date(session.startTime), "h:mm a")} • {session.durationMinutes} min
              </span>
              <span className="flex items-center gap-1">
                <IndianRupee className="h-3.5 w-3.5" />
                ₹{session.price}
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className={`${styles.actions} max-w-full`}>
          <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
            className={`${styles.secondary} flex-1 sm:flex-none`}>
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Details
            {expanded ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : <ChevronDown className="h-3 w-3" aria-hidden="true" />}
          </button>
          {isUpcoming ? (
            <button type="button" disabled={!meetingWindowOpen || !session.meetingLink}
              className={`${styles.primary} flex-1 sm:flex-none`} onClick={() => router.push(`/meeting/${session.id}`)}>
              <Video className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {joinLabel}
            </button>
          ) : session.status === "COMPLETED" && (
            <button type="button" onClick={() => onFeedbackClick(session)} className={`${styles.primary} flex-1 sm:flex-none`}>
              <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {session.feedback ? "View feedback" : "Feedback status"}
            </button>
          )}
        </div>
      </div>

      {/* Expandable details */}
      {expanded && (
        <div className={`${styles.panelPadding} border-t border-[var(--rule)] bg-[var(--tint)]`}>
          <div className="grid gap-3 sm:grid-cols-2">
            {session.discussionTopic && (
              <div className="sm:col-span-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-1">Discussion Topic</p>
                <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap bg-[var(--surface)] border border-[var(--rule)] p-3">{session.discussionTopic}</p>
              </div>
            )}
            {session.specificQuestions && (
              <div className="sm:col-span-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-1">Specific Questions</p>
                <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap bg-[var(--surface)] border border-[var(--rule)] p-3">{session.specificQuestions}</p>
              </div>
            )}
            {session.notes && (
              <div className="sm:col-span-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-1">Notes</p>
                <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap bg-[var(--surface)] border border-[var(--rule)] p-3">{session.notes}</p>
              </div>
            )}
            {(session.menteeEmail || session.menteePhone) && (
              <div className="sm:col-span-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-1">Contact Info Shared</p>
                <div className="flex flex-wrap gap-3">
                  {session.menteeEmail && (
                    <span className="flex min-w-0 max-w-full items-center gap-1.5 text-xs font-semibold text-[var(--muted)] bg-[var(--surface)] border border-[var(--rule)] px-3 py-2">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" /> <span className="[overflow-wrap:anywhere]">{session.menteeEmail}</span>
                    </span>
                  )}
                  {session.menteePhone && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] bg-[var(--surface)] border border-[var(--rule)] px-3 py-2">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" /> {session.menteePhone}
                    </span>
                  )}
                </div>
              </div>
            )}
            {session.cancelledReason && (
              <div className="sm:col-span-2">
                <div className="flex items-start gap-2 border border-red-200 bg-red-50 p-3">
                  <AlertTriangle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-red-600">Cancellation Reason</p>
                    <p className="text-sm text-red-700 mt-0.5">{session.cancelledReason}</p>
                  </div>
                </div>
              </div>
            )}
            {session.payment && (
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-1">Payment</p>
                <div className="bg-[var(--surface)] border border-[var(--rule)] px-3 py-2">
                  <p className="text-sm font-bold text-[var(--ink)]">₹{session.payment.amount} <span className="text-xs font-medium text-[var(--muted)]">{session.payment.currency}</span></p>
                  <p className={`text-xs font-semibold mt-0.5 ${session.payment.paymentStatus === "SUCCESS" ? "text-emerald-600" : "text-amber-600"}`}>
                    {session.payment.needsRefundReview ? "Payment under review" : (session.payment.paymentStatus || "Unknown").replaceAll("_", " ")}
                  </p>
                  {latestRefund && (
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {refundProgressLabel(latestRefund)}
                      {Number.isInteger(latestRefund.amountMinor) && ` · ₹${(latestRefund.amountMinor / 100).toFixed(2)}`}
                    </p>
                  )}
                  {session.payment.refundedAmount > 0 && (
                    <p className="mt-1 text-xs text-[var(--muted)]">Refunded ₹{session.payment.refundedAmount.toFixed(2)}</p>
                  )}
                  {cashfreePending && (
                    <Link href={`/mentee/payments/return?bookingId=${encodeURIComponent(session.id)}`}
                      className={`${styles.secondary} mt-3`}>
                      Check payment status
                    </Link>
                  )}
                </div>
              </div>
            )}
            {!isUpcoming && session.review && (
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-1">Your Rating</p>
                <div className="flex items-center gap-1 bg-[var(--surface)] border border-[var(--rule)] px-3 py-2">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`h-3.5 w-3.5 ${i < session.review.rating ? "fill-[var(--soft)] text-[#72521f]" : "text-gray-200"}`} />
                  ))}
                  <span className="ml-1 text-xs font-bold text-[var(--muted)]">{session.review.rating}/5</span>
                </div>
              </div>
            )}
            
            {/* Cancel & Reschedule Footer */}
            {isUpcoming && canCancel && (
              <div className="sm:col-span-2 mt-2 border-t border-[var(--rule)] pt-4">
                {showCancelConfirm ? (
                  <div className="border border-red-200 bg-red-50 p-4 space-y-3 ">
                    <p className="text-sm font-bold text-red-700">Are you sure you want to cancel this session?</p>
                    <p className="text-xs text-red-600">{session.status === "PAYMENT_PENDING"
                      ? "This closes your checkout. If a payment is already on its way, it will be refunded once confirmed."
                      : "Full refund more than 24 hours before the session, 50% from 12 to 24 hours, and no refund under 12 hours."}</p>
                    <textarea
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      aria-label="Reason for cancellation"
                      placeholder="Reason for cancellation (optional)"
                      className="w-full border border-red-200 bg-[var(--surface)] p-2 text-sm focus:ring-2 focus:ring-red-300 resize-none"
                      rows={2}
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={handleCancel}
                        disabled={cancelling}
                        className="flex-1 bg-red-700 py-2 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-50"
                      >
                        {cancelling ? "Cancelling..." : "Yes, Cancel"}
                      </button>
                      <button
                        onClick={() => setShowCancelConfirm(false)}
                        className="flex-1 border border-[var(--rule)] bg-[var(--surface)] py-2 text-sm font-bold text-[var(--ink)] hover:bg-[var(--tint)]"
                      >
                        No, Keep It
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-3">
                    {canReschedule && (
                      <button
                        onClick={() => setShowReschedule(true)}
                        className="flex-1 border border-[var(--rule)] bg-[var(--surface)] py-2.5 text-sm font-bold text-[var(--ink)] hover:bg-[var(--tint)] transition-colors "
                      >
                        Reschedule
                      </button>
                    )}
                    <button
                      onClick={() => setShowCancelConfirm(true)}
                      className="flex-1 border border-red-200 bg-red-50 py-2.5 text-sm font-bold text-red-600 hover:bg-red-100 transition-colors "
                    >
                      Cancel Session
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {showReschedule && (
        <RescheduleModal
          session={session}
          onClose={() => setShowReschedule(false)}
          onSuccess={onSessionUpdated}
        />
      )}
    </div>
  );
}

/* ─── Empty State ───────────────────────────────────────────── */
function EmptyState({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="mb-3 border border-[var(--rule)] bg-[var(--tint)] p-3">
        <Icon className="h-6 w-6 text-[var(--muted)]" />
      </div>
      <h4 className="font-bold text-[var(--ink)]">{title}</h4>
      <p className="mt-1 text-sm text-[var(--muted)]">{subtitle}</p>
    </div>
  );
}

/* ─── Main Page ─────────────────────────────────────────────── */
export default function MenteeSessionsPage() {
  const [sessionsData, setSessionsData] = useState({ upcoming: [], past: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedbackBookingId, setFeedbackBookingId] = useState(null);
  const [view, setView] = useState("upcoming");
  const sessionsRequest = useRef(0);

  const fetchSessions = useCallback(async (hideLoading = false) => {
    const request = ++sessionsRequest.current;
    try {
      if (!hideLoading) setIsLoading(true);
      const res = await menteeBookingApi.getMySessions();
      if (request === sessionsRequest.current) {
        setSessionsData({ upcoming: res.data?.upcoming || [], past: res.data?.past || [] });
        setError(null);
      }
    } catch (err) {
      if (!hideLoading && request === sessionsRequest.current) setError(err?.message || "Failed to load sessions");
    } finally {
      if (request === sessionsRequest.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const refreshSessions = useCallback(() => fetchSessions(true), [fetchSessions]);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("feedback");
    if (id) {
      setView("past");
      setFeedbackBookingId(id);
    }
    window.addEventListener("focus", refreshSessions);
    return () => window.removeEventListener("focus", refreshSessions);
  }, [refreshSessions]);
  useRefundStatusRefresh([...sessionsData.upcoming, ...sessionsData.past]
    .some((session) => isRefundActive(session.payment?.refunds?.[0])), refreshSessions);
  useSocket(sessionsData.upcoming.map((session) => session.mentorProfileId), refreshSessions, refreshSessions);

  const upcoming = view === "upcoming";
  const sessions = sessionsData[view];
  const feedbackSession = sessionsData.past.find((session) => session.id === feedbackBookingId);

  function openFeedback(session) {
    setFeedbackBookingId(session.id);
    void refreshSessions();
  }

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="My Sessions" description="Check your bookings, manage upcoming sessions, and revisit feedback." />
      <div className={styles.switcher} role="group" aria-label="Session history views">
        <button type="button" aria-pressed={upcoming} onClick={() => setView("upcoming")}>
          <CalendarIcon size={16} aria-hidden="true" /> Upcoming {!isLoading && !error && `(${sessionsData.upcoming.length})`}
        </button>
        <button type="button" aria-pressed={!upcoming} onClick={() => setView("past")}>
          <Clock size={16} aria-hidden="true" /> Past {!isLoading && !error && `(${sessionsData.past.length})`}
        </button>
      </div>
      {isLoading ? <LoadingSkeleton kind="sessions" label="Loading your sessions" /> : error ? (
        <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
          <p role="alert">{error}</p>
          <div><button type="button" className={styles.secondary} onClick={() => void fetchSessions()}>Try again</button></div>
        </div>
      ) : (
        <section className={styles.stack} aria-label={upcoming ? "Upcoming sessions" : "Past sessions"} key={view}>
          {sessions.length ? sessions.map((session) => (
            <SessionCard key={session.id} session={session} isUpcoming={upcoming}
              onFeedbackClick={openFeedback} onSessionUpdated={refreshSessions} />
          )) : (
            <div className={`${styles.panel} ${styles.panelPadding}`}>
              <EmptyState icon={upcoming ? Video : Clock}
                title={upcoming ? "No upcoming sessions" : "No past sessions"}
                subtitle={upcoming ? "Book a session with a mentor to get started." : "Your past bookings and feedback will appear here."} />
              {upcoming && <div className="pb-2 text-center"><Link className={styles.primary} href="/mentee/find-mentors">Explore Mentors</Link></div>}
            </div>
          )}
        </section>
      )}
      {feedbackBookingId && (feedbackSession ? (
        <FeedbackModal session={feedbackSession} onClose={() => setFeedbackBookingId(null)} onRefresh={refreshSessions} />
      ) : !isLoading && (
        <SessionFeedbackModal bookingId={feedbackBookingId} onClose={() => setFeedbackBookingId(null)} />
      ))}
    </div>
  );
}
