"use client";

import { useEffect, useRef, useState } from "react";
import { adminApi } from "../../../lib/api";
import { bookingStatuses, border, danger, field, formatMoney, muted, primary, secondary } from "./bookingDisplay";

function ActionRow({ title, description, disabledReason, onClick, destructive = false }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 border-b py-4 first:pt-0 last:border-b-0 ${border}`}>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className={`mt-1 break-words text-sm ${muted}`}>{disabledReason || description}</p>
      </div>
      <button type="button" className={destructive ? danger : secondary} disabled={Boolean(disabledReason)} onClick={onClick}>{title}</button>
    </div>
  );
}

const labels = { status: "Update booking status", cancel: "Cancel booking", refund: "Request refund" };

export default function BookingActions({ booking, blocked, onBusy, onCompleted, onlyRefund = false }) {
  const [mode, setMode] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const [nextStatus, setNextStatus] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeRequest = useRef(false);
  const refundRequest = useRef(null);
  const actionHeading = useRef(null);
  const selectorHeading = useRef(null);
  const payment = booking.payment;
  const options = booking.actions.statusOptions;
  const cancel = booking.actions.cancel;
  const refund = booking.actions.refund;
  const money = (value) => formatMoney(value, payment?.currency);
  const chosenMinor = amount === "" ? refund.maxMinor : Math.round(Number(amount) * 100);
  const validAmount = Number.isSafeInteger(chosenMinor) && chosenMinor > 0 && chosenMinor <= refund.maxMinor;
  const allowedStatus = options.includes(nextStatus);
  const blockedReason = blocked || (mode === "refund" ? refund.blockedReason : mode === "cancel" ? cancel.blockedReason : null);
  const cannotConfirm = busy || Boolean(blockedReason) || (mode === "refund" && !validAmount) || (mode === "status" && !allowedStatus);
  const refundOutcome = cancel.refundMinor > 0
    ? `Cancellation requests a refund of ${money(cancel.refundMinor)} to the mentee.`
    : "Cancellation will leave the payment balance as recorded.";

  useEffect(() => {
    if (mode) actionHeading.current?.focus();
  }, [mode, reviewing]);

  function start(action) {
    setMode(action);
    setReviewing(false);
    setNextStatus("");
    setNote("");
    setAmount("");
    setError("");
  }

  function leaveAction() {
    start(null);
    requestAnimationFrame(() => selectorHeading.current?.focus());
  }

  async function applyAction() {
    if (cannotConfirm || activeRequest.current) return;
    activeRequest.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      let message;
      if (mode === "status") {
        await adminApi.overrideBookingStatus(booking.id, { status: nextStatus, adminNote: note.trim() });
        message = "Booking status updated.";
      } else if (mode === "cancel") {
        const { data } = await adminApi.adminCancelBooking(booking.id, { reason: note.trim() || undefined });
        message = data?.refundInitiated ? "Booking cancelled and refund requested." : "Booking cancelled.";
      } else {
        const key = `${payment.id}:${chosenMinor}`;
        if (refundRequest.current?.key !== key) refundRequest.current = { key, id: crypto.randomUUID() };
        const { data } = await adminApi.adminRefund(payment.id, {
          amount: chosenMinor / 100,
          reason: note.trim() || undefined,
          requestId: refundRequest.current.id,
        });
        refundRequest.current = null;
        message = payment.provider === "CASHFREE" ? data?.message || "Refund requested." : "Legacy refund request recorded.";
      }
      leaveAction();
      await onCompleted(message);
    } catch (err) {
      setError(err.message || "Could not complete the booking action.");
    } finally {
      activeRequest.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  if (!mode) {
    return (
      <div className="space-y-3">
        <h3 ref={selectorHeading} tabIndex={-1} className="text-base font-semibold">{onlyRefund ? "Payment actions" : "Manage booking"}</h3>
        {blocked && <p role="status" className={`text-sm ${muted}`}>{blocked}</p>}
        <div>
          {!onlyRefund && <ActionRow title={labels.status} description="Apply an available status correction and record an admin note." disabledReason={blocked || (!options.length ? "There are no manual status changes available for this booking." : null)} onClick={() => start("status")} />}
          <ActionRow title={labels.refund} description={refund.maxMinor > 0 ? `Up to ${money(refund.maxMinor)} can be refunded.` : undefined} disabledReason={blocked || refund.blockedReason} onClick={() => start("refund")} />
          {!onlyRefund && <ActionRow title={labels.cancel} description={refundOutcome} disabledReason={blocked || cancel.blockedReason} onClick={() => start("cancel")} destructive />}
        </div>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      if (cannotConfirm) return;
      if (reviewing) void applyAction();
      else setReviewing(true);
    }}>
      <h3 ref={actionHeading} tabIndex={-1} className="text-base font-semibold">
        {reviewing ? `Confirm ${mode === "status" ? "status update" : mode === "cancel" ? "cancellation" : "refund"}` : labels[mode]}
      </h3>
      {blockedReason && <p role="alert" className={`text-sm ${muted}`}>{blockedReason}</p>}
      {reviewing ? (
        <div className={`space-y-2 rounded-lg border p-3 text-sm ${border}`}>
          <p>{mode === "status"
            ? `The booking will move to ${bookingStatuses[nextStatus]}. Payment status is tracked separately.`
            : mode === "refund"
              ? `Request ${money(chosenMinor)} back to the mentee’s original payment method.`
              : refundOutcome}</p>
          {mode === "refund" && booking.status === "CONFIRMED" && payment.provider === "CASHFREE" && chosenMinor === refund.maxMinor && (
            <p className={muted}>Refunding the full remaining balance will cancel this session.</p>
          )}
          {note.trim() && <p className={`whitespace-pre-wrap break-words ${muted}`}>{note.trim()}</p>}
        </div>
      ) : (
        <>
          {mode === "status" && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium">New booking status</span>
              <select className={field} value={nextStatus} onChange={(event) => setNextStatus(event.target.value)} required>
                <option value="">Choose a status</option>
                {options.map((status) => <option key={status} value={status}>{bookingStatuses[status]}</option>)}
              </select>
            </label>
          )}
          {mode === "refund" && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Refund amount ({payment.currency})</span>
              <input type="number" inputMode="decimal" min="0.01" max={refund.maxMinor / 100} step="0.01" placeholder={String(refund.maxMinor / 100)} value={amount} onChange={(event) => setAmount(event.target.value)} className={field} />
              <span className={`mt-1 block text-xs ${muted}`}>Leave blank to refund the available ${money(refund.maxMinor)}.</span>
            </label>
          )}
          {mode === "cancel" && <p className={`text-sm ${muted}`}>{refundOutcome}</p>}
          <label className="block">
            <span className="mb-1 block text-xs font-medium">{mode === "status" ? "Admin note" : "Reason"} (optional)</span>
            <textarea rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} className={field} />
          </label>
        </>
      )}
      {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondary} disabled={busy} onClick={reviewing ? () => { setReviewing(false); setError(""); } : leaveAction}>Back</button>
        <button type="submit" className={mode === "cancel" && reviewing ? danger : primary} disabled={cannotConfirm}>
          {busy ? "Saving…" : reviewing ? mode === "status" ? "Confirm status update" : mode === "cancel" ? "Confirm cancellation" : "Confirm refund" : "Review change"}
        </button>
      </div>
    </form>
  );
}
