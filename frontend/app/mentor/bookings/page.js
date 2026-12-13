"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  Users,
  Video,
  LinkIcon,
  Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { feedbackApi, mentorBookingApi, resolveUploadUrl } from "../../../lib/api";
import { canJoinSession, joinDisabledReason } from "../../../lib/sessionUtils";
import { isRefundActive, refundProgressLabel, refundSpeedLabel, refundStatusLabel } from "../../../lib/refundStatus";
import useRefundStatusRefresh from "../../../hooks/useRefundStatusRefresh";
import useSocket from "../../../lib/useSocket";
import useAuthStore from "../../../store/useAuthStore";
import { toast } from "sonner";
import MentorBookingDetailsModal from "../../../components/mentor/MentorBookingDetailsModal";
import SessionFeedbackModal from "../../../components/shared/SessionFeedbackModal";

import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

/* ── helpers (matching AvailabilityCalendar) ─────────────────────── */

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isPastDate(date) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return target < today;
}

function isTodayDate(date) {
  const now = new Date();
  return (
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  );
}

function generateCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startPad = firstDay.getDay();
  const days = [];
  for (let i = 0; i < startPad; i++) days.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push(new Date(year, month, d));
  }
  return days;
}

const SESSION_STATUSES = {
  CONFIRMED: { label: "Scheduled" },
  PAYMENT_PENDING: { label: "Payment pending", tone: "warning" },
  IN_PROGRESS: { label: "In progress" },
  COMPLETED: { label: "Completed", tone: "success" },
  RESCHEDULE_REQUESTED: { label: "Reschedule requested", tone: "warning" },
  RESCHEDULE_ACCEPTED: { label: "Rescheduled" },
  RESCHEDULE_REJECTED: { label: "Reschedule rejected", tone: "error" },
  CANCELLED_BY_MENTOR: { label: "Cancelled (mentor)", tone: "error" },
  CANCELLED_BY_MENTEE: { label: "Cancelled (mentee)", tone: "error" },
  NO_SHOW_MENTOR: { label: "No-show (mentor)", tone: "error" },
  NO_SHOW_MENTEE: { label: "No-show (mentee)", tone: "error" },
  REFUND_INITIATED: { label: "Refund requested", tone: "warning" },
  REFUND_COMPLETED: { label: "Refunded", tone: "success" },
};

function getStatusBadge(status, refundStatus) {
  const style = SESSION_STATUSES[status];
  const label = (status === "REFUND_INITIATED" && refundStatusLabel(refundStatus)) || style?.label || status?.replaceAll("_", " ") || "Status unavailable";
  return (
    <span className={styles.badge} data-tone={style?.tone}>
      {label}
    </span>
  );
}

/* ── Skeleton ────────────────────────────────────────────────────── */

function CalendarSkeleton() {
  return (
    <div className="border border-[var(--rule)] bg-[var(--surface)] overflow-hidden animate-pulse">
      <div className="flex items-center justify-between px-3 py-4 sm:px-5 border-b border-[var(--rule)]">
        <div className="h-10 w-10 bg-gray-200" />
        <div className="flex flex-col items-center gap-2">
          <div className="h-7 w-24 sm:w-40 bg-gray-200 rounded" />
          <div className="h-3 w-20 sm:w-32 bg-gray-200 rounded" />
        </div>
        <div className="h-10 w-10 bg-gray-200" />
      </div>
      <div className="grid grid-cols-7 border-b border-[var(--rule)]">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="h-10 border-r border-[var(--rule)] bg-[var(--tint)]" />
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={i} className="h-[96px] border-b border-r border-[var(--rule)] flex flex-col p-2.5">
            <div className="h-5 w-5 bg-gray-200 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="border border-[var(--rule)] bg-[var(--surface)] p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-full bg-gray-200 shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-24 bg-gray-200" />
              <div className="h-3 w-12 bg-gray-200" />
            </div>
          </div>
          <div className="h-3 w-full bg-gray-200" />
          <div className="h-3 w-3/4 bg-gray-200" />
          <div className="flex flex-wrap gap-2">
            <div className="h-9 flex-1 bg-gray-200" />
            <div className="h-9 flex-1 bg-gray-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Upcoming Session Card (Sidebar) ─────────────────────────────── */

function UpcomingSessionCard({ session, onViewDetails }) {
  const router = useRouter();
  const startDate = new Date(session.startTime);
  const endDate = new Date(session.endTime);

  return (
    <div className="border border-[var(--rule)] bg-[var(--surface)] p-4 transition-transform hover:-translate-y-0.5">
      <div className="flex items-center gap-3 mb-3">
        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-[var(--rule)] bg-[var(--tint)]">
          {session.mentee?.profilePicture ? (
            <img src={resolveUploadUrl(session.mentee.profilePicture)} alt={session.mentee.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm font-bold text-[var(--muted)]">
              {session.mentee?.name?.charAt(0) || "M"}
            </div>
          )}
        </div>
        <h4 className="min-w-0 truncate text-sm font-extrabold text-[var(--ink)]">{session.mentee?.name || "Mentee"}</h4>
      </div>
      <p className="text-sm font-bold text-[var(--ink)] mb-2 line-clamp-1">{session.serviceName}</p>
      <div className="space-y-1 mb-3">
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <CalendarIcon size={13} className="text-[var(--muted)] shrink-0" />
          <span className="font-semibold">{format(startDate, "d MMM yyyy")}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <Clock size={13} className="text-[#715018] shrink-0" />
          <span className="font-semibold">{format(startDate, "h:mm a")} - {format(endDate, "h:mm a")}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <Video size={13} className="text-[var(--muted)] shrink-0" />
          <span className="font-semibold">{session.durationMinutes} mins</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          disabled={!canJoinSession(session.startTime, session.endTime)}
          onClick={() => {
            if (session.meetingLink) router.push(`/meeting/${session.id}`);
            else toast.info("Meeting link will be available soon.");
          }}
          className={`flex-1 border border-[var(--rule)] px-3 py-2 text-xs font-bold text-white motion-safe:transition-colors ${
            canJoinSession(session.startTime, session.endTime)
              ? "bg-[var(--ink)] cursor-pointer"
              : "bg-gray-400 opacity-60 cursor-not-allowed"
          }`}
          title={!canJoinSession(session.startTime, session.endTime) ? joinDisabledReason(session.startTime) : ""}
        >
          {canJoinSession(session.startTime, session.endTime) ? "Join" : joinDisabledReason(session.startTime)}
        </button>
        <button
          onClick={() => onViewDetails(session)}
          className="flex-1 border border-[var(--rule)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--ink)] motion-safe:transition-colors cursor-pointer"
        >
          Details
        </button>
      </div>
    </div>
  );
}

/* ── Day Session Card (Bottom Panel) ─────────────────────────────── */

function DaySessionCard({ session, onViewDetails, onWriteFeedback }) {
  const router = useRouter();
  const startDate = new Date(session.startTime);
  const endDate = new Date(session.endTime);
  const refund = session.latestRefund;
  const refundInBadge = session.status === "REFUND_INITIATED" ||
    (session.status === "REFUND_COMPLETED" && refund?.status === "SUCCEEDED");
  const refundDetail = refund && (refundInBadge
    ? (refund.status !== "FAILED" && refundSpeedLabel(refund.processedSpeed || refund.acceptedSpeed))
    : refundProgressLabel(refund));

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 border border-[var(--rule)] bg-[var(--surface)] p-5 ">
      <div className="h-14 w-14 shrink-0 overflow-hidden border border-[var(--rule)] bg-[var(--tint)]">
        {session.mentee?.profilePicture ? (
          <img src={resolveUploadUrl(session.mentee.profilePicture)} alt={session.mentee.name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[var(--muted)]">
            {session.mentee?.name?.charAt(0) || "M"}
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <h4 className="text-base font-extrabold text-[var(--ink)]">{session.serviceName}</h4>
          {getStatusBadge(session.status, refund?.status)}
          {refundDetail && <span className="text-xs font-semibold text-[var(--muted)]">{refundDetail}</span>}
        </div>
        <p className="text-sm text-[var(--muted)] font-medium flex items-center gap-1 mb-1">
          <Users size={14} className="text-[var(--muted)]" />
          {session.mentee?.name || "Mentee"}
        </p>
        <span className="flex items-center gap-1 text-xs text-[var(--muted)]">
          <Clock size={13} className="text-[var(--muted)]" />
          {format(startDate, "h:mm a")} - {format(endDate, "h:mm a")}
        </span>
        {session.purposeOfCall && (
          <div className="mt-3 border border-dashed border-[var(--rule)] bg-[var(--surface)] px-3 py-2">
            <p className="text-xs text-[var(--muted)] leading-relaxed line-clamp-2">{session.purposeOfCall}</p>
          </div>
        )}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={() => onViewDetails(session)}>Details</button>
        {session.status === "COMPLETED" ? (
          <button type="button" className={styles.primary} onClick={() => onWriteFeedback(session.id)}>
            {session.feedbackSubmitted ? "View feedback" : "Write feedback"}
          </button>
        ) : (
          <button
            disabled={!canJoinSession(session.startTime, session.endTime)}
            onClick={() => {
              if (session.meetingLink) router.push(`/meeting/${session.id}`);
              else toast.info("Meeting link will be available soon.");
            }}
            className={styles.primary}
            title={!canJoinSession(session.startTime, session.endTime) ? joinDisabledReason(session.startTime) : ""}
          >
            <LinkIcon size={15} aria-hidden="true" />
            {canJoinSession(session.startTime, session.endTime) ? "Join Meeting" : joinDisabledReason(session.startTime)}
          </button>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════════════════════════════ */

export default function MentorSessionsPage() {
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(formatLocalDate(now));
  const [loading, setLoading] = useState(true);
  const [calendarSessions, setCalendarSessions] = useState([]);
  const [upcomingSessions, setUpcomingSessions] = useState([]);
  const [detailsSession, setDetailsSession] = useState(null);
  const [pendingFeedback, setPendingFeedback] = useState([]);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackBookingId, setFeedbackBookingId] = useState(null);
  const mentorProfileId = useAuthStore((state) => state.user?.mentorProfileId);
  const sessionsRequest = useRef(null);
  const feedbackRequest = useRef(null);

  /* ── fetch ────────────────────────────────────────────────────── */

  const fetchSessions = useCallback(async ({ background = false } = {}) => {
    sessionsRequest.current?.abort();
    const controller = new AbortController();
    sessionsRequest.current = controller;
    const { signal } = controller;
    if (!background) setLoading(true);

    try {
      const res = await mentorBookingApi.getSessions({ month: calMonth + 1, year: calYear, signal });
      if (signal.aborted) return;
      setCalendarSessions(res.data?.calendarSessions || []);
      setUpcomingSessions(res.data?.upcomingSessions || []);
    } catch (e) {
      if (signal.aborted) return;
      if (!background) toast.error("Failed to load sessions");
      console.error(e);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [calMonth, calYear]);

  const refreshSessions = useCallback(() => fetchSessions({ background: true }), [fetchSessions]);
  const refreshFeedback = useCallback(async () => {
    feedbackRequest.current?.abort();
    const request = new AbortController();
    feedbackRequest.current = request;
    try {
      const { data } = await feedbackApi.listPending({ signal: request.signal });
      if (request.signal.aborted) return;
      setPendingFeedback(data?.sessions || []);
      setFeedbackError("");
    } catch {
      if (!request.signal.aborted) setFeedbackError("Couldn’t load outstanding feedback.");
    }
  }, []);

  useEffect(() => {
    setFeedbackBookingId(new URLSearchParams(window.location.search).get("feedback"));
    void refreshFeedback();
    window.addEventListener("focus", refreshFeedback);
    return () => {
      feedbackRequest.current?.abort();
      window.removeEventListener("focus", refreshFeedback);
    };
  }, [refreshFeedback]);

  function refreshAfterFeedback() {
    void refreshFeedback();
    void refreshSessions();
  }

  useRefundStatusRefresh(!loading && calendarSessions.some((session) => isRefundActive(session.latestRefund)), refreshSessions);

  useEffect(() => {
    void fetchSessions();
    window.addEventListener("focus", refreshSessions);
    return () => {
      sessionsRequest.current?.abort();
      window.removeEventListener("focus", refreshSessions);
    };
  }, [fetchSessions, refreshSessions]);

  useSocket(mentorProfileId, refreshSessions, refreshSessions);

  /* ── calendar nav (same pattern as AvailabilityCalendar) ─────── */

  const prevMonth = () => {
    if (calMonth === 0) { setCalYear((y) => y - 1); setCalMonth(11); }
    else setCalMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 11) { setCalYear((y) => y + 1); setCalMonth(0); }
    else setCalMonth((m) => m + 1);
  };

  const calDays = generateCalendarDays(calYear, calMonth);
  const monthLabel = new Date(calYear, calMonth).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  /* ── derived data ────────────────────────────────────────────── */

  // Count sessions per date from actual data
  const sessionCountByDate = useMemo(() => {
    const map = {};
    for (const s of calendarSessions) {
      const d = formatLocalDate(new Date(s.startTime));
      map[d] = (map[d] || 0) + 1;
    }
    return map;
  }, [calendarSessions]);

  // Sessions for selected date
  const sessionsForSelectedDate = useMemo(() => {
    return calendarSessions.filter((s) => {
      const sDate = formatLocalDate(new Date(s.startTime));
      return sDate === selectedDate;
    });
  }, [calendarSessions, selectedDate]);

  const selectedDateDisplay = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

  /* ── calendar click ──────────────────────────────────────────── */

  const handleDateClick = (date) => {
    setSelectedDate(formatLocalDate(date));
  };

  /* ── render ──────────────────────────────────────────────────── */

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Sessions" description="Check your schedule, open booking details, and join upcoming sessions." />

      {(pendingFeedback.length > 0 || feedbackError) && (
        <section id="pending-feedback" className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
          <div>
            <h2 className={styles.sectionTitle}>Feedback to write</h2>
            <p className={styles.muted}>Submit feedback for each completed booking to make its earnings eligible for release.</p>
          </div>
          {feedbackError && <div className={styles.actions}>
            <p role="alert">{feedbackError}</p>
            <button type="button" className={styles.secondary} onClick={refreshFeedback}>Try again</button>
          </div>}
          {pendingFeedback.length > 0 && <ul className={styles.stack}>
            {pendingFeedback.map((session) => (
              <li key={session.bookingId} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-3">
                <div>
                  <p className="font-bold">{session.menteeName || "Mentee"}</p>
                  <p className={styles.muted}>{session.serviceName} · {format(new Date(session.startTime), "d MMM yyyy")}</p>
                </div>
                <button type="button" className={styles.secondary} aria-label={session.menteeName ? `Write feedback for ${session.menteeName}` : undefined}
                  onClick={() => setFeedbackBookingId(session.bookingId)}>Write feedback</button>
              </li>
            ))}
          </ul>}
        </section>
      )}

      <div className={styles.sessionsGrid}>
        <div className={styles.sessionsCalendar}>
          {loading ? (
            <CalendarSkeleton />
          ) : (
            <div
              className={styles.panel}
            >
              {/* Month navigation */}
              <div className={styles.calendarNav}>
                <button
                  onClick={prevMonth}
                  aria-label="Previous month"
                  className={styles.calendarArrow}
                >
                  <ChevronLeft size={18} strokeWidth={3} />
                </button>
                <div className="text-center">
                  <h3 className="text-xl font-black text-[var(--ink)]">{monthLabel}</h3>
                  <p className="text-xs font-medium text-[var(--muted)] mt-0.5">
                    Select a date to see sessions
                  </p>
                </div>
                <button
                  onClick={nextMonth}
                  aria-label="Next month"
                  className={styles.calendarArrow}
                >
                  <ChevronRight size={18} strokeWidth={3} />
                </button>
              </div>

              {/* Day headers */}
              <div className="grid grid-cols-7 border-t border-[var(--rule)]">
                {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                  <div
                    key={d}
                    className="text-center text-[11px] font-bold text-[var(--muted)] py-3 border-b border-[var(--rule)]"
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* Calendar grid */}
              <div className="grid grid-cols-7">
                {calDays.map((date, idx) => {
                  if (!date) {
                    return (
                      <div key={`pad-${idx}`} className={`${styles.calendarCell} border-b border-r border-[var(--rule)]`} />
                    );
                  }

                  const dateStr = formatLocalDate(date);
                  const sessionCount = sessionCountByDate[dateStr] || 0;
                  const hasSessions = sessionCount > 0;
                  const unavailable = isPastDate(date) && !hasSessions;
                  const today = isTodayDate(date);
                  const isSelected = dateStr === selectedDate;

                  return (
                    <button
                      key={dateStr}
                      onClick={() => handleDateClick(date)}
                      aria-current={today ? "date" : undefined}
                      aria-pressed={isSelected}
                      aria-label={`${format(date, "EEEE d MMMM yyyy")}, ${sessionCount} ${sessionCount === 1 ? "session" : "sessions"}`}
                      disabled={unavailable}
                      className={`${styles.calendarCell} relative flex flex-col items-start justify-start px-1 py-1 sm:px-2 border-b border-r border-[var(--rule)] motion-safe:transition-colors group ${
                        unavailable
                          ? "opacity-35 cursor-not-allowed"
                          : "hover:bg-[var(--tint)] cursor-pointer"
                      } ${hasSessions ? "bg-[var(--tint)]" : ""} ${
                        today && !isSelected ? "bg-[var(--gold-tint)]" : ""
                      } ${
                        isSelected
                          ? "bg-[var(--tint)] ring-2 ring-inset ring-[var(--accent)]"
                          : ""
                      }`}
                    >
                      {/* Date number */}
                      <span
                        className={`text-sm font-bold ${
                          today
                            ? "size-5 sm:size-7 flex items-center justify-center bg-[var(--soft)] text-[var(--ink)]"
                            : isSelected
                            ? "size-5 sm:size-7 flex items-center justify-center bg-[var(--ink)] text-white"
                            : hasSessions
                            ? "text-[var(--accent)] font-black"
                            : "text-[var(--muted)]"
                        }`}
                      >
                        {date.getDate()}
                      </span>

                      {hasSessions && (
                        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold text-[var(--accent)]">
                          {sessionCount}<span className={styles.calendarCount}> {sessionCount === 1 ? "session" : "sessions"}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 border-t border-[var(--rule)] sm:px-5">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[var(--soft)] border border-[var(--rule)]" />
                  <span className="text-xs font-semibold text-[var(--muted)]">Today</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[var(--ink)]" />
                  <span className="text-xs font-semibold text-[var(--muted)]">Has sessions</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-gray-300" />
                  <span className="text-xs font-semibold text-[var(--muted)]">Past with no sessions</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Upcoming Sessions Sidebar ─────────────────────────── */}
        <div className={`${styles.sessionsUpcoming} ${styles.panel}`}>
          <div className="flex items-center gap-2 border-b border-[var(--rule)] bg-[var(--gold-tint)] px-5 py-4">
            <CalendarIcon size={18} className="text-[var(--ink)]" />
            <h3 className="text-lg font-black text-[var(--ink)]">Upcoming Sessions</h3>
          </div>
          <div className="p-4 lg:max-h-[35rem] lg:overflow-y-auto">
            {loading ? (
              <SidebarSkeleton />
            ) : upcomingSessions.length > 0 ? (
              <div className="space-y-4">
                {upcomingSessions.map((session) => (
                  <UpcomingSessionCard key={session.id} session={session} onViewDetails={(s) => setDetailsSession(s)} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="mb-3 rounded-full bg-[var(--tint)] p-3">
                  <Video size={22} className="text-[var(--muted)]" />
                </div>
                <h4 className="text-sm font-bold text-[var(--ink)]">No upcoming sessions</h4>
                <p className="mt-1 text-xs text-[var(--muted)]">Sessions will appear here once mentees book.</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Selected Date Sessions Panel ───────────────────────── */}
        <div className={`${styles.sessionsDay} ${styles.panel}`}>
          <div className="flex items-center gap-2 border-b border-[var(--rule)] bg-[var(--gold-tint)] px-6 py-4">
            <CalendarIcon size={18} className="text-[var(--ink)]" />
            <h3 className="text-lg font-black text-[var(--ink)]">
              Sessions on {selectedDateDisplay}
            </h3>
          </div>
          <div className="p-3 sm:p-5">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
              </div>
            ) : sessionsForSelectedDate.length > 0 ? (
              <div className="space-y-4">
                {sessionsForSelectedDate.map((session) => (
                  <DaySessionCard key={session.id} session={session} onViewDetails={setDetailsSession} onWriteFeedback={setFeedbackBookingId} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="mb-3 rounded-full bg-[var(--tint)] p-3">
                  <CalendarIcon size={22} className="text-[var(--muted)]" />
                </div>
                <h4 className="text-sm font-bold text-[var(--ink)]">No sessions on this date</h4>
                <p className="mt-1 text-xs text-[var(--muted)]">Dates with bookings show a session count.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Details Modal */}
      {detailsSession && (
        <MentorBookingDetailsModal
          session={detailsSession}
          mentee={detailsSession.mentee}
          onClose={() => setDetailsSession(null)}
          onSessionUpdated={refreshAfterFeedback}
        />
      )}

      {feedbackBookingId && <SessionFeedbackModal key={feedbackBookingId} bookingId={feedbackBookingId} mode="write"
        onClose={() => setFeedbackBookingId(null)} onSubmitted={refreshAfterFeedback} />}

    </div>
  );
}
