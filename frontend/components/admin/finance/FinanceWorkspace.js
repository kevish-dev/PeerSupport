"use client";

import LoadingSkeleton from "../../shared/LoadingSkeleton";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Banknote, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { adminApi, payoutApi } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { border, field, muted, primary, secondary } from "../bookings/bookingDisplay";
import styles from "../bookings/bookingDialog.module.css";
import FinanceList from "./FinanceList";
import FinanceCandles from "./FinanceCandles";
import DashboardDateFilter, { dateKey, rollingRange } from "../DashboardDateFilter";
import { money } from "./financeDisplay";

const tabs = [
  { key: "payments", label: "Payments", icon: CreditCard },
  { key: "payouts", label: "Payouts", icon: Banknote },
];

const plural = (value, noun) => `${value.toLocaleString("en-IN")} ${value === 1 ? noun : noun + "s"}`;

function FinanceStats({ data, payouts, error, reload }) {
  if (!data && !error) return <LoadingSkeleton kind="metrics" count={payouts ? 2 : 4} label="Loading totals" />;

  const stats = data ? payouts
    ? [
        ["Open withdrawals", money(data.payouts.pendingTotal), plural(data.payouts.pendingCount, "request") + " · gross amount"],
        ["Completed withdrawals", money(data.payouts.completedTotal), plural(data.payouts.completedCount, "request") + " · gross amount"],
      ]
    : [
        ["Gross payments", money(data.allTime.totalCollected), plural(data.allTime.transactionCount, "captured payment")],
        ["Platform fees", money(data.allTime.platformEarnings), "Before refunds"],
        ["Mentor share", money(data.allTime.mentorEarnings), "Before refunds and withdrawals"],
        ["Refunded", money(data.refunds.totalRefunded), plural(data.refunds.refundCount, "refunded payment")],
      ]
    : payouts ? [["Open withdrawals", "—"], ["Completed withdrawals", "—"]] : [["Gross payments", "—"], ["Platform fees", "—"], ["Mentor share", "—"], ["Refunded", "—"]];

  return (
    <section aria-label={payouts ? "Payout totals" : "Payment totals"} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{payouts ? "Payout totals" : "Payment totals"}</h2>
        <span className={`text-xs ${muted}`}>All time</span>
      </div>
      <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-zinc-100 dark:bg-zinc-800 ${payouts ? "" : "sm:grid-cols-4"} ${border}`}>
        {stats.map(([label, value, detail]) => (
          <div key={label} className="min-w-0 bg-white px-3.5 py-3 dark:bg-zinc-900 sm:px-4">
            <dt className={`text-xs font-medium ${muted}`}>{label}</dt>
            <dd className="mt-1 break-words text-lg font-semibold tracking-tight tabular-nums">{value}</dd>
            {detail && <dd className={`mt-0.5 text-xs ${muted}`}>{detail}</dd>}
          </div>
        ))}
      </dl>
      {error && <div role="alert" className={`flex flex-wrap items-center gap-3 text-sm ${muted}`}>{error}<button type="button" className={secondary} onClick={reload}>Retry totals</button></div>}
    </section>
  );
}

function BeneficiaryLink() {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const [mentorId, setMentorId] = useState("");
  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [linking, setLinking] = useState(false);
  const pending = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (pending.current || maintenance || !mentorId.trim() || !beneficiaryId.trim()) return;
    pending.current = true;
    setLinking(true);
    try {
      const { data } = await payoutApi.linkBeneficiary(mentorId.trim(), beneficiaryId.trim());
      toast.success(`Cashfree beneficiary linked in ${data.cashfreeBeneficiaryMode}`);
      setMentorId("");
      setBeneficiaryId("");
    } catch (error) {
      toast.error(error.message || "Could not link the beneficiary.");
    } finally {
      pending.current = false;
      setLinking(false);
    }
  }

  return (
    <details className={`rounded-xl border bg-white px-3.5 py-3 dark:bg-zinc-900 sm:px-5 ${border}`}>
      <summary className="cursor-pointer rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500">Link a verified Cashfree beneficiary</summary>
      <form className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" onSubmit={submit}>
        <label className="min-w-0 space-y-1">
          <span className="block text-xs font-medium">Mentor profile ID</span>
          <input className={field} disabled={linking || maintenance} required value={mentorId} onChange={(event) => setMentorId(event.target.value)} />
        </label>
        <label className="min-w-0 space-y-1">
          <span className="block text-xs font-medium">Cashfree beneficiary ID</span>
          <input className={field} disabled={linking || maintenance} required value={beneficiaryId} onChange={(event) => setBeneficiaryId(event.target.value)} />
        </label>
        <button className={primary} type="submit" disabled={linking || maintenance || !mentorId.trim() || !beneficiaryId.trim()}>{linking ? "Verifying…" : "Link beneficiary"}</button>
      </form>
      {maintenance && <p className={`mt-2 text-xs ${muted}`}>Beneficiary changes are paused during maintenance.</p>}
    </details>
  );
}

export default function FinanceWorkspace() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab") === "payouts" ? "payouts" : "payments";
  const isSuperAdmin = useAuthStore((state) => state.user?.role === "SUPER_ADMIN");
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");
  const [chartRange, setChartRange] = useState(() => rollingRange(30));
  const [chartRevision, setChartRevision] = useState(0);
  const request = useRef(null);
  const tablist = useRef(null);
  const id = useId();

  const refreshSummary = useCallback(async () => {
    setChartRevision((value) => value + 1);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSummaryError("");
    try {
      const { data } = await adminApi.getRevenueSummary({ signal: controller.signal });
      if (!controller.signal.aborted) setSummary(data);
    } catch (error) {
      if (!controller.signal.aborted) setSummaryError(error.message || "Could not load totals.");
    }
  }, []);

  useEffect(() => {
    void refreshSummary();
    return () => request.current?.abort();
  }, [refreshSummary]);

  function select(next) {
    if (next === tab) return;
    router.push(next === "payouts" ? "/admin/payments?tab=payouts" : "/admin/payments", { scroll: false });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pt-5">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Payments &amp; payouts</h1>
      <div role="tablist" ref={tablist} aria-label="Finance views" className={`flex flex-wrap gap-2 pb-2 border-b ${border}`}>
        {tabs.map(({ key, label, icon: Icon }, index) => (
          <button
            key={key} id={`${id}-${key}-tab`} type="button" role="tab" aria-controls={`${id}-${key}`}
            aria-selected={tab === key} tabIndex={tab === key ? 0 : -1}
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${tab === key ? "bg-[var(--plum)] text-white dark:bg-[var(--plum-dark-mode)]" : `hover:bg-zinc-100 dark:hover:bg-zinc-800 ${muted}`}`}
            onClick={() => select(key)}
            onKeyDown={(event) => {
              if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
              tablist.current?.querySelectorAll("[role=tab]")[next]?.focus();
              select(tabs[next].key);
            }}
          >
            <Icon size={16} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      {tabs.map(({ key }) => (
        <div
          key={key} id={`${id}-${key}`} role="tabpanel" aria-labelledby={`${id}-${key}-tab`}
          hidden={tab !== key} className={`space-y-4 ${tab === key ? styles.tabContent : ""}`}
        >
          <FinanceStats data={summary} payouts={key === "payouts"} reload={refreshSummary} error={summaryError} />
          {tab === key && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Finance analytics</h2>
                <DashboardDateFilter range={chartRange} onChange={setChartRange} />
              </div>
              <FinanceCandles
                kind={key}
                from={chartRange ? dateKey(chartRange.start) : undefined}
                to={chartRange ? dateKey(chartRange.end) : undefined}
                period={chartRange ? undefined : "lifetime"}
                revision={chartRevision}
              />
            </div>
          )}
          <FinanceList kind={key} active={tab === key} onSummaryChanged={refreshSummary} />
          {key === "payouts" && isSuperAdmin && <BeneficiaryLink />}
        </div>
      ))}
    </div>
  );
}
