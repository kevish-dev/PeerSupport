"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { addDays, format } from "date-fns";
import { DateRangePicker } from "./devclub/date-range-picker";

const indiaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const displayDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const buttonClass = "inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500";

export const dateKey = (date) => format(date, "yyyy-MM-dd");
function todayInIndia() {
  const [year, month, day] = indiaDate.format(new Date()).split("-").map(Number);
  return new Date(year, month - 1, day);
}

const quickRanges = [
  { label: "Today", days: 1 },
  { label: "1 week", days: 7 },
  { label: "1 month", days: 30 },
  { label: "3 months", days: 90 },
  { label: "Lifetime", days: null },
];

export function rollingRange(days) {
  const end = todayInIndia();
  return { start: addDays(end, 1 - days), end };
}

const presets = quickRanges.filter(({ days }) => days !== null)
  .map(({ label, days }) => ({ label, range: () => rollingRange(days) }));

export default function DashboardDateFilter({ range, onChange, compact = false, allowFutureDates = false, emptyLabel = "Lifetime" }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const panelId = useId();
  const rangeLabel = range ? displayDate.formatRange(range.start, range.end) : emptyLabel;
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return (
    <div ref={root} className="relative flex flex-wrap items-center gap-2">
      {!compact && <div role="group" aria-label="Quick date ranges" className="flex flex-wrap items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
        {quickRanges.map(({ label, days }) => {
          const preset = days === null ? null : rollingRange(days);
          const active = range && preset
            ? dateKey(range.start) === dateKey(preset.start) && dateKey(range.end) === dateKey(preset.end)
            : range === preset;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => { onChange(preset); setOpen(false); }}
              className={`${buttonClass} ${active ? "bg-zinc-100 font-semibold text-zinc-950 dark:bg-zinc-800 dark:text-white" : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"}`}
            >
              {label}
            </button>
          );
        })}
      </div>}
      <button
        ref={trigger}
        type="button"
        aria-label={`Date range, ${rangeLabel}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className={`${buttonClass} gap-2 border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 ${compact ? "min-h-10 w-full justify-start text-sm" : ""}`}
      >
        <CalendarDays size={15} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{rangeLabel}</span>
        <ChevronDown size={13} className={compact ? "ml-auto shrink-0" : undefined} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={panel}
          id={panelId}
          role="dialog"
          aria-label="Choose a date range"
          tabIndex={-1}
          className="absolute left-0 top-full z-[55] mt-2 max-h-[65dvh] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl outline-none sm:right-0 sm:left-auto"
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.stopPropagation(); close(); }
          }}
        >
          <DateRangePicker
            value={range}
            presets={presets}
            maxDate={allowFutureDates ? undefined : todayInIndia()}
            months={1}
            locale="en-IN"
            weekStartsOn={1}
            className="rounded-2xl"
            onApply={(next) => { onChange(next); close(); }}
            onCancel={close}
          />
          {compact && range && (
            <button type="button" className={`${buttonClass} mt-2 w-full border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900`} onClick={() => { onChange(null); close(); }}>
              Clear date range
            </button>
          )}
        </div>
      )}
    </div>
  );
}
