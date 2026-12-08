"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { adminApi } from "../../../lib/api";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { border, danger, dateTime, field, muted, primary, secondary } from "../bookings/bookingDisplay";
import { FinanceFacts, References } from "./FinanceFacts";
import { money, payoutReview, providerName } from "./financeDisplay";

export default function PayoutDetail({ payout, onBusy, onChanged }) {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const [action, setAction] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const actionTitle = useRef(null);
  const cashfree = payout.provider === "CASHFREE";
  const canApprove = payout.status === "REQUESTED";
  const canComplete = !cashfree && ["APPROVED", "PROCESSING"].includes(payout.status);
  const canFail = (cashfree ? ["REQUESTED", "APPROVED"] : ["APPROVED", "PROCESSING"]).includes(payout.status);
  const allowed = { approve: canApprove, complete: canComplete, fail: canFail };
  const labels = { approve: "Approve payout", complete: "Record completed transfer", fail: cashfree ? "Reject withdrawal" : "Mark as failed" };
  const confirmations = { approve: "Confirm approval", complete: "Confirm completed transfer", fail: cashfree ? "Confirm rejection" : "Confirm payout failure" };
  const messages = {
    approve: cashfree ? "Approving makes this withdrawal eligible for Cashfree processing." : "Approving makes this withdrawal ready for a manual transfer.",
    complete: "Record a transfer you already completed. This updates the payout record.",
    fail: "This returns the reserved amount to the mentor’s available balance.",
  };
  const valid = action === "complete" ? Boolean(method.trim() && reference.trim()) : action !== "fail" || Boolean(reason.trim());
  const reviewNote = payoutReview(payout);
  const working = saving || maintenance;

  useEffect(() => {
    if (action) actionTitle.current?.focus();
  }, [action, reviewing]);

  function start(next) {
    setAction(next);
    setReviewing(false);
    setError("");
    setMethod("");
    setReference("");
    setReason("");
    if (!next) requestAnimationFrame(() => actionTitle.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (working || pending.current || !valid || !allowed[action]) return;
    if (!reviewing) { setReviewing(true); return; }

    pending.current = true;
    setSaving(true);
    setError("");
    onBusy(true);
    try {
      let data;
      if (action === "approve") ({ data } = await adminApi.approvePayout(payout.id));
      else if (action === "complete") ({ data } = await adminApi.completePayout(payout.id, { payoutMethod: method.trim(), transactionRef: reference.trim() }));
      else ({ data } = await adminApi.failPayout(payout.id, { failedReason: reason.trim() }));
      start("");
      onChanged(data);
      toast.success(action === "approve" ? "Payout approved" : action === "complete" ? "Completed transfer recorded" : "Payout closed and funds returned");
    } catch (err) {
      setError(err.message || "Could not update the payout.");
    } finally {
      pending.current = false;
      setSaving(false);
      onBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <dl className={`grid grid-cols-3 gap-2 rounded-xl border bg-zinc-50 p-3 dark:bg-zinc-950/40 ${border}`}>
        {[["Requested", payout.amount], ["Fee", payout.platformFee], ["Net payout", payout.netAmount]].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className={`text-xs ${muted}`}>{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold tabular-nums sm:text-lg">{money(value)}</dd>
          </div>
        ))}
      </dl>
      <FinanceFacts facts={[
        ["Mentor email", payout.mentorEmail],
        ["Provider", providerName(payout.provider)],
        ["Provider status", payout.providerStatus === "DETAILS_MISMATCH" ? "Transfer details differ" : payout.providerStatus?.replaceAll("_", " ")],
        ["Approval", payout.autoApproved ? "Automatic" : payout.approvedAt ? "Manual" : null],
        ["Approved", payout.approvedAt ? dateTime(payout.approvedAt) : null],
        ["Processed", payout.processedAt ? dateTime(payout.processedAt) : null],
        ["Payout method", payout.payoutMethod],
      ]} />
      {reviewNote && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/35 dark:text-amber-200">{reviewNote}</p>}
      {payout.failedReason && <p className={`whitespace-pre-wrap break-words text-sm ${muted}`}>{payout.failedReason}</p>}

      <section className={`space-y-3 border-t pt-4 ${border}`}>
        <h3 ref={actionTitle} tabIndex={-1} className="text-base font-semibold">
          {action ? reviewing ? confirmations[action] : labels[action] : "Payout actions"}
        </h3>
        {maintenance && <p className={`text-sm ${muted}`}>Payout actions are paused during maintenance.</p>}
        {!action ? (
          <div className="flex flex-wrap gap-2">
            {Object.entries(allowed).filter(([, enabled]) => enabled).map(([key]) => (
              <button key={key} type="button" className={key === "fail" ? danger : secondary} disabled={working} onClick={() => start(key)}>{labels[key]}</button>
            ))}
            {!Object.values(allowed).some(Boolean) && <p className={`text-sm ${muted}`}>{cashfree && payout.status === "PROCESSING" ? "Cashfree will confirm the transfer outcome." : "There are no available actions for this payout."}</p>}
          </div>
        ) : (
          <form className="space-y-3" onSubmit={submit}>
            <p className={`text-sm ${muted}`}>{messages[action]}</p>
            {!allowed[action] && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">The payout status changed. Return to the available actions.</p>}
            {!reviewing && action === "complete" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="block text-xs font-medium">Payout method</span>
                  <input className={field} required disabled={working} value={method} onChange={(event) => setMethod(event.target.value)} />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium">Transaction reference</span>
                  <input className={field} required disabled={working} value={reference} onChange={(event) => setReference(event.target.value)} />
                </label>
              </div>
            )}
            {!reviewing && action === "fail" && (
              <label className="block space-y-1">
                <span className="block text-xs font-medium">Reason</span>
                <textarea className={field} required disabled={working} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
              </label>
            )}
            {reviewing && <FinanceFacts facts={[
              ["Net payout", money(payout.netAmount)],
              ...(action === "complete" ? [["Payout method", method], ["Transaction reference", reference]] : []),
              ...(action === "fail" ? [["Reason", reason]] : []),
            ]} />}
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={secondary} disabled={saving} onClick={reviewing ? () => { setReviewing(false); setError(""); } : () => start("")}>Back</button>
              <button type="submit" className={action === "fail" && reviewing ? danger : primary} disabled={working || !valid || !allowed[action]}>
                {saving ? "Saving…" : reviewing ? "Confirm" : "Review change"}
              </button>
            </div>
          </form>
        )}
      </section>
      <References facts={[["Payout ID", payout.id], ["Mentor profile ID", payout.mentorProfileId], ["Transfer ID", payout.transferId], ["Transaction reference", payout.transactionRef]]} />
    </div>
  );
}
