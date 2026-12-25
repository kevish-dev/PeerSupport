"use client";

import LoadingSkeleton from "../../shared/LoadingSkeleton";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { RefreshCw, X } from "lucide-react";
import { adminApi } from "../../../lib/api";
import useRefundStatusRefresh from "../../../hooks/useRefundStatusRefresh";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import BookingActions from "./BookingActions";
import BookingInfo, { StatusBadge } from "./BookingInfo";
import { bookingPaymentDetails, bookingStatus, border, dateTime, muted, secondary } from "./bookingDisplay";
import styles from "./bookingDialog.module.css";

const tabs = ["info", "actions"];

export default function BookingDialog({ booking, open, onChanged, onRestoreFocus }) {
  const [tab, setTab] = useState("info");
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef(null);
  const close = useRef(null);
  const scroll = useRef(null);
  const tabList = useRef(null);
  const id = useId();
  const maintenance = useMaintenanceStore((state) => state.status?.active);

  const refresh = useCallback(async (background = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (!background) {
      setChecking(true);
      setError("");
    }
    try {
      const { data } = await adminApi.getBookingDetail(booking.id, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setDetail({ ...data, payment: bookingPaymentDetails(data.payment) });
        setError("");
      }
    } catch (err) {
      if (!controller.signal.aborted && !background) {
        setError(err.status === 404 ? "This booking could not be found." : "Could not load booking details. Please try again.");
      }
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }, [booking.id]);

  useEffect(() => {
    if (open) void refresh();
    return () => request.current?.abort();
  }, [open, refresh]);

  const refreshRefund = useCallback(() => refresh(true), [refresh]);
  useRefundStatusRefresh(open && Boolean(detail?.payment?.refundProcessing) && !busy && !checking, refreshRefund);

  function chooseTab(value) {
    if (busy) return;
    setTab(value);
    if (scroll.current) scroll.current.scrollTop = 0;
  }

  function preventDismiss(event) {
    if (busy) event.preventDefault();
  }

  async function actionCompleted(message) {
    setNotice(message);
    onChanged();
    await refresh();
  }

  const visibleRecord = detail || booking;

  return (
    <Dialog.Portal>
      <Dialog.Overlay className={`fixed inset-0 z-[60] bg-zinc-950/55 ${styles.overlay}`} />
      <div className="pointer-events-none fixed inset-0 z-[61] grid items-end justify-items-center sm:place-items-center sm:p-5">
        <Dialog.Content
          onOpenAutoFocus={(event) => { event.preventDefault(); close.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus(); }}
          onEscapeKeyDown={preventDismiss}
          onInteractOutside={preventDismiss}
          className={`pointer-events-auto flex max-h-[calc(100dvh-0.75rem)] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border bg-white text-zinc-950 shadow-lg outline-none dark:bg-zinc-900 dark:text-zinc-100 sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-2xl ${border} ${styles.panel}`}
        >
          <header className={`flex shrink-0 items-start gap-2 border-b px-4 py-4 sm:px-6 ${border}`}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Dialog.Title className="break-words text-lg font-semibold tracking-tight">{visibleRecord.service?.title || "Mentoring session"}</Dialog.Title>
                <StatusBadge status={visibleRecord.status}>{bookingStatus(visibleRecord)}</StatusBadge>
              </div>
              <Dialog.Description className={`mt-1 text-xs ${muted}`}>{dateTime(visibleRecord.startTime)} IST</Dialog.Description>
            </div>
            <button type="button" className={`${secondary} size-9 shrink-0 px-0`} aria-label="Refresh booking" disabled={checking || busy} onClick={() => { setNotice(""); void refresh(); }}>
              <RefreshCw size={15} aria-hidden="true" />
            </button>
            <Dialog.Close ref={close} disabled={busy} className={`${secondary} size-9 shrink-0 px-0`} aria-label="Close booking details">
              <X size={17} aria-hidden="true" />
            </Dialog.Close>
          </header>
          <div role="tablist" aria-label="Booking tabs" ref={tabList} className={`flex shrink-0 flex-wrap gap-2 border-b px-4 pb-2 sm:px-6 ${border}`}>
            {tabs.map((value) => (
              <button
                key={value} type="button" role="tab" id={`${id}-${value}-tab`} aria-controls={`${id}-${value}`}
                aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} disabled={busy && tab !== value}
                className={`min-h-11 rounded-lg px-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${tab === value ? "bg-[var(--plum)] text-white dark:bg-[var(--plum-dark-mode)]" : `hover:bg-zinc-100 dark:hover:bg-zinc-800 ${muted}`}`}
                onClick={() => chooseTab(value)}
                onKeyDown={(event) => {
                  if (busy || !["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const next = event.key === "Home" ? "info" : event.key === "End" ? "actions" : value === "info" ? "actions" : "info";
                  chooseTab(next);
                  tabList.current?.querySelectorAll("[role=tab]")[tabs.indexOf(next)]?.focus();
                }}
              >{value === "info" ? "Info" : "Actions"}</button>
            ))}
          </div>
          <div ref={scroll} className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            {notice && <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</p>}
            {error && (
              <div role="alert" className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm ${border}`}>
                <p>{error}</p>
                <button type="button" className={secondary} onClick={() => refresh()}>Retry</button>
              </div>
            )}
            {!detail && checking && <LoadingSkeleton kind="details" label="Loading booking details" />}
            <div role="tabpanel" id={`${id}-info`} aria-labelledby={`${id}-info-tab`} hidden={tab !== "info"} className={tab === "info" ? styles.tabContent : ""}>
              {detail && <BookingInfo booking={detail} />}
            </div>
            <div role="tabpanel" id={`${id}-actions`} aria-labelledby={`${id}-actions-tab`} hidden={tab !== "actions"} className={tab === "actions" ? styles.tabContent : ""}>
              {detail?.actions && (
                <BookingActions
                  booking={detail}
                  blocked={maintenance ? "Booking actions are paused during maintenance." : checking ? "Checking the latest booking status…" : error ? "Refresh the booking before taking action." : ""}
                  onBusy={setBusy}
                  onCompleted={actionCompleted}
                />
              )}
              {detail && !detail.actions && <p className={`text-sm ${muted}`}>Booking action availability could not be loaded. Refresh the booking to check again.</p>}
            </div>
          </div>
        </Dialog.Content>
      </div>
    </Dialog.Portal>
  );
}
