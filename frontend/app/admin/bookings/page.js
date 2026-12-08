"use client";

import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { adminApi } from "../../../lib/api";
import { SearchInput } from "../../../components/admin/devclub/search-input";
import BookingDialog from "../../../components/admin/bookings/BookingDialog";
import { StatusBadge } from "../../../components/admin/bookings/BookingInfo";
import { bookingDate, bookingDay, bookingStatus, bookingStatuses, bookingTime, border, field, formatMoney, muted, paymentSummary, secondary } from "../../../components/admin/bookings/bookingDisplay";

const defaultFilters = { search: "", status: "", from: "", to: "", page: 1 };
const pageSize = 20;

function BookingCard({ booking, onOpen }) {
  const payment = booking.payment;
  const partial = payment?.status === "PARTIALLY_REFUNDED";
  const showAmount = !payment?.refundProcessing && (partial || payment?.status === "SUCCESS");
  const stillPaid = partial ? Math.max(0, payment.amountMinor - (payment.refundedMinor ?? Math.round((payment.refundedAmount ?? 0) * 100))) : payment?.amountMinor;

  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => onOpen(booking, event.currentTarget)}
        className={`group flex h-full min-h-36 w-full min-w-0 flex-col justify-between gap-3 rounded-xl border bg-white p-3.5 text-left shadow-sm transition-colors hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:bg-zinc-900 dark:hover:border-indigo-500/60 ${border}`}
      >
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums">
            <Clock3 size={14} className={muted} aria-hidden="true" /> {bookingTime.format(new Date(booking.startTime))}
          </span>
          <StatusBadge status={booking.status}>{bookingStatus(booking)}</StatusBadge>
        </span>
        <span className="min-w-0">
          <span className="block break-words text-sm font-semibold">{booking.service?.title || "Mentoring session"}</span>
          <span className={`mt-1 flex items-center gap-1.5 text-xs ${muted}`}>
            <span className="truncate">{booking.mentee?.name || "Mentee"}</span>
            <ArrowRight size={12} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{booking.mentor?.name || "Mentor"}</span>
          </span>
        </span>
        <span className={`flex items-center justify-between gap-2 border-t pt-2.5 text-xs ${border}`}>
          <span className={`flex flex-wrap gap-x-1.5 gap-y-0.5 ${muted}`}>
            <span>{paymentSummary(payment)}</span>
            {showAmount && (
              <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{formatMoney(stillPaid, payment.currency)}{partial ? " still paid" : ""}</span>
            )}
          </span>
          <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </span>
      </button>
    </li>
  );
}

export default function AdminBookingsPage() {
  const [filters, setFilters] = useState(defaultFilters);
  const [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const trigger = useRef(null);
  const heading = useRef(null);
  const invalidDates = filters.from && filters.to && filters.from > filters.to;

  function setFilter(key, value) {
    setFilters((current) => current[key] === value ? current : { ...current, [key]: value, page: 1 });
  }

  useEffect(() => {
    const timer = setTimeout(() => setFilter("search", search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (invalidDates) return;
    const controller = new AbortController();
    adminApi.listBookings({
      page: filters.page, limit: pageSize, status: filters.status, search: filters.search, sort: "schedule",
      from: filters.from ? `${filters.from}T00:00:00+05:30` : undefined,
      to: filters.to ? `${filters.to}T23:59:59.999+05:30` : undefined,
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, data.pagination.totalPages);
      if (filters.page > lastPage) {
        setFilters((current) => ({ ...current, page: lastPage }));
        return;
      }
      setResult({ filters, revision, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ filters, revision, error: error.message || "Could not load bookings." });
    });
    return () => controller.abort();
  }, [filters, invalidDates, revision]);

  const active = result?.filters === filters ? result : null;
  const pagination = active?.data?.pagination;
  const loading = !invalidDates && active?.revision !== revision;
  const groups = new Map();
  for (const booking of active?.data?.bookings ?? []) {
    const day = bookingDay.format(new Date(booking.startTime));
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(booking);
  }

  function refresh() {
    setRevision((current) => current + 1);
  }

  function openBooking(booking, opener) {
    trigger.current = opener;
    setSelected(booking);
    setDialogOpen(true);
  }

  return (
    <Dialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
      <div className="mx-auto max-w-6xl space-y-5 pt-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold tracking-tight sm:text-4xl">Bookings</h1>
          <p className={`text-xs ${muted}`}>{pagination ? `${pagination.total.toLocaleString("en-IN")} ${pagination.total === 1 ? "booking" : "bookings"} · IST` : "Times shown in IST"}</p>
        </header>
        <section aria-label="Booking filters" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 sm:col-span-1">
            <SearchInput
              label="Search bookings" placeholder="Search booking ID, mentor or mentee" value={search}
              onChange={setSearch} onSubmit={(value) => setFilter("search", value.trim())}
              onClear={() => { setSearch(""); setFilter("search", ""); }} clearLabel="Clear booking search"
              busy={loading && Boolean(filters.search)}
            />
          </div>
          <label className="col-span-2 min-w-0 sm:col-span-1">
            <span className="mb-1 block text-xs font-medium">Booking status</span>
            <select aria-label="Booking status" className={field} value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(bookingStatuses).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-medium">Sessions from</span>
            <input aria-label="Sessions from" type="date" className={field} value={filters.from} max={filters.to || undefined} onChange={(event) => setFilter("from", event.target.value)} />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-medium">Sessions to</span>
            <input aria-label="Sessions to" type="date" className={field} value={filters.to} min={filters.from || undefined} onChange={(event) => setFilter("to", event.target.value)} />
          </label>
        </section>
        {(search || filters.status || filters.from || filters.to) && (
          <button type="button" className="rounded text-xs font-semibold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300" onClick={() => { setSearch(""); setFilters(defaultFilters); }}>
            Clear filters
          </button>
        )}

        <section aria-label="Booking schedule" aria-busy={loading} className="space-y-6">
          {invalidDates && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">The end date must be on or after the start date.</p>}
          {loading && !pagination && <p role="status" className={`text-sm ${muted}`}>Loading bookings…</p>}
          {active?.error && (
            <div role="alert" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${border}`}>
              <p className="text-sm text-rose-700 dark:text-rose-300">{active.error}</p>
              <button type="button" className={secondary} onClick={refresh}>Retry</button>
            </div>
          )}
          {pagination && !groups.size && <p className={`rounded-xl border p-5 text-sm ${border} ${muted}`}>No bookings match these filters.</p>}
          {Array.from(groups, ([day, bookings]) => (
            <section key={day} aria-labelledby={`booking-day-${day}`} className="space-y-2.5">
              <h2 id={`booking-day-${day}`} className="flex items-center gap-2 text-sm font-semibold">
                <CalendarDays size={16} className={muted} aria-hidden="true" /> {bookingDate.format(new Date(bookings[0].startTime))}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {bookings.map((booking) => <BookingCard key={booking.id} booking={booking} onOpen={openBooking} />)}
              </ul>
            </section>
          ))}
          {pagination?.totalPages > 1 && (
            <nav aria-label="Booking pages" className={`flex flex-wrap items-center justify-between gap-2 border-t pt-3 ${border}`}>
              <button type="button" className={secondary} disabled={loading || filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}><ChevronLeft size={15} aria-hidden="true" /> Previous</button>
              <span className={`text-xs tabular-nums ${muted}`}>Page {pagination.page} of {pagination.totalPages}</span>
              <button type="button" className={secondary} disabled={loading || filters.page >= pagination.totalPages} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Next <ChevronRight size={15} aria-hidden="true" /></button>
            </nav>
          )}
        </section>
      </div>
      {selected && (
        <BookingDialog
          key={selected.id} booking={selected} open={dialogOpen} onChanged={refresh}
          onRestoreFocus={() => {
            (trigger.current?.isConnected ? trigger.current : heading.current)?.focus({ preventScroll: true });
            setSelected(null);
          }}
        />
      )}
    </Dialog.Root>
  );
}
