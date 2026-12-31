"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Coins, IndianRupee, Users } from "lucide-react";
import { adminApi, resolveUploadUrl } from "../../../lib/api";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import DashboardDateFilter, { dateKey, rollingRange } from "../../../components/admin/DashboardDateFilter";
import HomepageLink from "../../../components/shared/HomepageLink";
import { AccessRequest } from "../../../components/admin/devclub/access-request";
import FinanceCandles from "../../../components/admin/finance/FinanceCandles";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const surface = "min-w-0 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900";
const muted = "text-zinc-500 dark:text-zinc-400";
const divider = "divide-y divide-zinc-100 dark:divide-zinc-800";
const linkStyle = "inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300";
const metrics = [
  { key: "users", label: "New users", icon: Users, description: "Mentor and mentee signups" },
  { key: "revenue", label: "Revenue", icon: IndianRupee, currency: true, description: "Gross captured payments" },
  { key: "successfulBookings", label: "Successful bookings", icon: CalendarCheck, description: "Paid, confirmed or completed bookings" },
  { key: "platformProfit", label: "Platform profit", icon: Coins, currency: true, description: "Platform fees after refunds, before operating expenses" },
];

const statusTones = {
  CONFIRMED: "bg-indigo-50 text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300",
  COMPLETED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300",
  RESOLVED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300",
  IN_PROGRESS: "bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300",
  OPEN: "bg-indigo-50 text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300",
  PAYMENT_PENDING: "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300",
};

function StatusBadge({ status }) {
  const label = status.toLowerCase().replaceAll("_", " ");
  return (
    <span className={`rounded-md px-2 py-1 text-[11px] font-medium first-letter:uppercase ${statusTones[status] || "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>
      {label}
    </span>
  );
}

function ViewAll({ href, label }) {
  return <Link href={href} aria-label={label} className={linkStyle}>View all <ArrowRight size={13} aria-hidden="true" /></Link>;
}

function Panel({ title, href, children }) {
  return (
    <section className={surface}>
      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 dark:border-zinc-800 sm:px-5">
        <h2 className="text-sm font-semibold">{title}</h2>
        <ViewAll href={href} label={`View all ${title.toLowerCase()}`} />
      </div>
      {children}
    </section>
  );
}

function Empty({ children }) {
  return <p className={`px-5 py-8 text-center text-sm ${muted}`}>{children}</p>;
}

export default function AdminDashboardPage() {
  const [range, setRange] = useState(() => rollingRange(30));
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const from = range ? dateKey(range.start) : undefined;
  const to = range ? dateKey(range.end) : undefined;
  const period = range ? undefined : "lifetime";
  const requestKey = period ?? `${from}/${to}`;

  useEffect(() => {
    const controller = new AbortController();
    adminApi.getDashboardStats({ from, to, period, signal: controller.signal }).then(({ data }) => {
      if (period === "lifetime" && data?.period !== "lifetime") throw new Error("Lifetime totals are unavailable. Try again shortly.");
      if (!controller.signal.aborted) setResult({ key: requestKey, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ key: requestKey, error: error.message });
    });
    return () => controller.abort();
  }, [from, to, period, requestKey, revision]);

  const reload = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);

  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  const loading = result?.key !== requestKey;
  const stats = loading ? null : result.data;
  const approvalRequests = stats?.recentApplications.map((profile) => ({
    id: profile.id,
    name: profile.name,
    avatar: resolveUploadUrl(profile.profilePicture),
    description: `${profile.email} · ${shortDate.format(new Date(profile.submittedAt))}`,
  })) ?? [];

  async function decideApproval(profile, decision, signal, reason) {
    try {
      await adminApi.updateApproval(profile.id, {
        approvalStatus: decision === "approved" ? "APPROVED" : "REJECTED",
        ...(decision === "declined" && { adminReviewNotes: reason }),
        expectedApprovalStatus: "PENDING",
      }, { signal });
    } catch (error) {
      if (error.status === 404 || error.status === 409) reload();
      throw error;
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pt-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 max-lg:w-full">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Dashboard</h1>
          <HomepageLink className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800" />
        </div>
        <DashboardDateFilter range={range} onChange={setRange} />
      </header>

      <section aria-label="Platform metrics" aria-busy={loading} className={`${surface} grid grid-cols-2 gap-px overflow-hidden bg-zinc-100 dark:bg-zinc-800 sm:grid-cols-4`}>
        {loading ? <LoadingSkeleton className="col-span-full" kind="metrics" count={metrics.length} label="Loading platform metrics" /> : metrics.map(({ key, label, icon: Icon, description, currency: isMoney }) => (
          <div key={key} className="min-w-0 bg-white px-4 py-3 dark:bg-zinc-900 sm:px-5">
            <p title={description} className={`flex items-center gap-1.5 text-xs font-medium ${muted}`}>
              <Icon size={15} aria-hidden="true" /> {label}
            </p>
            <p className="mt-1.5 font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-[1.4rem]">
              {stats ? (isMoney ? currency : number).format(stats.metrics[key]) : "—"}
            </p>
          </div>
        ))}
      </section>

      <FinanceCandles from={from} to={to} period={period} revision={revision} />

      {loading && <LoadingSkeleton kind="overview" label="Loading dashboard" />}
      {!loading && result.error && (
        <div role="alert" className={`${surface} flex flex-wrap items-center justify-between gap-2 p-4 text-sm`}>
          <p>{result.error}</p>
          <button type="button" onClick={reload} className={linkStyle}>Retry</button>
        </div>
      )}

      {stats && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <Panel title="Recent bookings" href="/admin/bookings">
              {stats.recentBookings.length ? (
                <ul className={divider}>
                  {stats.recentBookings.map((booking) => (
                    <li key={booking.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 sm:px-5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{booking.menteeName} <span className={muted}>→</span> {booking.mentorName}</p>
                        <p className={`truncate text-xs ${muted}`}>{booking.serviceName} · {dateTime.format(new Date(booking.startTime))}</p>
                      </div>
                      <StatusBadge status={booking.status} />
                    </li>
                  ))}
                </ul>
              ) : <Empty>No bookings in this period.</Empty>}
            </Panel>
            <Panel title="Support tickets" href="/admin/support">
              {stats.supportTickets.length ? (
                <ul className={divider}>
                  {stats.supportTickets.map((ticket) => (
                    <li key={ticket.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 sm:px-5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{ticket.subject}</p>
                        <p className={`truncate text-xs ${muted}`}>{ticket.requester} · {ticket.category} · {ticket.assignee || "Unassigned"}</p>
                      </div>
                      <StatusBadge status={ticket.status} />
                    </li>
                  ))}
                </ul>
              ) : <Empty>No support tickets in this period.</Empty>}
            </Panel>
          </div>

          <section className={surface} aria-label="Mentor approvals">
            <AccessRequest
              title="Mentor approvals"
              requests={approvalRequests}
              onDecision={decideApproval}
              onResolved={reload}
              defaultExpanded
              disabled={Boolean(maintenance)}
              width={480}
              className="w-full max-w-full rounded-none border-0 bg-transparent shadow-none dark:bg-transparent dark:shadow-none"
            />
            <div className="border-t border-zinc-100 px-4 py-3 text-right dark:border-zinc-800 sm:px-5">
              <ViewAll href="/admin/mentors" label="View all mentors" />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
