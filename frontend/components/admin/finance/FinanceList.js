"use client";

import LoadingSkeleton from "../../shared/LoadingSkeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import { adminApi } from "../../../lib/api";
import { isRefundActive, refundStatusLabel } from "../../../lib/refundStatus";
import useStatusRefresh from "../../../hooks/useRefundStatusRefresh";
import { SearchInput } from "../devclub/search-input";
import { StatusBadge } from "../bookings/BookingInfo";
import { border, dateTime, field, muted, secondary } from "../bookings/bookingDisplay";
import styles from "../bookings/bookingDialog.module.css";
import PaymentDetail from "./PaymentDetail";
import PayoutDetail from "./PayoutDetail";
import { money, paymentReview, payoutReview, providerName, statuses } from "./financeDisplay";

const pageSize = 20;
const columns = "sm:grid-cols-[minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_1rem]";
const statusTones = { SUCCESS: "COMPLETED", PENDING: "PAYMENT_PENDING", REQUESTED: "REFUND_INITIATED", APPROVED: "CONFIRMED", REVERSED: "FAILED" };

function recordStatus(record, payouts) {
  return payouts ? record.status : record.paymentStatus;
}

function readStatus(record, kind) {
  const status = recordStatus(record, kind === "payouts");
  return <StatusBadge status={statusTones[status] || status}>{statuses[kind][status] || status}</StatusBadge>;
}

function FinanceRow({ record, kind, onOpen }) {
  const payouts = kind === "payouts";
  const title = payouts ? record.mentorName || "Mentor" : record.booking?.serviceName || "Session payment";
  const subtitle = payouts ? record.mentorEmail : [record.booking?.menteeName, record.booking?.mentorName].filter(Boolean).join(" → ");
  const review = payouts ? payoutReview(record) : paymentReview(record);
  const refund = record.latestRefund;
  return (
    <li>
      <button
        type="button" aria-haspopup="dialog" onClick={(event) => onOpen(record, event.currentTarget)}
        className={`group grid w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-2 gap-y-1 px-3.5 py-3 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5 sm:gap-x-4 sm:px-5 ${columns}`}
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{title}</span>
          {subtitle && <span className={`mt-0.5 block truncate text-xs ${muted}`}>{subtitle}</span>}
        </span>
        <span className="min-w-0 text-right sm:text-left">
          <span className="block text-sm font-semibold tabular-nums">{money(payouts ? record.netAmount : record.amount, record.currency)}</span>
          <span className={`mt-0.5 block text-xs ${muted}`}>{dateTime(payouts ? record.requestedAt || record.createdAt : record.paidAt || record.createdAt)}</span>
        </span>
        <span className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:col-span-1 sm:row-auto sm:block">
          {readStatus(record, kind)}
          {(review || refund) && (
            <span className={`block text-xs sm:mt-1 ${review ? "text-amber-800 dark:text-amber-300" : muted}`}>
              {review || (refundStatusLabel(refund.status) && `${refundStatusLabel(refund.status)} · ${money(refund.amount, record.currency)}`)}
            </span>
          )}
          {payouts && record.autoApproved && !review && <span className={`block text-xs sm:mt-1 ${muted}`}>Auto-approved</span>}
        </span>
        <ChevronRight size={15} aria-hidden="true" className="col-start-3 row-start-1 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none sm:col-auto sm:row-auto" />
      </button>
    </li>
  );
}

function RecordDialog({ selection, kind, open, busy, onBusy, onChanged, onRestoreFocus }) {
  const close = useRef(null);
  const payouts = kind === "payouts";
  const title = payouts ? selection.mentorName || "Mentor payout" : selection.booking?.serviceName || "Session payment";
  function preventDismiss(event) {
    if (busy) event.preventDefault();
  }
  return (
    <Dialog.Portal>
      <Dialog.Overlay className={`fixed inset-0 z-[60] bg-zinc-950/55 ${styles.overlay}`} />
      <div className="pointer-events-none fixed inset-0 z-[61] grid items-end justify-items-center sm:place-items-center sm:p-5">
        <Dialog.Content
          className={`pointer-events-auto flex max-h-[calc(100dvh-0.75rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border bg-white text-zinc-950 shadow-2xl outline-none dark:bg-zinc-900 dark:text-zinc-100 sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-2xl ${border} ${styles.panel}`}
          onOpenAutoFocus={(event) => { event.preventDefault(); close.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus(); }}
          onEscapeKeyDown={preventDismiss}
          onInteractOutside={preventDismiss}
        >
          <header className={`flex shrink-0 items-start gap-3 border-b px-4 py-4 sm:px-6 ${border}`}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Dialog.Title className="break-words text-lg font-semibold tracking-tight">{title}</Dialog.Title>
                {readStatus(selection, kind)}
              </div>
              <Dialog.Description className={`mt-1 text-xs ${muted}`}>
                {providerName(selection.provider)} · {dateTime(payouts ? selection.requestedAt || selection.createdAt : selection.paidAt || selection.createdAt)} IST
              </Dialog.Description>
            </div>
            <Dialog.Close ref={close} className={`${secondary} size-9 shrink-0 px-0`} disabled={busy} aria-label="Close finance details"><X size={17} aria-hidden="true" /></Dialog.Close>
          </header>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            {payouts
              ? <PayoutDetail payout={selection} onBusy={onBusy} onChanged={onChanged} />
              : <PaymentDetail payment={selection} open={open} onBusy={onBusy} onChanged={onChanged} />}
          </div>
        </Dialog.Content>
      </div>
    </Dialog.Portal>
  );
}

export default function FinanceList({ kind, active, onSummaryChanged }) {
  const payouts = kind === "payouts";
  const singular = payouts ? "payout" : "payment";
  const [query, setQuery] = useState({ page: 1, status: "", search: "", review: false });
  const [search, setSearch] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const previousStatuses = useRef("");
  const trigger = useRef(null);
  const listHeading = useRef(null);

  function setFilter(key, value) {
    setQuery((current) => current[key] === value ? current : { ...current, [key]: value, page: 1 });
  }

  useEffect(() => {
    const timer = setTimeout(() => setFilter("search", search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async (background = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (!background) {
      setLoading(true);
      setError("");
    }
    try {
      const params = { page: query.page, limit: pageSize, status: query.status, search: query.search, signal: controller.signal };
      const response = payouts ? await adminApi.listPayouts(params) : await adminApi.listPayments({ ...params, refundReview: query.review });
      if (controller.signal.aborted) return;
      const data = response.data.pagination ? response.data : response.data.data;
      const records = data[kind] || [];
      const pagination = data.pagination;
      const lastPage = Math.max(1, pagination.totalPages);
      if (query.page > lastPage) {
        setQuery((current) => ({ ...current, page: lastPage }));
        return;
      }
      const states = records.map(record => `${record.id}:${recordStatus(record, payouts)}:${record.latestRefund?.status ?? ""}`).join("|");
      if (background && states !== previousStatuses.current) onSummaryChanged();
      previousStatuses.current = states;
      setResult({ query, records, pagination });
      setSelected((current) => records.find(({ id }) => id === current?.id) || current);
      setError("");
    } catch (err) {
      if (!controller.signal.aborted && !background) setError(err.message || `Could not load ${kind}.`);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [kind, onSummaryChanged, payouts, query]);

  useEffect(() => {
    if (active) void load();
    return () => request.current?.abort();
  }, [active, load]);

  const activeResult = result?.query === query ? result : null;
  const records = activeResult?.records ?? [];
  const pagination = activeResult?.pagination;
  const refresh = useCallback(() => load(true), [load]);
  const inProgress = payouts
    ? records.some((record) => record.provider === "CASHFREE" && ["APPROVED", "PROCESSING"].includes(record.status))
    : records.some((record) => isRefundActive(record.latestRefund));
  useStatusRefresh(active && !loading && !busy && inProgress, refresh);

  function changed(updated) {
    if (updated?.id) setSelected((previous) => previous?.id === updated.id ? { ...previous, ...updated } : previous);
    onSummaryChanged();
    void load();
  }

  function openRecord(record, button) {
    trigger.current = button;
    setSelected(record);
    setOpen(true);
  }

  return (
    <Dialog.Root open={active && open} onOpenChange={setOpen}>
      <section aria-label={payouts ? "Payout list" : "Payment list"} className={`overflow-hidden rounded-xl border bg-white dark:bg-zinc-900 ${border}`}>
        <header className={`flex flex-wrap items-center justify-between gap-3 border-b px-3.5 py-3 sm:px-5 ${border}`}>
          <div>
            <h2 ref={listHeading} tabIndex={-1} className="text-sm font-semibold">{payouts ? "Withdrawal queue" : "Transactions"}</h2>
            {pagination && <p className={`mt-0.5 text-xs tabular-nums ${muted}`} aria-live="polite">{pagination.total.toLocaleString("en-IN")} {pagination.total === 1 ? singular : kind}</p>}
          </div>
          <button type="button" className={secondary} onClick={() => { void load(); onSummaryChanged(); }} disabled={loading}><RefreshCw size={14} aria-hidden="true" /> Refresh</button>
        </header>
        <div className={`grid gap-2.5 border-b px-3.5 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5 ${border}`}>
          <SearchInput
            label={`Search ${kind}`} placeholder={payouts ? "Search mentor or transfer ID" : "Search participant, payment or booking ID"}
            value={search} onChange={setSearch} onSubmit={(value) => setFilter("search", value.trim())}
            onClear={() => { setSearch(""); setFilter("search", ""); }} clearLabel={`Clear ${singular} search`}
            maxLength={200} busy={loading && Boolean(query.search)}
          />
          <select aria-label={`${payouts ? "Payout" : "Payment"} status`} className={field} value={query.status} onChange={(event) => setFilter("status", event.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(statuses[kind]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {!payouts && <button type="button" aria-pressed={query.review} className={`${secondary} ${query.review ? "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200" : ""}`} onClick={() => setFilter("review", !query.review)}>Needs review</button>}
        </div>
        <div aria-busy={loading}>
          {error && <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm text-rose-700 dark:text-rose-300">{error}<button type="button" onClick={() => load()} className={secondary}>Retry</button></div>}
          {loading && !activeResult && <LoadingSkeleton className="p-4" kind="table" label={`Loading ${kind}`} />}
          {!loading && pagination && !records.length && <p className={`p-5 text-sm ${muted}`}>No {kind} match these filters.</p>}
          {records.length > 0 && (
            <>
              <div aria-hidden="true" className={`hidden gap-4 bg-zinc-50 px-5 py-2 text-xs font-medium dark:bg-zinc-950/40 sm:grid ${columns} ${muted}`}>
                <span>{payouts ? "Mentor" : "Booking"}</span><span>{payouts ? "Net payout" : "Amount"}</span><span>Status</span>
              </div>
              <ul aria-label={payouts ? "Mentor payouts" : "Payments"} className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {records.map((record) => <FinanceRow key={record.id} record={record} kind={kind} onOpen={openRecord} />)}
              </ul>
            </>
          )}
          {pagination?.totalPages > 1 && (
            <nav aria-label={`${payouts ? "Payout" : "Payment"} pages`} className={`flex items-center justify-between gap-2 border-t px-3.5 py-3 sm:px-5 ${border}`}>
              <button type="button" className={secondary} disabled={loading || query.page <= 1} onClick={() => setQuery((current) => ({ ...current, page: current.page - 1 }))}><ChevronLeft size={14} aria-hidden="true" /> Previous</button>
              <span className={`text-xs tabular-nums ${muted}`}>Page {pagination.page} of {pagination.totalPages}</span>
              <button type="button" className={secondary} disabled={loading || query.page >= pagination.totalPages} onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))}>Next <ChevronRight size={14} aria-hidden="true" /></button>
            </nav>
          )}
        </div>
      </section>
      {selected && (
        <RecordDialog key={selected.id} selection={selected} kind={kind} open={active && open} busy={busy} onBusy={setBusy} onChanged={changed}
          onRestoreFocus={() => {
            const original = trigger.current;
            if (active) (original?.isConnected ? original : listHeading.current)?.focus({ preventScroll: true });
            setOpen(false);
            setSelected(null);
          }}
        />
      )}
    </Dialog.Root>
  );
}
