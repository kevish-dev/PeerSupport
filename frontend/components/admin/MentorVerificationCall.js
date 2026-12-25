"use client";

import LoadingSkeleton from "../shared/LoadingSkeleton";
import { useState, useEffect } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { adminApi } from "../../lib/api";
import { useMaintenanceStore } from "../../store/useMaintenanceStore";
import { SearchInput } from "./devclub/search-input";

const STATUS_COLORS = {
  SCHEDULED: "border-blue-900/50 bg-blue-950/20 text-blue-400",
  COMPLETED: "border-emerald-900/50 bg-emerald-950/20 text-emerald-400",
  CANCELLED: "border-zinc-800 bg-zinc-900/50 text-zinc-400",
  NO_SHOW: "border-red-900/50 bg-red-950/20 text-red-400",
  RESCHEDULED: "border-orange-900/50 bg-orange-950/20 text-orange-400",
};

const formatDate = (v) => {
  if (!v) return "-";
  try {
    return new Date(v).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return v;
  }
};

export default function MentorVerificationCall({ mentorProfileId }) {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [selectedCallId, setSelectedCallId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const maintenance = useMaintenanceStore((state) => state.status?.active);

  // Form state
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState(15);
  const [notes, setNotes] = useState("");

  const loadCalls = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getVerificationCallsForMentor(mentorProfileId);
      setCalls(res.data);
    } catch (err) {
      toast.error("Failed to load verification calls");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCalls();
  }, [mentorProfileId]);

  const activeCall = calls.find((c) => c.status === "SCHEDULED");

  const openSchedule = () => {
    setDate("");
    setTime("");
    setDuration(15);
    setNotes("");
    setShowRescheduleModal(false);
    setShowScheduleModal(true);
  };

  const openReschedule = (call) => {
    if (!call) return;
    const start = new Date(call.startsAt);
    setDate(format(start, "yyyy-MM-dd"));
    setTime(format(start, "HH:mm"));
    const end = new Date(call.endsAt);
    const durationMins = Math.round((end - start) / 60000);
    setDuration(durationMins);
    setNotes(call.notes || "");
    setSelectedCallId(call.id);
    setShowScheduleModal(false);
    setShowRescheduleModal(true);
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!date || !time) return toast.error("Date and time are required");
    
    const startsAt = new Date(`${date}T${time}:00`).toISOString();
    
    setIsSubmitting(true);
    try {
      await adminApi.scheduleVerificationCall({
        mentorProfileId,
        startsAt,
        durationMinutes: parseInt(duration),
        notes,
      });
      toast.success("Verification call scheduled");
      setShowScheduleModal(false);
      loadCalls();
    } catch (err) {
      toast.error(err.message || "Failed to schedule call");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!date || !time) return toast.error("Date and time are required");
    
    const startsAt = new Date(`${date}T${time}:00`).toISOString();
    
    setIsSubmitting(true);
    try {
      await adminApi.rescheduleVerificationCall(selectedCallId, {
        startsAt,
        durationMinutes: parseInt(duration),
        notes,
      });
      toast.success("Verification call rescheduled");
      setShowRescheduleModal(false);
      loadCalls();
    } catch (err) {
      toast.error(err.message || "Failed to reschedule call");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusAction = async (callId, action) => {
    setIsSubmitting(true);
    try {
      if (action === 'complete') await adminApi.completeVerificationCall(callId);
      if (action === 'cancel') await adminApi.cancelVerificationCall(callId);
      if (action === 'no-show') await adminApi.markVerificationNoShow(callId);
      
      toast.success(`Call marked as ${action}`);
      loadCalls();
    } catch (err) {
      toast.error(err.message || `Failed to ${action} call`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSkeleton kind="rows" count={2} label="Loading calls" />;
  }

  return (
    <div className="space-y-4">
      {/* Active Call Section */}
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold text-zinc-900 dark:text-white uppercase tracking-wider">Verification Call</h4>
        {!activeCall && (
          <button
            onClick={openSchedule}
            disabled={maintenance || isSubmitting}
            className="rounded-md bg-zinc-900 dark:bg-white px-3 py-1.5 text-[10px] font-semibold text-white dark:text-black hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors shadow-xs cursor-pointer"
          >
            Schedule Call
          </button>
        )}
      </div>

      {activeCall ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/30 p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={`inline-block rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${STATUS_COLORS[activeCall.status]}`}>
                  {activeCall.status}
                </span>
                <span className="text-xs text-zinc-900 dark:text-white font-semibold">{formatDate(activeCall.startsAt)}</span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Scheduled by: {activeCall.scheduledBy?.name}</p>
            </div>
            {activeCall.meetingLink && (
              <a 
                href={activeCall.meetingLink} 
                target="_blank" 
                rel="noreferrer"
                className="rounded-md border border-blue-900/50 bg-blue-950/30 px-3 py-1.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-900/50 transition-colors"
              >
                Join Google Meet
              </a>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <button
              onClick={() => handleStatusAction(activeCall.id, 'complete')}
              disabled={maintenance || isSubmitting}
              className="rounded-md border border-emerald-900/50 px-3 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer"
            >
              Mark Completed
            </button>
            <button
              onClick={() => handleStatusAction(activeCall.id, 'no-show')}
              disabled={maintenance || isSubmitting}
              className="rounded-md border border-orange-900/50 px-3 py-1 text-[10px] font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 transition-colors cursor-pointer"
            >
              Mark No-Show
            </button>
            <button
              onClick={() => openReschedule(activeCall)}
              disabled={maintenance || isSubmitting}
              className="rounded-md border border-blue-900/50 px-3 py-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
            >
              Reschedule
            </button>
            <button
              onClick={() => handleStatusAction(activeCall.id, 'cancel')}
              disabled={maintenance || isSubmitting}
              className="rounded-md border border-red-900/50 px-3 py-1 text-[10px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        calls.length > 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">No active scheduled calls.</p>
        ) : (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Never scheduled.</p>
        )
      )}

      {/* Call History */}
      {calls.length > 0 && (
        <div className="mt-6">
          <h5 className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2">History</h5>
          <div className="space-y-2">
            {calls.map(call => (
              <div key={call.id} className="flex items-center justify-between py-2 border-b border-zinc-200 dark:border-zinc-800/50 last:border-0">
                <div>
                  <span className={`inline-block mr-2 rounded border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${STATUS_COLORS[call.status]}`}>
                    {call.status}
                  </span>
                  <span className="text-xs text-zinc-700 dark:text-zinc-300">{formatDate(call.startsAt)}</span>
                </div>
                {call.meetingLink && (
                  <a href={call.meetingLink} target="_blank" rel="noreferrer" className="text-[10px] text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors">
                    Link
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(showScheduleModal || showRescheduleModal) && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-900">
          <h5 className="mb-4 text-sm font-semibold">
            {showScheduleModal ? "Schedule verification call" : "Reschedule call"}
          </h5>
          <form onSubmit={showScheduleModal ? handleScheduleSubmit : handleRescheduleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">Date</p>
                <SearchInput label="Call date" type="date" required autoFocus value={date} onChange={setDate} />
              </div>
              <div>
                <p className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">Time</p>
                <SearchInput label="Call time" type="time" required value={time} onChange={setTime} />
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">Duration</p>
              <SearchInput as="select" label="Call duration" value={duration} onChange={setDuration}>
                {[15, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
              </SearchInput>
            </div>
            <SearchInput as="textarea" label="Meeting notes" value={notes} onChange={setNotes} placeholder="Meeting notes (optional)" rows={3} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setShowScheduleModal(false); setShowRescheduleModal(false); }}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={maintenance || isSubmitting}
                className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {isSubmitting ? "Saving…" : "Confirm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
