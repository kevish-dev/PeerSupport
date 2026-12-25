"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { reportJourneyAction } from "../../../components/observability/journeyTelemetry";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  IndianRupee,
  Wallet,
  Clock,
  CheckCircle,
  Banknote,
  ArrowUpRight,
  ArrowDownLeft,
  Search,
  Info,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { mentorBookingApi, walletApi, payoutApi } from "../../../lib/api";
import { isRefundActive, refundProgressLabel } from "../../../lib/refundStatus";
import useRefundStatusRefresh from "../../../hooks/useRefundStatusRefresh";
import { toast } from "sonner";
import { format } from "date-fns";
import Link from "next/link";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

const TX_TYPE_META = {
  EARNING: {
    label: "Earning",
    tone: "success",
    icon: ArrowDownLeft,
    iconBg: "bg-[#DCFCE7]",
    iconColor: "text-[#16A34A]",
  },
  REFUND_HOLD: { label: "Refund hold", tone: "warning", icon: AlertCircle, iconBg: "bg-[var(--gold-tint)]", iconColor: "text-[#D97706]" },
  REFUND_DEBIT: {
    label: "Refund",
    tone: "error",
    icon: ArrowUpRight,
    iconBg: "bg-[#FEE2E2]",
    iconColor: "text-[#99263f]",
  },
  PENALTY: {
    label: "Penalty",
    tone: "warning",
    icon: AlertCircle,
    iconBg: "bg-[var(--gold-tint)]",
    iconColor: "text-[#D97706]",
  },
  PAYOUT: {
    label: "Payout",
    icon: Banknote,
    iconBg: "bg-[var(--tint)]",
    iconColor: "text-[var(--accent)]",
  },
};

const PAYOUT_STATUS_META = {
  REQUESTED: { label: "Requested", tone: "warning" },
  APPROVED: { label: "Approved" },
  PROCESSING: { label: "Processing", tone: "warning" },
  COMPLETED: { label: "Completed", tone: "success" },
  FAILED: { label: "Failed", tone: "error" },
  REVERSED: { label: "Reversed", tone: "error" },
};

const PAYMENT_STATUS_META = {
  SUCCESS: { label: "Paid", tone: "success" },
  PARTIALLY_REFUNDED: { label: "Partially refunded", tone: "warning" },
  REFUNDED: { label: "Refunded" },
};

export default function MentorPaymentsPage() {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  // Shared state
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const paymentsRequest = useRef(0);

  // Earnings data (from mentorBookingApi)
  const [earningsData, setEarningsData] = useState(null);
  const [earningsSearchQuery, setEarningsSearchQuery] = useState("");
  const [earningsStatusFilter, setEarningsStatusFilter] = useState("All");

  // Wallet data (from walletApi + payoutApi)
  const [wallet, setWallet] = useState(null);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [payoutRequests, setPayoutRequests] = useState([]);
  const [walletTxFilter, setWalletTxFilter] = useState("");

  // Payout request form
  const [payoutAmount, setPayoutAmount] = useState("");
  const payoutRequest = useRef(null);
  const payoutDisabled = maintenance || (wallet?.withdrawableBalance || 0) < 1 || !wallet?.payoutAccountLinked || !wallet?.payoutsEnabled;
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [payoutError, setPayoutError] = useState("");
  const [payoutSuccess, setPayoutSuccess] = useState("");

  // Active tab
  const [activeTab, setActiveTab] = useState("earnings");

  const fetchAllData = useCallback(async (background = false) => {
    const request = ++paymentsRequest.current;
    try {
      if (!background) setLoading(true);
      const [earningsRes, walletRes, txRes, payoutRes] = await Promise.all([
        mentorBookingApi.getEarnings(),
        walletApi.getWallet(),
        walletApi.getTransactions({ limit: 50, type: walletTxFilter || undefined }),
        payoutApi.getMyPayouts({ limit: 20 }),
      ]);
      if (request !== paymentsRequest.current) return;
      setLoadFailed(false);
      setEarningsData(earningsRes.data?.earnings);
      setWallet(walletRes.data);
      setWalletTransactions(txRes.data?.transactions || []);
      setPayoutRequests(payoutRes.data?.payouts || []);
    } catch (err) {
      console.error("Failed to fetch data:", err);
      if (!background && request === paymentsRequest.current) setLoadFailed(true);
    } finally {
      if (request === paymentsRequest.current) setLoading(false);
    }
  }, [walletTxFilter]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const refreshPayments = useCallback(() => fetchAllData(true), [fetchAllData]);
  useEffect(() => {
    window.addEventListener("focus", refreshPayments);
    return () => window.removeEventListener("focus", refreshPayments);
  }, [refreshPayments]);
  useRefundStatusRefresh(!loading && Boolean(
    wallet?.reservedBalance || earningsData?.transactions?.some((txn) => isRefundActive(txn.latestRefund))
  ), refreshPayments);
  useEffect(() => {
    if (!wallet?.nextReleaseAt) return;
    const wait = Date.parse(wallet.nextReleaseAt) - Date.now() + 60_000;
    const timer = setTimeout(refreshPayments, Math.min(2_000_000_000, Math.max(1000, wait)));
    return () => clearTimeout(timer);
  }, [wallet, refreshPayments]);

  const handleRequestPayout = async () => {
    const amount = parseFloat(payoutAmount);
    if (!amount || amount < 1) {
      reportJourneyAction("payout_request", "blocked");
      setPayoutError("Enter at least ₹1");
      return;
    }
    if (amount > (wallet?.withdrawableBalance || 0)) {
      reportJourneyAction("payout_request", "blocked");
      setPayoutError("Amount exceeds available balance");
      return;
    }

    try {
      setRequestingPayout(true);
      setPayoutError("");
      if (payoutRequest.current?.amount !== amount) payoutRequest.current = { amount, id: crypto.randomUUID() };
      const { message } = await payoutApi.request({ amount, requestId: payoutRequest.current.id });
      payoutRequest.current = null;
      setPayoutSuccess(message || "Payout request submitted.");
      setPayoutAmount("");
      await fetchAllData();
    } catch (err) {
      setPayoutError(err.message || "Failed to request payout");
    } finally {
      setRequestingPayout(false);
    }
  };

  // Stats cards — unified from both data sources
  const statsCards = [
    {
      label: "Total Earnings",
      value: `₹${(earningsData?.totalEarnings || 0).toLocaleString("en-IN")}`,
      subtitle: "After platform fee",
      icon: IndianRupee,
    },
    {
      label: "Available for Withdrawal",
      value: `₹${(wallet?.withdrawableBalance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
      subtitle: wallet?.withdrawableBalance >= 1 ? "Eligible earnings" : "₹1 minimum withdrawal",
      icon: Wallet,
    },
    {
      label: "Pending Earnings",
      value: `₹${(wallet?.pendingBalance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
      subtitle: wallet?.feedbackHoldBalance > 0
        ? `₹${wallet.feedbackHoldBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })} awaiting session feedback`
        : "Earnings release after session feedback and the earnings hold",
      feedbackAction: wallet?.feedbackHoldBalance > 0,
      icon: Clock,
    },
    {
      label: "Total Withdrawn",
      value: `₹${(wallet?.withdrawnBalance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
      subtitle: `${earningsData?.completedTransactions || 0} completed sessions`,
      icon: Banknote,
    },
  ];

  const earningsFilterTabs = ["All", ...Object.keys(PAYMENT_STATUS_META)];
  const walletTxTypeFilters = ["", "EARNING", "PENALTY", "REFUND_DEBIT", "REFUND_HOLD", "PAYOUT"];

  // Filtered earnings transactions
  const filteredEarnings = (earningsData?.transactions || []).filter((txn) => {
    if (!Object.hasOwn(PAYMENT_STATUS_META, txn.status)) return false;
    const matchesSearch =
      [txn.mentee, txn.service, txn.transactionRef].some((value) =>
        value?.toLowerCase().includes(earningsSearchQuery.trim().toLowerCase()));
    const matchesTab = earningsStatusFilter === "All" || txn.status === earningsStatusFilter;
    return matchesSearch && matchesTab;
  });

  if (loading || loadFailed) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Payouts" />
        {loading ? <LoadingSkeleton kind="finance" label="Loading balances and transactions" /> : (
          <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
            <p role="alert">We couldn’t load your balances and transactions.</p>
            <div><button type="button" className={styles.secondary} onClick={() => void fetchAllData()}>Try again</button></div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Payouts" description="Check your balance, request a withdrawal, or review your transactions." />
      <div className={styles.stack}>
        {wallet?.paymentMode === "sandbox" && (
          <p role="status" className={styles.muted}>Sandbox mode · Payments and withdrawals are simulated.</p>
        )}
        {wallet?.nextReleaseAt && (
          <p role="status" className={styles.muted}>
            Feedback received. The next hold on ₹{wallet.nextReleaseAmount.toFixed(2)} ends on{" "}
            {format(new Date(wallet.nextReleaseAt), "dd MMM yyyy, hh:mm a")}.
          </p>
        )}
        {/* Balance Cards */}
        <section className={styles.metricGrid} aria-label="Earnings and balances">
          {statsCards.map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <article
                key={idx}
                className={`${styles.panel} ${styles.panelPadding} ${styles.metric}`}
              >
                <Icon size={18} aria-hidden="true" />
                <div>
                  <p className={styles.metricValue}>
                    {stat.value}
                  </p>
                  <p className="mt-1 text-[0.7rem] font-bold text-[var(--muted)]">{stat.label}</p>
                  {stat.subtitle && (
                    <p className="mt-1 text-xs font-medium text-[var(--muted)]">
                      {stat.subtitle}
                    </p>
                  )}
                  {stat.feedbackAction && <Link href="/mentor/bookings#pending-feedback" className="mt-2 inline-block text-xs font-bold text-[var(--accent)] underline">
                    View feedback to write
                  </Link>}
                </div>
              </article>
            );
          })}
        </section>

        {/* Request Payout */}
        <section className={`${styles.panel} ${styles.panelPadding}`}>
          <h2 className="text-xl font-bold text-[var(--ink)]">Request Payout</h2>
          <p className="mt-2 text-[0.8rem] text-[var(--muted)] font-medium">
            Withdraw your available balance to your registered bank account. The minimum withdrawal is ₹1 after platform fees. Smaller earnings accumulate in your wallet.
          </p>

          <p className="mt-2 text-sm text-[var(--muted)]">
            In withdrawal ₹{(wallet?.reservedBalance || 0).toFixed(2)} · Held for refunds ₹{(wallet?.refundHoldBalance || 0).toFixed(2)}
          </p>
          {!wallet?.payoutAccountLinked && (
            <p className="mt-2 text-sm text-amber-800">Contact support to link a verified payout account.</p>
          )}
          {wallet?.payoutAccountLinked && !wallet?.payoutsEnabled && (
            <p className="mt-2 text-sm text-amber-800">Withdrawals are currently paused.</p>
          )}

          <form className="mt-6 flex flex-wrap gap-3 items-start" onSubmit={(event) => {
            event.preventDefault();
            if (!payoutDisabled && !requestingPayout && payoutAmount) void handleRequestPayout();
          }}>
            <div className="flex items-center rounded-lg border border-[var(--field-border)] overflow-hidden flex-1 min-w-[min(100%,12rem)] max-w-sm">
              <span className="px-4 py-3 bg-[var(--tint)] text-[var(--muted)] font-bold text-sm border-r border-[var(--rule)]">
                ₹
              </span>
              <input
                type="number"
                aria-label="Withdrawal amount in rupees"
                value={payoutAmount}
                onChange={(e) => {
                  setPayoutAmount(e.target.value);
                  setPayoutError("");
                  setPayoutSuccess("");
                }}
                placeholder="Enter amount"
                min="1"
                step="0.01"
                max={wallet?.withdrawableBalance || 0}
                className="min-w-0 flex-1 px-3 py-3 text-base font-semibold bg-transparent"
              />
            </div>
            <button
              type="submit"
              disabled={payoutDisabled || requestingPayout || !payoutAmount}
              className={styles.primary}
            >
              {requestingPayout ? (
                <span className="flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin" />
                  Requesting...
                </span>
              ) : (
                "Request Payout"
              )}
            </button>
            <Link href="/terms-of-service" className={styles.secondary} target="_blank" rel="noopener">
              <Info size={16} aria-hidden="true" /> View terms
            </Link>
          </form>

          {payoutError && (
            <div className="mt-4 flex items-center gap-2 border border-[#EF4444] bg-[#FEE2E2] px-4 py-2.5">
              <AlertCircle size={16} className="text-[#99263f] shrink-0" />
              <p role="alert" className="text-[0.75rem] font-bold text-[#991B1B]">{payoutError}</p>
            </div>
          )}
          {payoutSuccess && (
            <div className="mt-4 flex items-center gap-2 border border-[#22C55E] bg-[#DCFCE7] px-4 py-2.5">
              <CheckCircle size={16} className="text-[#214e34] shrink-0" />
              <p role="status" className="text-[0.75rem] font-bold text-[#166534]">{payoutSuccess}</p>
            </div>
          )}
        </section>

        {/* Transaction History — Tabbed */}
        <section className={styles.panel} aria-labelledby="mentor-transactions">
          {/* Section Header with Tabs & Filters */}
          <div className={`${styles.panelPadding} border-b border-[var(--rule)]`}>
            <h2 className={`${styles.sectionTitle} mb-3`} id="mentor-transactions">Transaction history</h2>
            <div className="flex flex-col gap-3">
              {/* Tab Switcher */}
              <div className={styles.switcher} role="group" aria-label="Transaction history views">
                {[
                  { key: "earnings", label: "Earnings" },
                  { key: "wallet", label: "Wallet Transactions" },
                  { key: "payouts", label: "Payout History" },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={activeTab === tab.key}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Filters — contextual per tab */}
              {activeTab === "earnings" && (
                <div className="flex flex-wrap gap-2">
                  {earningsFilterTabs.map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setEarningsStatusFilter(tab)}
                      aria-pressed={earningsStatusFilter === tab}
                      className={`border border-[var(--rule)] px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        earningsStatusFilter === tab
                          ? "bg-[var(--ink)] text-white"
                          : "bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--tint)]"
                      }`}
                    >
                      {PAYMENT_STATUS_META[tab]?.label ?? "All"}
                    </button>
                  ))}
                </div>
              )}
              {activeTab === "wallet" && (
                <div className="flex flex-wrap gap-2">
                  {walletTxTypeFilters.map((type) => {
                    const label =
                      type === "" ? "All" : TX_TYPE_META[type]?.label || type;
                    return (
                      <button
                        key={type}
                        onClick={() => setWalletTxFilter(type)}
                        aria-pressed={walletTxFilter === type}
                        className={`border border-[var(--rule)] px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                          walletTxFilter === type
                            ? "bg-[var(--ink)] text-white"
                            : "bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--tint)]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Search Bar — only for earnings tab */}
            {activeTab === "earnings" && (
              <div className="relative w-full xl:max-w-xl mt-4">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                  size={18}
                />
                <input
                  type="search"
                  aria-label="Search by mentee, session, or transaction ID"
                  placeholder="Search earnings"
                  value={earningsSearchQuery}
                  onChange={(e) => setEarningsSearchQuery(e.target.value)}
                  className="w-full border border-[var(--rule)] py-2 pl-10 pr-4 text-xs font-semibold outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] motion-safe:transition-colors bg-[var(--surface)]"
                />
              </div>
            )}
          </div>

          {/* Content */}
          <div className="p-3 sm:p-6 flex flex-col gap-4 bg-[var(--surface)] rounded-b-xl border-t-0">

            {/* ─── Earnings Tab ─── */}
            {activeTab === "earnings" && (
              <>
                {filteredEarnings.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="font-bold text-[var(--muted)] italic">
                      No confirmed payments or refunds found.
                    </p>
                  </div>
                ) : (
                  filteredEarnings.map((txn) => {
                    const statusMeta = PAYMENT_STATUS_META[txn.status];
                    const refundedAmount = txn.refundedAmount ?? (txn.status === "REFUNDED" ? txn.grossAmount : null);
                    return (
                      <article
                        key={txn.id}
                        className="flex flex-col sm:flex-row sm:justify-between border border-[var(--rule)] p-5 gap-4"
                      >
                        <div className="flex gap-4 relative">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--rule)] bg-[var(--plum-tint)] text-[var(--ink)]">
                            <ArrowDownLeft size={20} strokeWidth={2.5} />
                          </div>
                          <div className="flex flex-col justify-center">
                            <h3 className="font-bold text-[var(--ink)] text-sm">
                              {txn.mentee}
                            </h3>
                            <p className="text-[0.65rem] font-semibold text-[var(--muted)] mt-1">
                              {txn.service}
                            </p>
                            <p className="text-[0.65rem] font-semibold text-[var(--muted)] mt-0.5">
                              {format(new Date(txn.date), "dd MMM yyyy, hh:mm a")}
                            </p>
                            <p className="text-xs font-medium text-[var(--muted)] mt-4">
                              Transaction Ref:{" "}
                              <span className="font-extrabold">
                                {txn.transactionRef}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col sm:items-end gap-2 justify-start pt-1">
                          {txn.status === "SUCCESS" && (
                            <p className="text-xl font-extrabold text-[#715018] tracking-tight">
                              ₹{txn.amount.toLocaleString("en-IN")}
                            </p>
                          )}
                          {txn.status !== "SUCCESS" && refundedAmount != null && (
                            <p className="text-sm font-bold text-[var(--ink)]">
                              Refunded to mentee ₹{refundedAmount.toLocaleString("en-IN")}
                            </p>
                          )}
                          {txn.latestRefund && (
                            <p className="text-xs font-semibold text-[var(--muted)]">{refundProgressLabel(txn.latestRefund)}</p>
                          )}
                          <span className={styles.badge} data-tone={statusMeta.tone}>{statusMeta.label}</span>
                        </div>
                      </article>
                    );
                  })
                )}
              </>
            )}

            {/* ─── Wallet Transactions Tab ─── */}
            {activeTab === "wallet" && (
              <>
                {walletTransactions.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="font-bold text-[var(--muted)] italic">
                      No wallet transactions found.
                    </p>
                  </div>
                ) : (
                  walletTransactions.map((tx) => {
                    const typeMeta = TX_TYPE_META[tx.type] || TX_TYPE_META.EARNING;
                    const Icon = typeMeta.icon;
                    return (
                      <article
                        key={tx.id}
                        className="flex flex-col sm:flex-row sm:justify-between border border-[var(--rule)] p-5 gap-4"
                      >
                        <div className="flex gap-4">
                          <div
                            className={`flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--rule)] ${typeMeta.iconBg} ${typeMeta.iconColor}`}
                          >
                            <Icon size={20} strokeWidth={2.5} />
                          </div>
                          <div className="flex flex-col justify-center">
                            <h3 className="font-bold text-[var(--ink)] text-sm">
                              {tx.description || "Transaction"}
                            </h3>
                            <p className="text-[0.65rem] font-semibold text-[var(--muted)] mt-1">
                              {new Date(tx.createdAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                            {(tx.bookingId || tx.payoutId || tx.refundId) && (
                              <p className="mt-1 text-xs text-[var(--muted)]">
                                {tx.bookingId && `Booking ${tx.bookingId.slice(0, 8)}`}
                                {tx.payoutId && `Withdrawal ${tx.payoutId.slice(0, 8)}`}
                                {tx.refundId && ` · Refund ${tx.refundId.slice(0, 8)}`}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col sm:items-end gap-2 justify-start pt-1">
                          <p
                            className={`text-xl font-extrabold tracking-tight ${
                              tx.amount >= 0 ? "text-[#214e34]" : "text-[#99263f]"
                            }`}
                          >
                            {tx.amount >= 0 ? "+" : ""}₹
                            {Math.abs(tx.amount).toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                            })}
                          </p>
                          <span className={styles.badge} data-tone={typeMeta.tone}>{typeMeta.label}</span>
                        </div>
                      </article>
                    );
                  })
                )}
              </>
            )}

            {/* ─── Payout History Tab ─── */}
            {activeTab === "payouts" && (
              <>
                {payoutRequests.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="font-bold text-[var(--muted)] italic">
                      No payout requests yet.
                    </p>
                  </div>
                ) : (
                  payoutRequests.map((p) => {
                    const statusMeta =
                      PAYOUT_STATUS_META[p.status] || PAYOUT_STATUS_META.REQUESTED;
                    return (
                      <article
                        key={p.id}
                        className="flex flex-col sm:flex-row sm:justify-between border border-[var(--rule)] p-5 gap-4"
                      >
                        <div className="flex gap-4">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--rule)] bg-[var(--tint)] text-[var(--accent)]">
                            <Banknote size={20} strokeWidth={2.5} />
                          </div>
                          <div className="flex flex-col justify-center">
                            <h3 className="font-bold text-[var(--ink)] text-sm">
                              Payout Request
                            </h3>
                            {p.transactionRef && (
                              <p className="text-xs font-medium text-[var(--muted)] mt-1">
                                Ref:{" "}
                                <span className="font-extrabold">
                                  {p.transactionRef}
                                </span>
                              </p>
                            )}
                            <p className="text-[0.65rem] font-semibold text-[var(--muted)] mt-1">
                              {new Date(p.requestedAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col sm:items-end gap-2 justify-start pt-1">
                          <p className="text-xl font-extrabold text-[var(--accent)] tracking-tight">
                            ₹
                            {p.netAmount.toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                            })}
                          </p>
                          <span className={styles.badge} data-tone={statusMeta.tone}>{statusMeta.label}</span>
                        </div>
                      </article>
                    );
                  })
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
