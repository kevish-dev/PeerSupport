"use client";

import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { useEffect, useState, useCallback, useRef, Fragment } from "react";
import { toast } from "sonner";
import { adminApi } from "../../../lib/api";
import { isRefundActive, refundSpeedLabel, refundStatusLabel } from "../../../lib/refundStatus";
import useRefundStatusRefresh from "../../../hooks/useRefundStatusRefresh";

const formatDateTime = (v) => {
  if (!v) return "-";
  try { return new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return v; }
};
const formatCurrency = (v) => `₹${(v || 0).toLocaleString("en-IN")}`;

const STATUS_COLORS = {
  SUCCESS: "border-emerald-900/50 bg-emerald-950/20 text-emerald-400",
  PENDING: "border-amber-900/50 bg-amber-950/20 text-amber-400",
  FAILED: "border-red-900/50 bg-red-950/20 text-red-400",
  REFUNDED: "border-purple-900/50 bg-purple-950/20 text-purple-400",
  PARTIALLY_REFUNDED: "border-indigo-900/50 bg-indigo-950/20 text-indigo-400",
};

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [refundReview, setRefundReview] = useState(false);
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const [expandedId, setExpandedId] = useState("");
  const [mutatingId, setMutatingId] = useState("");
  
  // Refund state
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const refundRequest = useRef(null);
  const paymentsRequest = useRef(0);

  const loadData = useCallback(async (page = 1, background = false) => {
    const request = ++paymentsRequest.current;
    if (!background) setLoading(true);
    try {
      const [paymentsRes, summaryRes] = await Promise.all([
        adminApi.listPayments({ page, limit: 20, status: statusFilter || undefined, refundReview }),
        adminApi.getRevenueSummary()
      ]);
      if (request !== paymentsRequest.current) return;
      setPayments(paymentsRes.data.payments);
      setPagination(paymentsRes.data.pagination);
      setSummary(summaryRes.data);
    } catch (err) {
      if (!background && request === paymentsRequest.current) toast.error(err.message || "Failed to load payment data");
    } finally {
      if (request === paymentsRequest.current) setLoading(false);
    }
  }, [statusFilter, refundReview]);

  useEffect(() => {
    loadData(1);
  }, [loadData]);

  const refreshPayments = useCallback(() => loadData(pagination.page, true), [loadData, pagination.page]);
  useRefundStatusRefresh(!loading && payments.some((payment) => isRefundActive(payment.latestRefund)), refreshPayments);

  const handleRefund = async (paymentId, maxAmount) => {
    const amount = refundAmount.trim() ? Number(refundAmount) : maxAmount;
    if (!Number.isFinite(amount) || amount <= 0 || amount > maxAmount) return toast.error("Enter a valid refund amount");
    const key = paymentId + ":" + amount;
    if (refundRequest.current?.key !== key) refundRequest.current = { key, id: crypto.randomUUID() };
    
    if (!confirm(`Are you sure you want to refund ${formatCurrency(amount)}?`)) return;
    
    setMutatingId(paymentId);
    try {
      const { data } = await adminApi.adminRefund(paymentId, { amount, reason: refundReason || "Admin refund", requestId: refundRequest.current.id });
      refundRequest.current = null;
      toast.success(data?.message || "Refund requested");
      setRefundAmount("");
      setRefundReason("");
      setExpandedId("");
      loadData(pagination.page);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setMutatingId("");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">Payments &amp; Revenue</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Track platform revenue, mentor earnings, and process refunds.</p>
      </header>

      {/* Summary Cards */}
      {summary && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] p-5 shadow-xs transition-colors">
            <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500 dark:text-zinc-400">Total Volume</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">{formatCurrency(summary.allTime.totalCollected)}</p>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{summary.allTime.transactionCount} transactions</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] p-5 shadow-xs transition-colors">
            <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500 dark:text-zinc-400">Booked Platform Fees</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">{formatCurrency(summary.allTime.platformEarnings)}</p>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">This month: {formatCurrency(summary.thisMonth.platformEarnings)}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] p-5 shadow-xs transition-colors">
            <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500 dark:text-zinc-400">Booked Mentor Share</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">{formatCurrency(summary.allTime.mentorEarnings)}</p>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Before refunds and withdrawals</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] p-5 shadow-xs transition-colors">
            <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500 dark:text-zinc-400">Total Refunded</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">{formatCurrency(summary.refunds.totalRefunded)}</p>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{summary.refunds.refundCount} refunds processed</p>
          </div>
        </section>
      )}

      {/* Filters */}
      <section className="flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] px-4 py-2.5 text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-colors shadow-xs cursor-pointer"
        >
          <option value="">All Statuses</option>
          {Object.keys(STATUS_COLORS).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={refundReview} onChange={(event) => setRefundReview(event.target.checked)} />
          Needs payment or refund review
        </label>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 pl-2">
          {pagination.total} payments
        </div>
      </section>

      {/* Payments List */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] overflow-hidden shadow-xs transition-colors">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-zinc-300 dark:border-zinc-800 border-t-indigo-600 dark:border-t-white" />
          </div>
        ) : payments.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">No payments found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-black/50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <th className="px-6 py-4 font-semibold">Transaction</th>
                  <th className="px-6 py-4 font-semibold">Amount &amp; Fee</th>
                  <th className="px-6 py-4 font-semibold">Users</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                  <th className="px-6 py-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/50">
                {payments.map((p) => (
                  <Fragment key={p.id}>
                    <tr className="hover:bg-zinc-50 dark:hover:bg-zinc-900/20 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-mono text-xs font-medium text-zinc-900 dark:text-white">{p.providerPaymentId || p.id.slice(0, 13)}</p>
                        <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{p.provider} · {formatDateTime(p.createdAt)}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-zinc-900 dark:text-white">{formatCurrency(p.amount)}</p>
                        <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">Fee: {formatCurrency(p.platformFee)} · Mentor: {formatCurrency(p.mentorAmount)}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs font-medium text-zinc-900 dark:text-white truncate max-w-[150px]">{p.booking?.menteeName || "Unknown"}</p>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-[150px]">→ {p.booking?.mentorName || "Unknown"}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STATUS_COLORS[p.paymentStatus] || "border-zinc-300 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-900/50"}`}>
                          {p.needsRefundReview ? "Refund review" : p.paymentStatus}
                        </span>
                        {p.refundedAmount > 0 && (
                          <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">Refunded: {formatCurrency(p.refundedAmount)}</p>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {p.needsRefundReview && <p className="text-xs text-amber-700 dark:text-amber-300">
                          {p.disputed ? "Dispute requires review in Cashfree" : `Review in ${p.provider === "CASHFREE" ? "Cashfree" : "Razorpay"}`}
                        </p>}
                        {p.latestRefund && (
                          <div className="text-xs text-zinc-500">
                            <p className="font-semibold">{refundStatusLabel(p.latestRefund.status)} · {formatCurrency(p.latestRefund.amount)}</p>
                            {p.latestRefund.requestedSpeed && <p>Requested speed · {refundSpeedLabel(p.latestRefund.requestedSpeed)}</p>}
                            {p.latestRefund.acceptedSpeed && <p>Accepted by Cashfree · {refundSpeedLabel(p.latestRefund.acceptedSpeed)}</p>}
                            {p.latestRefund.processedSpeed && <p>Processed by Cashfree · {refundSpeedLabel(p.latestRefund.processedSpeed)}</p>}
                            {p.latestRefund.providerRefundId && <p>Cashfree refund ID · {p.latestRefund.providerRefundId}</p>}
                            {p.latestRefund.providerStatus && p.latestRefund.providerRefundId && <p>Cashfree status · {p.latestRefund.providerStatus.replaceAll("_", " ")}</p>}
                            {p.latestRefund.submissionDisabled && <p>Cashfree refund submission disabled</p>}
                            {p.latestRefund.providerStatus?.startsWith("SUBMISSION_ERROR:") &&
                              <p>Cashfree submission unconfirmed ({p.latestRefund.providerStatus.slice("SUBMISSION_ERROR:".length)})</p>}
                            {p.latestRefund.overdue && <p>Open for over 24 hours</p>}
                            {p.latestRefund.providerStatus === "DETAILS_MISMATCH" && <p>Cashfree details differ</p>}
                            {p.latestRefund.recovery > 0 && <p>Recovery {formatCurrency(p.latestRefund.recovery)}</p>}
                          </div>
                        )}
                        {!p.disputed && !["REQUESTED", "PENDING"].includes(p.latestRefund?.status) &&
                          (p.paymentStatus === "SUCCESS" || (p.provider === "CASHFREE" && p.paymentStatus === "PARTIALLY_REFUNDED")) && (
                          <button
                            disabled={maintenance}
                            onClick={() => setExpandedId(expandedId === p.id ? "" : p.id)}
                            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            {expandedId === p.id ? "Cancel" : "Refund"}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expandedId === p.id && (
                      <tr>
                        <td colSpan="5" className="p-0 border-b border-zinc-200 dark:border-zinc-800">
                          <div className="bg-zinc-50 dark:bg-black/80 p-6 border-t border-zinc-200 dark:border-zinc-800">
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-red-500 mb-4">Process Refund</h4>
                            <div className="flex flex-wrap items-end gap-3 max-w-2xl">
                              <div className="flex-1">
                                <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">Amount (leave blank for full refund)</label>
                                <input
                                  type="number"
                                  placeholder="₹"
                                  value={refundAmount}
                                  onChange={(e) => setRefundAmount(e.target.value)}
                                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] px-3 py-2 text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-colors"
                                />
                              </div>
                              <div className="flex-[2]">
                                <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">Reason</label>
                                <input
                                  type="text"
                                  placeholder="Reason for refund..."
                                  value={refundReason}
                                  onChange={(e) => setRefundReason(e.target.value)}
                                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] px-3 py-2 text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-colors"
                                />
                              </div>
                              <button
                                onClick={() => handleRefund(p.id, Math.round((p.amount - (p.refundedAmount || 0)) * 100) / 100)}
                                disabled={!!mutatingId}
                                className="rounded-lg border border-red-900/50 bg-red-950/30 px-5 py-2 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-900/50 transition-colors disabled:opacity-50 h-[38px] cursor-pointer"
                              >
                                {mutatingId === p.id ? "Processing..." : "Process Refund"}
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 px-6 py-4">
            <button
              onClick={() => loadData(pagination.page - 1)}
              disabled={pagination.page <= 1}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              onClick={() => loadData(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
