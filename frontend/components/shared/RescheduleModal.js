"use client";

import LoadingSkeleton from "./LoadingSkeleton";
import { useState, useEffect, useMemo } from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import { v2Api } from "../../lib/api";
import { format, addDays } from "date-fns";
import { toast } from "sonner";

import WorkspaceDialog from "./WorkspaceDialog";
import styles from "./Workspace.module.css";

const timeZone = "Asia/Kolkata";
const formatSessionTime = (time) => new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(time)) + " IST";
const formatSessionDate = (time) => new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(new Date(time));

/**
 * Shared Reschedule Modal — used by both mentee and mentor flows.
 *
 * Props:
 *  - session: { id, mentorProfileId, mentorServiceId, startTime, endTime, ... }
 *  - onClose: () => void
 *  - onSuccess: () => void  — called after successful reschedule
 */
export default function RescheduleModal({ session, onClose, onSuccess }) {
  const [selectedDate, setSelectedDate] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [error, setError] = useState("");
  const bookingId = session.id;
  const sessionMentorId = session.mentorProfileId || session.mentor?.id;
  const sessionServiceId = session.mentorServiceId || session.service?.id;

  // Generate the next 14 dates for the picker.
  const dateOptions = useMemo(() => {
    const dates = [];
    const todayInIndia = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const today = new Date(todayInIndia + 'T12:00:00');
    for (let i = 0; i <= 14; i++) {
      dates.push(addDays(today, i));
    }
    return dates;
  }, []);

  useEffect(() => {
    if (!selectedDate) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchSlots() {
      setLoadingSlots(true);
      setSelectedSlot(null);
      setSlots([]);
      setError("");
      try {
        let mentorId = sessionMentorId;
        let serviceId = sessionServiceId;
        if (!mentorId || !serviceId) {
          const response = await v2Api.getBooking(bookingId, { signal });
          const booking = response.data?.booking;
          mentorId ||= booking?.mentor?.id;
          serviceId ||= booking?.service?.id;
        }
        if (!mentorId || !serviceId) {
          throw new Error("This booking’s mentor service could not be found. Contact support for help rescheduling.");
        }
        const res = await v2Api.getSlots(mentorId, {
          serviceId,
          rescheduleBookingId: bookingId,
          date: format(selectedDate, "yyyy-MM-dd"),
        }, { signal });
        if (!signal.aborted) setSlots((res.data?.slots || []).filter((slot) => Date.parse(slot.startTime) !== Date.parse(session.startTime)));
      } catch (err) {
        if (!signal.aborted) setError(err.message || "Failed to load available slots");
      } finally {
        if (!signal.aborted) setLoadingSlots(false);
      }
    }

    void fetchSlots();
    return () => controller.abort();
  }, [bookingId, selectedDate, sessionMentorId, sessionServiceId, session.startTime]);

  const handleReschedule = async () => {
    if (!selectedSlot || loadingSlots || rescheduling) return;

    try {
      setRescheduling(true);
      setError("");
      await v2Api.rescheduleBooking(bookingId, {
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
      });
      toast.success("Session rescheduled successfully!");
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to reschedule session");
      toast.error(err.message || "Failed to reschedule");
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <WorkspaceDialog title="Reschedule session" description="Choose a new date and time. Your existing payment carries over."
      onClose={onClose} busy={rescheduling}>
      <div className={`${styles.dialogBody} ${styles.stack} min-h-0 overflow-y-auto`}>
          {/* Current session info */}
          <div className="border border-[var(--rule)] bg-[var(--tint)] p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-2">
              Current Schedule
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                <CalendarIcon size={14} className="text-[#72521f]" />
                {formatSessionDate(session.startTime)}
              </div>
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                <Clock size={14} className="text-[#3B82F6]" />
                {formatSessionTime(session.startTime)}
              </div>
            </div>
          </div>

          {/* Date Picker — horizontal scroll */}
          <div>
            <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-[var(--muted)]">
              Select New Date
            </p>
            <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-hide">
              {dateOptions.map((date) => {
                const isSelected =
                  selectedDate &&
                  format(date, "yyyy-MM-dd") ===
                    format(selectedDate, "yyyy-MM-dd");
                return (
                  <button
                    key={date.toISOString()}
                    disabled={rescheduling}
                    onClick={() => {
                      if (isSelected) return;
                      setSelectedSlot(null);
                      setSlots([]);
                      setLoadingSlots(true);
                      setSelectedDate(date);
                    }}
                    className={`flex flex-col items-center border border-[var(--rule)] px-4 py-3 min-w-[72px] motion-safe:transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[var(--ink)] text-white "
                        : "bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--tint)] "
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase">
                      {format(date, "EEE")}
                    </span>
                    <span className="text-lg font-extrabold leading-tight">
                      {format(date, "d")}
                    </span>
                    <span className="text-[10px] font-semibold">
                      {format(date, "MMM")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Available Slots */}
          {selectedDate && (
            <div>
              <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-[var(--muted)]">
                Available Slots — {format(selectedDate, "EEE, MMM d")}
              </p>

              {loadingSlots ? (
                <LoadingSkeleton kind="slots" label="Loading time slots" />
              ) : slots.length === 0 ? !error && (
                <div className="border border-dashed border-[var(--rule)] bg-[var(--tint)] p-6 text-center">
                  <CalendarIcon className="mx-auto h-8 w-8 text-gray-300 mb-2" />
                  <p className="text-sm font-bold text-[var(--muted)]">
                    No available slots on this date
                  </p>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Try a different date
                  </p>
                </div>
              ) : (
                <div className={styles.workspaceSummary}>
                  {slots.map((slot) => {
                    const isSelected =
                      selectedSlot?.startTime === slot.startTime;
                    return (
                      <button
                        key={slot.startTime}
                        onClick={() => setSelectedSlot(slot)}
                        aria-pressed={isSelected}
                        className={`border border-[var(--rule)] px-3 py-2.5 text-center motion-safe:transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[var(--ink)] text-white "
                            : "bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--tint)] "
                        }`}
                      >
                        <span className="text-sm font-bold">
                          {formatSessionTime(slot.startTime)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 border border-[#EF4444] bg-[#FEE2E2] px-4 py-3">
              <AlertCircle size={16} className="text-[#EF4444] shrink-0" />
              <p className="text-xs font-bold text-[#991B1B]">{error}</p>
            </div>
          )}

          {/* Selected slot summary */}
          {selectedSlot && (
            <div className="flex items-center gap-2 border border-[#22C55E] bg-[#DCFCE7] px-4 py-3">
              <CheckCircle size={16} className="text-[#214e34] shrink-0" />
              <p className="text-xs font-bold text-[#166534]">
                New time:{" "}
                {formatSessionDate(selectedSlot.startTime)} at{" "}
                {formatSessionTime(selectedSlot.startTime)} –{" "}
                {formatSessionTime(selectedSlot.endTime)}
              </p>
            </div>
          )}
        </div>

      <div className={styles.dialogActions}>
        <button type="button" onClick={onClose} disabled={rescheduling} className={styles.secondary}>Cancel</button>
        <button type="button" onClick={handleReschedule} disabled={!selectedSlot || loadingSlots || rescheduling} className={styles.primary}>
          {rescheduling ? "Rescheduling…" : "Confirm reschedule"}
        </button>
      </div>
    </WorkspaceDialog>
  );
}
