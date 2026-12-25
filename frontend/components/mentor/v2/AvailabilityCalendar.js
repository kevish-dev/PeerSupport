"use client";

import LoadingSkeleton from "../../shared/LoadingSkeleton";
import { useState, useEffect, useCallback } from "react";
import { v2Api, mentorServiceApi } from "../../../lib/api";
import { toast } from "sonner";
import {
  Loader2, Plus, Trash2, ChevronLeft, ChevronRight, Copy, Repeat,
} from "lucide-react";

import WorkspaceDialog from "../../shared/WorkspaceDialog";
import styles from "../../shared/Workspace.module.css";

/* ── helpers ────────────────────────────────────────────────────── */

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

function isToday(date) {
  const now = new Date();
  return (
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  );
}

function formatDisplayDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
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

/** Generate time options in 30-min increments from 06:00 to 23:30 */
function generateTimeOptions() {
  const options = [];
  for (let h = 6; h < 24; h++) {
    for (const m of [0, 30]) {
      const hh = String(h).padStart(2, "0");
      const mm = String(m).padStart(2, "0");
      const val = `${hh}:${mm}`;
      const hour12 = h > 12 ? h - 12 : h === 0 ? 12 : h;
      const ampm = h >= 12 ? "PM" : "AM";
      const label = `${String(hour12).padStart(2, "0")}:${mm} ${ampm}`;
      options.push({ value: val, label });
    }
  }
  return options;
}

const TIME_OPTIONS = generateTimeOptions();

/** Calendar column order — index matches Date.getDay(). */
const DAYS_OF_WEEK = [
  { value: "SUNDAY", short: "SUN" },
  { value: "MONDAY", short: "MON" },
  { value: "TUESDAY", short: "TUE" },
  { value: "WEDNESDAY", short: "WED" },
  { value: "THURSDAY", short: "THU" },
  { value: "FRIDAY", short: "FRI" },
  { value: "SATURDAY", short: "SAT" },
];

const dayOfWeekForDate = (date) => DAYS_OF_WEEK[date.getDay()].value;

/* ── main component ─────────────────────────────────────────────── */

export default function AvailabilityCalendar() {
  const [windows, setWindows] = useState([]);
  const [mentorServices, setMentorServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  const [formWindows, setFormWindows] = useState([]);

  // Drag-to-copy state
  const [dragSourceDate, setDragSourceDate] = useState(null);
  const [dragOverDate, setDragOverDate] = useState(null);
  const [copyModal, setCopyModal] = useState({ open: false, from: null, to: null });
  const [copying, setCopying] = useState(false);

  // Weekly recurring schedule
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [weeklyWindows, setWeeklyWindows] = useState([]);
  const [savingWeekly, setSavingWeekly] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [availRes, svcRes] = await Promise.all([
        v2Api.getAvailability(),
        mentorServiceApi.getMine(),
      ]);
      setWindows(availRes?.data?.windows || []);
      setMentorServices(svcRes?.data?.services || []);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  /* ── calendar helpers ────────────────────────────────────────── */

  // Build a map: dateStr -> count of windows
  const dateSlotCounts = {};
  for (const w of windows) {
    if (w.specificDate) {
      dateSlotCounts[w.specificDate] = (dateSlotCounts[w.specificDate] || 0) + 1;
    }
  }

  // Recurring windows apply to every matching weekday unless that date has its
  // own one-off override, which replaces the weekly schedule for that day.
  const recurringByDay = {};
  for (const w of windows) {
    if (!w.dayOfWeek) continue;
    recurringByDay[w.dayOfWeek] = (recurringByDay[w.dayOfWeek] || 0) + 1;
  }

  const slotCountForDate = (date, dateStr) =>
    dateSlotCounts[dateStr] ?? recurringByDay[dayOfWeekForDate(date)] ?? 0;

  const isRecurringDate = (date, dateStr) =>
    !dateSlotCounts[dateStr] && Boolean(recurringByDay[dayOfWeekForDate(date)]);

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

  /* ── modal logic ─────────────────────────────────────────────── */

  const openModal = (date) => {
    if (isPastDate(date)) {
      toast.error("You can't set availability in the past");
      return;
    }
    const dateStr = formatLocalDate(date);
    setSelectedDate(dateStr);

    const toFormWindow = (w) => ({
      startTime: w.startTime,
      endTime: w.endTime,
      mentorServiceIds: w.services?.map((s) => s.mentorServiceId) || [],
    });

    // Saving here writes a one-off override, so seed the form with whatever the
    // date currently resolves to — its own windows, else the weekly schedule.
    const existing = windows.filter((w) => w.specificDate === dateStr);
    const inherited = windows.filter((w) => w.dayOfWeek === dayOfWeekForDate(date));
    const source = existing.length > 0 ? existing : inherited;

    setFormWindows(
      source.length > 0
        ? source.map(toFormWindow)
        : [{ startTime: "09:00", endTime: "10:00", mentorServiceIds: [] }]
    );
    setModalOpen(true);
  };

  const addTimeFrame = () => {
    setFormWindows((prev) => [
      ...prev,
      { startTime: "10:00", endTime: "11:00", mentorServiceIds: [] },
    ]);
  };

  const removeTimeFrame = (idx) => {
    setFormWindows((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateTimeFrame = (idx, field, value) => {
    setFormWindows((prev) =>
      prev.map((w, i) => (i === idx ? { ...w, [field]: value } : w))
    );
  };

  const toggleService = (idx, msId) => {
    setFormWindows((prev) =>
      prev.map((w, i) => {
        if (i !== idx) return w;
        const has = w.mentorServiceIds.includes(msId);
        return {
          ...w,
          mentorServiceIds: has
            ? w.mentorServiceIds.filter((id) => id !== msId)
            : [...w.mentorServiceIds, msId],
        };
      })
    );
  };

  const handleSave = async () => {
    for (const fw of formWindows) {
      if (fw.mentorServiceIds.length === 0) {
        toast.error("Each time frame must have at least one service selected");
        return;
      }
    }
    if (!selectedDate) return;

    setSaving(true);
    try {
      const res = await v2Api.replaceAvailabilityForDate(
        selectedDate,
        formWindows.map((fw) => ({
          startTime: fw.startTime,
          endTime: fw.endTime,
          mentorServiceIds: fw.mentorServiceIds,
        }))
      );
      const updatedWindows = res?.data?.windows || [];
      setWindows((prev) => [
        ...prev.filter((w) => w.specificDate !== selectedDate),
        ...updatedWindows,
      ]);
      toast.success("Availability saved!");
      setModalOpen(false);
    } catch (e) {
      toast.error(e.message || "Failed to save availability");
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDay = async () => {
    if (!selectedDate) return;
    const windowsForDate = windows.filter((w) => w.specificDate === selectedDate);
    if (windowsForDate.length === 0) {
      toast.error("No availability to remove");
      return;
    }
    setSaving(true);
    try {
      await Promise.all(windowsForDate.map((w) => v2Api.deleteAvailabilityWindow(w.id)));
      setWindows((prev) => prev.filter((w) => w.specificDate !== selectedDate));
      toast.success("Availability removed");
      setModalOpen(false);
    } catch (e) {
      toast.error(e.message || "Failed to remove availability");
    } finally {
      setSaving(false);
    }
  };

  /* ── weekly recurring schedule ────────────────────────────────── */

  const openWeekly = () => {
    setWeeklyWindows(
      windows
        .filter((w) => w.dayOfWeek)
        .map((w) => ({
          dayOfWeek: w.dayOfWeek,
          startTime: w.startTime,
          endTime: w.endTime,
          mentorServiceIds: w.services?.map((s) => s.mentorServiceId) || [],
        }))
    );
    setWeeklyOpen(true);
  };

  const addWeeklyWindow = () => {
    setWeeklyWindows((prev) => [
      ...prev,
      { dayOfWeek: "MONDAY", startTime: "09:00", endTime: "10:00", mentorServiceIds: [] },
    ]);
  };

  const removeWeeklyWindow = (idx) => {
    setWeeklyWindows((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateWeeklyWindow = (idx, field, value) => {
    setWeeklyWindows((prev) =>
      prev.map((w, i) => (i === idx ? { ...w, [field]: value } : w))
    );
  };

  const toggleWeeklyService = (idx, msId) => {
    setWeeklyWindows((prev) =>
      prev.map((w, i) => {
        if (i !== idx) return w;
        const has = w.mentorServiceIds.includes(msId);
        return {
          ...w,
          mentorServiceIds: has
            ? w.mentorServiceIds.filter((id) => id !== msId)
            : [...w.mentorServiceIds, msId],
        };
      })
    );
  };

  const handleSaveWeekly = async () => {
    for (const w of weeklyWindows) {
      if (w.mentorServiceIds.length === 0) {
        toast.error("Each weekly time frame must have at least one service selected");
        return;
      }
      if (w.endTime <= w.startTime) {
        toast.error("End time must be after start time");
        return;
      }
    }

    setSavingWeekly(true);
    try {
      const res = await v2Api.replaceRecurringAvailability(weeklyWindows);
      const updated = res?.data?.windows || [];
      setWindows((prev) => [...prev.filter((w) => !w.dayOfWeek), ...updated]);
      toast.success(
        weeklyWindows.length === 0
          ? "Weekly schedule cleared"
          : "Weekly schedule saved"
      );
      setWeeklyOpen(false);
    } catch (e) {
      toast.error(e.message || "Failed to save weekly schedule");
      loadData();
    } finally {
      setSavingWeekly(false);
    }
  };

  /* ── drag-to-copy handlers ────────────────────────────────────── */

  const handleDragStart = (e, dateStr) => {
    setDragSourceDate(dateStr);
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData("text/plain", dateStr);
  };

  const handleDragOver = (e, dateStr) => {
    e.preventDefault();
    if (dateStr !== dragSourceDate) {
      e.dataTransfer.dropEffect = "copy";
      setDragOverDate(dateStr);
    }
  };

  const handleDragLeave = () => {
    setDragOverDate(null);
  };

  const handleDragEnd = () => {
    setDragSourceDate(null);
    setDragOverDate(null);
  };

  const handleDrop = (e, targetDateStr) => {
    e.preventDefault();
    const sourceDateStr = e.dataTransfer.getData("text/plain");
    setDragSourceDate(null);
    setDragOverDate(null);

    if (!sourceDateStr || sourceDateStr === targetDateStr) return;
    if (isPastDate(new Date(`${targetDateStr}T00:00:00`))) return;

    const sourceWindows = windows.filter((w) => w.specificDate === sourceDateStr);
    if (sourceWindows.length === 0) return;

    setCopyModal({ open: true, from: sourceDateStr, to: targetDateStr });
  };

  const handleCopyConfirm = async () => {
    const { from, to } = copyModal;
    if (!from || !to) return;

    const sourceWindows = windows.filter((w) => w.specificDate === from);
    if (sourceWindows.length === 0) return;

    setCopying(true);
    try {
      const payload = sourceWindows.map((w) => ({
        startTime: w.startTime,
        endTime: w.endTime,
        mentorServiceIds: w.services?.map((s) => s.mentorServiceId) || [],
      }));

      const res = await v2Api.replaceAvailabilityForDate(to, payload);
      const newWindows = res?.data?.windows || [];

      setWindows((prev) => [
        ...prev.filter((w) => w.specificDate !== to),
        ...newWindows,
      ]);

      toast.success(`Copied ${sourceWindows.length} slot${sourceWindows.length > 1 ? "s" : ""} to ${formatDisplayDate(to)}`);
      setCopyModal({ open: false, from: null, to: null });
    } catch (e) {
      toast.error(e.message || "Failed to copy availability");
    } finally {
      setCopying(false);
    }
  };

  /* ── render ──────────────────────────────────────────────────── */

  if (loading) return <LoadingSkeleton kind="calendar" label="Loading your schedule" />;
  if (loadFailed) return (
    <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
      <p role="alert">We couldn’t load your availability.</p>
      <div><button type="button" className={styles.secondary} onClick={loadData}>Try again</button></div>
    </div>
  );

  const activeServices = mentorServices.filter((ms) => ms.isActive);

  return (
    <>
      {/* ── Calendar Card ── */}
      <div className={styles.panel}>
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
              Select a date to add or edit hours
            </p>
            <button
              onClick={openWeekly}
              className={`${styles.secondary} mt-2`}
            >
              <Repeat size={12} strokeWidth={3} /> Weekly Schedule
            </button>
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
              className="text-center text-[10px] font-bold text-[var(--muted)] py-3 border-b border-[var(--rule)]"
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
                <div
                  key={`pad-${idx}`}
                  className={`${styles.calendarCell} border-b border-r border-[var(--rule)]`}
                />
              );
            }

            const dateStr = formatLocalDate(date);
            const slotCount = slotCountForDate(date, dateStr);
            const hasSlots = slotCount > 0;
            const recurring = isRecurringDate(date, dateStr);
            const draggable = Boolean(dateSlotCounts[dateStr]);
            const past = isPastDate(date);
            const today = isToday(date);

            return (
              <button
                key={dateStr}
                onClick={() => openModal(date)}
                aria-current={today ? "date" : undefined}
                aria-label={`${formatDisplayDate(dateStr)}, ${slotCount} ${slotCount === 1 ? "slot" : "slots"}${recurring ? " from weekly schedule" : ""}`}
                disabled={past}
                draggable={draggable && !past}
                onDragStart={(e) => draggable && handleDragStart(e, dateStr)}
                onDragOver={(e) => !past && handleDragOver(e, dateStr)}
                onDragLeave={handleDragLeave}
                onDragEnd={handleDragEnd}
                onDrop={(e) => !past && handleDrop(e, dateStr)}
                className={`${styles.calendarCell} relative flex flex-col items-start justify-start px-1 py-1 sm:px-2 border-b border-r border-[var(--rule)] motion-safe:transition-colors group ${
                  past
                    ? "opacity-35 cursor-not-allowed"
                    : "hover:bg-[var(--tint)] cursor-pointer"
                } ${
                  today ? "bg-[var(--plum-tint)]" : hasSlots ? "bg-[var(--tint)]" : ""
                } ${
                  dragOverDate === dateStr && dragSourceDate !== dateStr
                    ? styles.calendarDropTarget
                    : ""
                } ${
                  dragSourceDate === dateStr ? "opacity-50 scale-95" : ""
                }`}
              >
                {/* Date number — top left */}
                <span
                  className={`text-sm font-bold ${
                    today
                      ? "size-5 sm:size-7 flex items-center justify-center rounded-md bg-[var(--accent)] text-white"
                      : recurring
                      ? "text-[var(--accent)] font-black"
                      : hasSlots
                      ? "text-[#214e34] font-black"
                      : "text-[var(--muted)]"
                  }`}
                >
                  {date.getDate()}
                </span>

                {/* Recurring marker — top right */}
                {recurring && (
                  <Repeat
                    size={11}
                    strokeWidth={3}
                    className="absolute right-1 top-1 hidden sm:block text-[var(--accent)]"
                  />
                )}

                {hasSlots && (
                  <span className={`absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold ${
                    recurring ? "text-[var(--accent)]" : "text-[#214e34]"
                  }`}>
                    {slotCount}<span className={styles.calendarCount}> {slotCount === 1 ? "slot" : "slots"}</span>
                  </span>
                )}

                {/* Hover plus icon */}
                {!past && !hasSlots && (
                  <Plus
                    size={14}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 text-[var(--muted)] opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 border-t border-[var(--rule)] sm:px-5">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[var(--accent)] border border-[var(--rule)]" />
            <span className="text-xs font-semibold text-[var(--muted)]">Today</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#28543a]" />
            <span className="text-xs font-semibold text-[var(--muted)]">Has availability</span>
          </div>
          <div className="flex items-center gap-2">
            <Repeat size={12} strokeWidth={3} className="text-[var(--accent)]" />
            <span className="text-xs font-semibold text-[var(--muted)]">From weekly schedule</span>
          </div>
          <div className="hidden items-center gap-2 [@media(pointer:fine)]:flex">
            <Copy size={12} className="text-[var(--muted)]" />
            <span className="text-xs font-semibold text-[var(--muted)]">Drag to copy</span>
          </div>
        </div>
      </div>

      {/* ── Weekly Schedule Modal ── */}
      {weeklyOpen && (
        <WorkspaceDialog title="Weekly schedule"
          description="These hours repeat each week. Hours for an individual date take priority."
          busy={savingWeekly} onClose={() => setWeeklyOpen(false)}>
            <div className={`${styles.dialogBody} min-h-0 flex-1 overflow-y-auto`}>
              {weeklyWindows.length === 0 && (
                <div className="border border-dashed border-[var(--rule)] py-10 text-center">
                  <Repeat size={22} className="mx-auto text-[var(--muted)]" />
                  <p className="mt-2 text-sm font-bold text-[var(--ink)]">
                    No weekly schedule yet
                  </p>
                  <p className="mt-1 text-xs font-medium text-[var(--muted)]">
                    Add recurring hours so mentees can book without you setting each date.
                  </p>
                </div>
              )}

              <div className="space-y-5">
                {weeklyWindows.map((w, idx) => (
                  <div key={idx} className="border border-[var(--rule)] p-5">
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-black uppercase tracking-widest text-[var(--muted)]">
                        Recurring Slot {idx + 1}
                      </span>
                      <button
                        onClick={() => removeWeeklyWindow(idx)}
                        aria-label={`Remove recurring slot ${idx + 1}`}
                        className="text-[var(--muted)] hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="mb-4">
                      <label className="text-[10px] font-black uppercase tracking-wider text-[var(--muted)] mb-1.5 block">
                        Day
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {DAYS_OF_WEEK.map((d) => (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() => updateWeeklyWindow(idx, "dayOfWeek", d.value)}
                            aria-pressed={w.dayOfWeek === d.value}
                            className={`border px-3 py-1.5 text-[11px] font-black motion-safe:transition-colors ${
                              w.dayOfWeek === d.value
                                ? "border-[var(--accent)] bg-[var(--ink)] text-white"
                                : "border-[var(--rule)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--rule)]"
                            }`}
                          >
                            {d.short}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 mb-4">
                      <div className="min-w-0 flex-1">
                        <label className="text-[10px] font-black uppercase tracking-wider text-[var(--muted)] mb-1.5 block">
                          From
                        </label>
                        <select
                          value={w.startTime}
                          aria-label={`Recurring slot ${idx + 1} start time`}
                          onChange={(e) => updateWeeklyWindow(idx, "startTime", e.target.value)}
                          className="w-full border border-[var(--rule)] px-3 py-2.5 text-sm font-bold bg-[var(--surface)] focus:ring-4 focus:ring-[var(--accent)]/10 cursor-pointer"
                        >
                          {TIME_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </div>
                      <span className="text-[var(--muted)] mt-5 font-bold">→</span>
                      <div className="min-w-0 flex-1">
                        <label className="text-[10px] font-black uppercase tracking-wider text-[var(--muted)] mb-1.5 block">
                          To
                        </label>
                        <select
                          value={w.endTime}
                          aria-label={`Recurring slot ${idx + 1} end time`}
                          onChange={(e) => updateWeeklyWindow(idx, "endTime", e.target.value)}
                          className="w-full border border-[var(--rule)] px-3 py-2.5 text-sm font-bold bg-[var(--surface)] focus:ring-4 focus:ring-[var(--accent)]/10 cursor-pointer"
                        >
                          {TIME_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-2 block">
                        Services Offered During This Time
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {activeServices.map((ms) => {
                          const isSelected = w.mentorServiceIds.includes(ms.id);
                          return (
                            <button
                              key={ms.id}
                              type="button"
                              onClick={() => toggleWeeklyService(idx, ms.id)}
                              aria-pressed={isSelected}
                              className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold motion-safe:transition-colors ${
                                isSelected
                                  ? "border-[#10B981] bg-[#28543a] text-white "
                                  : "border-[var(--rule)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--rule)]"
                              }`}
                            >
                              {ms.title || ms.serviceName}
                            </button>
                          );
                        })}
                      </div>

                      {activeServices.length === 0 && (
                        <p className="text-xs text-red-500 font-medium mt-2">
                          No active services. Create services first.
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={addWeeklyWindow}
                className="mt-4 w-full flex items-center justify-center gap-2 border border-dashed border-[var(--rule)] py-3.5 text-sm font-bold text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--tint)] motion-safe:transition-colors"
              >
                <Plus size={16} strokeWidth={2.5} /> Add Recurring Slot
              </button>
            </div>

            <div className={styles.dialogActions}>
              <div className={styles.actions}>
                <button
                  onClick={() => setWeeklyOpen(false)}
                  disabled={savingWeekly}
                  className="border border-[var(--rule)] bg-[var(--surface)] px-6 py-2.5 text-sm font-black hover:bg-[var(--tint)] disabled:opacity-50 motion-safe:transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveWeekly}
                  disabled={savingWeekly}
                  className="flex items-center gap-2 border border-[var(--rule)] bg-[var(--ink)] px-6 py-2.5 text-sm font-black text-white hover:opacity-90 disabled:opacity-50 motion-safe:transition-colors"
                >
                  {savingWeekly && <Loader2 size={14} className="animate-spin" />}
                  Save Weekly Schedule
                </button>
              </div>
            </div>
        </WorkspaceDialog>
      )}

      {/* ── Copy Confirmation Modal ── */}
      {copyModal.open && (
        <WorkspaceDialog title="Copy availability" busy={copying}
          onClose={() => setCopyModal({ open: false, from: null, to: null })}>
          <div className={styles.dialogBody}>
            <p className="text-sm text-[var(--muted)] font-medium mb-1">
              Copy all time slots from
            </p>
            <p className="text-sm font-bold text-[var(--accent)] mb-1">
              {formatDisplayDate(copyModal.from)}
            </p>
            <p className="text-sm text-[var(--muted)] font-medium mb-1">to</p>
            <p className="text-sm font-bold text-[var(--accent)] mb-5">
              {formatDisplayDate(copyModal.to)}
            </p>
            {/* Preview of what will be copied */}
            <div className="border border-[var(--rule)] bg-[var(--surface)] p-3 mb-5 text-left">
              {windows.filter((w) => w.specificDate === copyModal.from).map((w, i) => (
                <div key={i} className="flex items-center gap-2 text-xs font-bold text-[var(--muted)] py-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#28543a]" />
                  {TIME_OPTIONS.find((o) => o.value === w.startTime)?.label || w.startTime}
                  {" → "}
                  {TIME_OPTIONS.find((o) => o.value === w.endTime)?.label || w.endTime}
                  <span className="text-[var(--muted)] ml-auto">
                    {w.services?.length || 0} service{(w.services?.length || 0) !== 1 ? "s" : ""}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCopyModal({ open: false, from: null, to: null })}
                disabled={copying}
                className="flex-1 border border-[var(--rule)] bg-[var(--surface)] py-2.5 text-sm font-black hover:bg-[var(--tint)] disabled:opacity-50 motion-safe:transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCopyConfirm}
                disabled={copying}
                className="flex-1 flex items-center justify-center gap-2 border border-[var(--rule)] bg-[var(--ink)] py-2.5 text-sm font-black text-white hover:opacity-90 disabled:opacity-50 motion-safe:transition-colors"
              >
                {copying && <Loader2 size={14} className="animate-spin" />}
                Copy Slots
              </button>
            </div>
          </div>
        </WorkspaceDialog>
      )}

      {/* ── Set Availability Modal ── */}
      {modalOpen && (
        <WorkspaceDialog title="Set availability" description={formatDisplayDate(selectedDate)}
          busy={saving} onClose={() => setModalOpen(false)}>
            {/* Modal body — scrollable */}
            <div className={`${styles.dialogBody} min-h-0 flex-1 overflow-y-auto`}>
              <div className="space-y-5">
                {formWindows.map((fw, idx) => (
                  <div
                    key={idx}
                    className="border border-[var(--rule)] p-5"
                  >
                    {/* Time frame header */}
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-black uppercase tracking-widest text-[var(--muted)]">
                        Time Frame {idx + 1}
                      </span>
                      {formWindows.length > 1 && (
                        <button
                          onClick={() => removeTimeFrame(idx)}
                          aria-label={`Remove slot ${idx + 1}`}
                          className="text-[var(--muted)] hover:text-red-500 transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>

                    {/* FROM / TO selects */}
                    <div className="flex items-center gap-3 mb-4">
                      <div className="min-w-0 flex-1">
                        <label className="text-[10px] font-black uppercase tracking-wider text-[var(--muted)] mb-1.5 block">
                          From
                        </label>
                        <select
                          value={fw.startTime}
                          aria-label={`Slot ${idx + 1} start time`}
                          onChange={(e) =>
                            updateTimeFrame(idx, "startTime", e.target.value)
                          }
                          className="w-full border border-[var(--rule)] px-3 py-2.5 text-sm font-bold bg-[var(--surface)] focus:ring-4 focus:ring-[var(--accent)]/10 cursor-pointer"
                        >
                          {TIME_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <span className="text-[var(--muted)] mt-5 font-bold">→</span>
                      <div className="min-w-0 flex-1">
                        <label className="text-[10px] font-black uppercase tracking-wider text-[var(--muted)] mb-1.5 block">
                          To
                        </label>
                        <select
                          value={fw.endTime}
                          aria-label={`Slot ${idx + 1} end time`}
                          onChange={(e) =>
                            updateTimeFrame(idx, "endTime", e.target.value)
                          }
                          className="w-full border border-[var(--rule)] px-3 py-2.5 text-sm font-bold bg-[var(--surface)] focus:ring-4 focus:ring-[var(--accent)]/10 cursor-pointer"
                        >
                          {TIME_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Services chips */}
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-[var(--muted)] mb-2 block">
                        Services Offered During This Time
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {activeServices.map((ms) => {
                          const isSelected = fw.mentorServiceIds.includes(ms.id);
                          return (
                            <button
                              key={ms.id}
                              type="button"
                              onClick={() => toggleService(idx, ms.id)}
                              aria-pressed={isSelected}
                              className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold motion-safe:transition-colors ${
                                isSelected
                                  ? "border-[#10B981] bg-[#28543a] text-white "
                                  : "border-[var(--rule)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--rule)]"
                              }`}
                            >
                              {isSelected && (
                                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                                  <path d="M2 6L5 9L10 3" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                              )}
                              {ms.title || ms.serviceName}
                            </button>
                          );
                        })}
                      </div>

                      {activeServices.length === 0 && (
                        <p className="text-xs text-red-500 font-medium mt-2">
                          No active services. Create services first.
                        </p>
                      )}

                      {fw.mentorServiceIds.length === 0 && activeServices.length > 0 && (
                        <p className="text-xs text-red-400 font-medium mt-2">
                          Select at least one service
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Add another time frame */}
              <button
                onClick={addTimeFrame}
                className="mt-4 w-full flex items-center justify-center gap-2 border border-dashed border-[var(--rule)] py-3.5 text-sm font-bold text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--tint)] motion-safe:transition-colors"
              >
                <Plus size={16} strokeWidth={2.5} /> Add Another Time Frame
              </button>
            </div>

            {/* Modal footer */}
            <div className={styles.dialogActions}>
              {/* Remove day button (only if existing availability) */}
              {windows.some((w) => w.specificDate === selectedDate) && (
                <button
                  onClick={handleRemoveDay}
                  disabled={saving}
                  className="flex items-center gap-2 border border-red-200 px-4 py-2.5 text-sm font-bold text-red-500 hover:bg-red-50 disabled:opacity-50 motion-safe:transition-colors mr-auto"
                >
                  <Trash2 size={14} /> Remove
                </button>
              )}

              <div className={styles.actions}>
                <button
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="border border-[var(--rule)] bg-[var(--surface)] px-6 py-2.5 text-sm font-black hover:bg-[var(--tint)] disabled:opacity-50 motion-safe:transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-2 border border-[var(--rule)] bg-[var(--ink)] px-6 py-2.5 text-sm font-black text-white hover:opacity-90 disabled:opacity-50 motion-safe:transition-colors"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  Save Availability
                </button>
              </div>
            </div>
        </WorkspaceDialog>
      )}
    </>
  );
}
