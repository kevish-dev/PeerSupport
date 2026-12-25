"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useState, useEffect } from "react";
import {
  BarChart3,
  Calendar,
  IndianRupee,
  Star,
  TrendingUp,
  Clock,
  Users,
  Zap,
  Target,
  CheckCircle,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Repeat,
  Activity,
} from "lucide-react";
import { mentorBookingApi } from "../../../lib/api";
import { toast } from "sonner";
import { resolveUploadUrl } from "../../../lib/api";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

// ─── Color palette for session types / services ─────────────────────────────
const SERVICE_COLORS = [
  { bar: "var(--accent)" },
  { bar: "#846235" },
  { bar: "#566a5f" },
  { bar: "#765a80" },
  { bar: "#635941" },
  { bar: "#75484e" },
];

// ─── Star display ───────────────────────────────────────────────────────────
function StarRating({ rating, size = 14 }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          size={size}
          className={s <= rating ? "text-[#715018]" : "text-[var(--muted)]"}
          fill={s <= rating ? "var(--soft)" : "none"}
          strokeWidth={2}
        />
      ))}
    </div>
  );
}

// ─── SVG Line Chart ─────────────────────────────────────────────────────────
function MiniLineChart({ data, width = 600, height = 200 }) {
  if (!data || data.length === 0) return null;

  const maxVal = Math.max(...data.map((d) => d.amount), 1);
  const padding = { top: 20, right: 30, bottom: 40, left: 60 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const points = data.map((d, i) => ({
    x: padding.left + (i / Math.max(data.length - 1, 1)) * chartW,
    y: padding.top + chartH - (d.amount / maxVal) * chartH,
    ...d,
  }));

  const pathD = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ");

  // Area fill
  const areaD = `${pathD} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`;

  // Y-axis labels
  const yLabels = [0, Math.round(maxVal / 2), maxVal];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      style={{ maxHeight: `${height}px` }}
    >
      {/* Grid lines */}
      {yLabels.map((val, i) => {
        const y = padding.top + chartH - (val / maxVal) * chartH;
        return (
          <g key={i}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y}
              y2={y}
              stroke="#E5E7EB"
              strokeDasharray="4 4"
            />
            <text
              x={padding.left - 10}
              y={y + 4}
              textAnchor="end"
              className="text-[10px] fill-gray-400 font-semibold"
            >
              ₹{val.toLocaleString("en-IN")}
            </text>
          </g>
        );
      })}

      {/* Area */}
      <path d={areaD} fill="url(#areaGradient)" opacity="0.15" />
      <defs>
        <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Line */}
      <path d={pathD} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      {/* Dots + labels */}
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2.5" />
          <text
            x={p.x}
            y={padding.top + chartH + 20}
            textAnchor="middle"
            className="text-[10px] fill-gray-500 font-bold"
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

// ─── Horizontal bar for earnings/sessions by service ────────────────────────
function HorizontalBar({ name, value, maxValue, color, format = "currency" }) {
  const pct = maxValue > 0 ? (value / maxValue) * 100 : 0;
  return (
    <div className="flex items-center gap-4">
      <span className="text-xs font-bold text-[var(--muted)] w-32 truncate shrink-0">
        {name}
      </span>
      <div className="flex-1 h-3 bg-[var(--progress-track)] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full motion-safe:transition-colors duration-700"
          style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-xs font-extrabold text-[var(--ink)] w-20 text-right shrink-0">
        {format === "currency"
          ? `₹${value.toLocaleString("en-IN")}`
          : value.toLocaleString("en-IN")}
      </span>
    </div>
  );
}

// ─── Progress ring (circular) ───────────────────────────────────────────────
function ProgressRing({ percentage, size = 80, strokeWidth = 8, color = "var(--accent)" }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(percentage, 100) / 100) * circumference;

  return (
    <svg width={size} height={size} className="transform -rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="#E5E7EB"
        strokeWidth={strokeWidth}
        fill="none"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={color}
        strokeWidth={strokeWidth}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="motion-safe:transition-colors duration-1000 ease-out"
      />
    </svg>
  );
}

// ─── Section wrapper with colored border ────────────────────────────────────
function AnalyticsSection({ id, title, icon: Icon, children }) {
  return (
    <section id={id} className={styles.panel} aria-labelledby={`${id}-heading`}>
      <header className={`${styles.panelPadding} flex items-center gap-2 border-b border-[var(--rule)]`}>
        <Icon size={18} className="text-[var(--accent)]" aria-hidden="true" />
        <h2 className={styles.sectionTitle} id={`${id}-heading`}>{title}</h2>
      </header>
      <div className={styles.panelPadding}>{children}</div>
    </section>
  );
}

function StatMini({ icon: Icon, value, label, subtitle }) {
  return (
    <div className={`${styles.panel} ${styles.panelPadding} ${styles.metric}`}>
      <Icon size={18} aria-hidden="true" />
      <div><p className={styles.muted}>{label}</p><p className={styles.metricValue}>{value}</p></div>
      {subtitle && <p className={`text-xs ${styles.muted}`}>{subtitle}</p>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════════════════════

export default function MentorAnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await mentorBookingApi.getAnalytics();
        setData(res.data?.analytics);
      } catch (e) {
        console.error(e);
        toast.error("Failed to load analytics");
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  if (loading || !data) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Analytics" />
        {loading ? <LoadingSkeleton kind="analytics" label="Loading analytics" /> : <p className={styles.notice}>No analytics data available.</p>}
      </div>
    );
  }

  const { sessionAnalytics, earningsAnalytics, ratingsAndFeedback, demandInsights, utilisationMetrics } = data;

  // Compute max values for bar charts
  const maxEarningByService = Math.max(
    ...earningsAnalytics.earningsByService.map((s) => s.amount),
    1
  );
  const maxSessionByType = Math.max(
    ...sessionAnalytics.sessionsByType.map((s) => s.count),
    1
  );
  const maxPeakDay = Math.max(
    ...demandInsights.peakBookingDays.map((d) => d.count),
    1
  );

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Analytics" description="Review your bookings, earnings, feedback, and availability trends." />
      <nav aria-label="Analytics sections" className={`${styles.actions} mb-4`}>
        <a href="#session-analytics" className={styles.secondary}>Sessions</a>
        <a href="#earnings-analytics" className={styles.secondary}>Earnings</a>
        <a href="#ratings-feedback" className={styles.secondary}>Ratings and feedback</a>
        <a href="#demand-insights" className={styles.secondary}>Demand</a>
        <a href="#utilisation" className={styles.secondary}>Utilisation</a>
      </nav>

      <div className={styles.stack}>
        {/* ════════════════════════════════════════════════════════════════
            1. SESSION ANALYTICS
            ════════════════════════════════════════════════════════════════ */}
        <AnalyticsSection
          id="session-analytics" title="Session Analytics"
          icon={BarChart3}
        >
          {/* Stat cards */}
          <div className={`${styles.metricGrid} mb-6`}>
            <StatMini
              icon={BarChart3}
              value={sessionAnalytics.totalSessions}
              label="Total Sessions"
              subtitle="All time"
            />
            <StatMini
              icon={Calendar}
              value={sessionAnalytics.monthSessions}
              label="Sessions This Month"
            />
            <StatMini
              icon={CheckCircle}
              value={`${sessionAnalytics.completionRate}%`}
              label="Completion Rate"
              subtitle="vs cancelled/no-show"
            />
            <StatMini
              icon={Clock}
              value={sessionAnalytics.upcoming7Days}
              label="Upcoming (7 days)"
              subtitle="Confirmed"
            />
          </div>

          {/* Sessions by Type — Table */}
          <div>
            <h3 className="text-xs font-extrabold text-[var(--muted)] uppercase tracking-widest mb-4">
              Sessions By Type
            </h3>
            <div className="overflow-x-auto" tabIndex={0} aria-label="Sessions by type table">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--rule)]">
                    <th className="text-left py-2 text-xs font-bold text-[var(--muted)] w-8">
                      &nbsp;
                    </th>
                    <th className="text-left py-2 text-xs font-bold text-[var(--muted)]">
                      Session Type
                    </th>
                    <th className="text-center py-2 text-xs font-bold text-[var(--muted)] w-20">
                      Count
                    </th>
                    <th className="text-right py-2 text-xs font-bold text-[var(--muted)] w-48">
                      Share
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sessionAnalytics.sessionsByType.map((s, i) => {
                    const color = SERVICE_COLORS[i % SERVICE_COLORS.length];
                    return (
                      <tr
                        key={s.name}
                        className="border-b border-[var(--rule)] hover:bg-[var(--tint)]/50 transition-colors"
                      >
                        <td className="py-3">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: color.bar }}
                          />
                        </td>
                        <td className="py-3 font-bold text-[var(--ink)] text-sm">
                          {s.name}
                        </td>
                        <td className="py-3 text-center font-extrabold text-[var(--ink)]">
                          {s.count}
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-3 justify-end">
                            <div className="w-24 h-2 bg-[var(--progress-track)] rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full motion-safe:transition-colors duration-700"
                                style={{
                                  width: `${s.share}%`,
                                  backgroundColor: color.bar,
                                }}
                              />
                            </div>
                            <span className="text-xs font-bold text-[var(--muted)] w-10 text-right">
                              {s.share}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[var(--rule)]">
                    <td className="py-3" />
                    <td className="py-3 font-extrabold text-[var(--muted)] text-xs">
                      Total
                    </td>
                    <td className="py-3 text-center font-extrabold text-[var(--ink)]">
                      {sessionAnalytics.totalByType}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </AnalyticsSection>

        {/* ════════════════════════════════════════════════════════════════
            2. EARNINGS ANALYTICS
            ════════════════════════════════════════════════════════════════ */}
        <AnalyticsSection
          id="earnings-analytics" title="Earnings Analytics"
          icon={IndianRupee}
        >
          {/* Stat cards */}
          <div className={`${styles.metricGrid} mb-6`}>
            <StatMini
              icon={IndianRupee}
              value={`₹${earningsAnalytics.totalEarnings.toLocaleString("en-IN")}`}
              label="Total Earnings"
              subtitle="After platform fee"
            />
            <div className="flex flex-col items-start gap-2 p-4 border border-[var(--rule)] bg-[var(--surface)]">
              <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-[var(--tint)]">
                <TrendingUp size={18} className="text-[#715018]" strokeWidth={2.5} />
              </div>
              <div>
                <p className="text-2xl font-extrabold tracking-tight text-[var(--ink)] leading-none">
                  ₹{earningsAnalytics.monthEarnings.toLocaleString("en-IN")}
                </p>
                <p className="text-[0.65rem] font-bold text-[var(--muted)] mt-1">
                  This Month
                </p>
                {earningsAnalytics.monthChangePercent !== 0 && (
                  <div className="flex items-center gap-1 mt-1">
                    {earningsAnalytics.monthChangePercent > 0 ? (
                      <ArrowUp size={10} className="text-[#214e34]" />
                    ) : (
                      <ArrowDown size={10} className="text-[#99263f]" />
                    )}
                    <span
                      className={`text-[0.55rem] font-bold ${
                        earningsAnalytics.monthChangePercent > 0
                          ? "text-[#214e34]"
                          : "text-[#99263f]"
                      }`}
                    >
                      {Math.abs(earningsAnalytics.monthChangePercent)}% vs last
                      month
                    </span>
                  </div>
                )}
              </div>
            </div>
            <StatMini
              icon={Target}
              value={`₹${earningsAnalytics.avgPerSession.toLocaleString("en-IN")}`}
              label="Avg Per Session"
            />
            <div className="flex flex-col items-start gap-2 p-4 border border-[var(--rule)] bg-[var(--surface)]">
              <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-[var(--tint)]">
                <Sparkles size={18} className="text-[var(--accent)]" strokeWidth={2.5} />
              </div>
              <div>
                <p className="text-lg font-extrabold tracking-tight text-[var(--ink)] leading-tight">
                  {earningsAnalytics.topEarningService}
                </p>
                <p className="text-[0.65rem] font-bold text-[var(--muted)] mt-1">
                  Top Earning Service
                </p>
              </div>
            </div>
          </div>

          {/* Earnings Trend Line Chart */}
          <div className="mb-8">
            <h3 className="text-xs font-extrabold text-[var(--muted)] uppercase tracking-widest mb-4">
              Earnings Trend — Last 6 Months
            </h3>
            <div className="bg-[var(--surface)] p-4 border border-[var(--rule)]">
              <MiniLineChart data={earningsAnalytics.earningsTrend} />
            </div>
          </div>

          {/* Earnings by Service */}
          <div>
            <h3 className="text-xs font-extrabold text-[var(--muted)] uppercase tracking-widest mb-4">
              Earnings By Service Type
            </h3>
            <div className="flex flex-col gap-3">
              {earningsAnalytics.earningsByService.map((s, i) => (
                <HorizontalBar
                  key={s.name}
                  name={s.name}
                  value={s.amount}
                  maxValue={maxEarningByService}
                  color={SERVICE_COLORS[i % SERVICE_COLORS.length].bar}
                />
              ))}
              {earningsAnalytics.earningsByService.length === 0 && (
                <p className="text-sm text-[var(--muted)] font-semibold italic">
                  No earnings data yet
                </p>
              )}
            </div>
          </div>
        </AnalyticsSection>

        {/* ════════════════════════════════════════════════════════════════
            3. RATINGS & FEEDBACK
            ════════════════════════════════════════════════════════════════ */}
        <AnalyticsSection
          id="ratings-feedback" title="Ratings & Feedback"
          icon={Star}
        >
          <div className="flex flex-col lg:flex-row gap-8">
            {/* Overall rating */}
            <div className="flex flex-col items-center justify-center gap-3 min-w-[180px]">
              <div className="relative">
                <ProgressRing
                  percentage={(ratingsAndFeedback.averageRating / 5) * 100}
                  size={120}
                  strokeWidth={10}
                  color="var(--accent)"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold text-[var(--ink)]">
                    {ratingsAndFeedback.averageRating.toFixed(1)}
                  </span>
                </div>
              </div>
              <StarRating rating={Math.round(ratingsAndFeedback.averageRating)} size={16} />
              <p className="text-xs font-bold text-[var(--muted)]">
                {ratingsAndFeedback.totalReviewCount} total reviews
              </p>
            </div>

            {/* Star distribution */}
            <div className="flex-1">
              <div className="flex flex-col gap-2.5">
                {ratingsAndFeedback.starDistribution.map((s) => (
                  <div key={s.star} className="flex items-center gap-3">
                    <span className="text-sm font-bold text-[var(--muted)] w-6 text-right">
                      {s.star}★
                    </span>
                    <div className="flex-1 h-3.5 bg-[var(--progress-track)] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full motion-safe:transition-colors duration-700 bg-[var(--plum)]"
                        style={{ width: `${Math.max(s.percentage, 1)}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-[var(--muted)] w-12 text-right">
                      {s.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Reviews */}
          <div className="mt-8">
            <h3 className="text-xs font-extrabold text-[var(--muted)] uppercase tracking-widest mb-4">
              Recent Reviews
            </h3>
            {ratingsAndFeedback.recentReviews.length === 0 ? (
              <p className="text-sm text-[var(--muted)] font-semibold italic">
                No reviews yet
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {ratingsAndFeedback.recentReviews.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 border border-[var(--rule)] bg-[var(--surface)] hover:border-[var(--rule)] transition-colors"
                  >
                    <div className="flex items-center gap-3 mb-2">
                      {r.authorPicture ? (
                        <img
                          src={resolveUploadUrl(r.authorPicture)}
                          alt={r.authorName}
                          className="w-8 h-8 rounded-full object-cover border border-white "
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--ink)] flex items-center justify-center text-white text-xs font-bold">
                          {r.authorName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[var(--ink)] truncate">
                          {r.authorName}
                        </p>
                        <p className="text-[0.6rem] font-semibold text-[var(--muted)]">
                          {new Date(r.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                      <StarRating rating={r.rating} size={12} />
                    </div>
                    {r.review && (
                      <p className="text-xs text-[var(--muted)] font-medium leading-relaxed line-clamp-3">
                        &ldquo;{r.review}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </AnalyticsSection>

        {/* ════════════════════════════════════════════════════════════════
            4 & 5. DEMAND INSIGHTS + UTILISATION (side by side on large screens)
            ════════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
          {/* ── 4. DEMAND INSIGHTS ── */}
          <AnalyticsSection
            id="demand-insights" title="Demand Insights"
            icon={Zap}
          >
            {/* Most booked service */}
            <div className="mb-6">
              <h3 className="text-[0.6rem] font-extrabold text-[var(--muted)] uppercase tracking-widest mb-2">
                Most Booked Service
              </h3>
              <div className="p-4 border border-[var(--rule)] bg-[var(--tint)]">
                <p className="text-lg font-extrabold text-[var(--ink)]">
                  {demandInsights.mostBookedService}
                </p>
                <p className="text-xs font-semibold text-[var(--muted)] mt-1">
                  {demandInsights.mostBookedServiceCount} bookings
                </p>
              </div>
            </div>

            {/* Client Repeat Rate */}
            <div className="mb-6">
              <h3 className="text-[0.6rem] font-extrabold text-[var(--muted)] uppercase tracking-widest mb-2">
                Client Repeat Rate
              </h3>
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <div className="h-4 bg-[var(--progress-track)] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#22C55E] motion-safe:transition-colors duration-700"
                      style={{
                        width: `${Math.max(demandInsights.clientRepeatRate, 2)}%`,
                      }}
                    />
                  </div>
                </div>
                <span className="text-xl font-extrabold text-[var(--ink)]">
                  {demandInsights.clientRepeatRate}%
                </span>
              </div>
              <p className="text-[0.6rem] font-semibold text-[var(--muted)] mt-1">
                {demandInsights.repeatMentees} of {demandInsights.totalUniqueMentees} mentees have booked multiple times
              </p>
            </div>

            {/* Peak Booking Days */}
            <div>
              <h3 className="text-[0.6rem] font-extrabold text-[var(--muted)] uppercase tracking-widest mb-3">
                Peak Booking Days
              </h3>
              <div className="flex items-end gap-2 h-32">
                {demandInsights.peakBookingDays.map((d, i) => {
                  const pct =
                    maxPeakDay > 0 ? (d.count / maxPeakDay) * 100 : 0;
                  return (
                    <div
                      key={d.day}
                      className="flex-1 flex flex-col items-center justify-end h-full"
                    >
                      <span className="text-[0.55rem] font-bold text-[var(--muted)] mb-1">
                        {d.count}
                      </span>
                      <div
                        className="w-full rounded-t-md motion-safe:transition-colors duration-700"
                        style={{
                          height: `${Math.max(pct, 4)}%`,
                          backgroundColor:
                            SERVICE_COLORS[i % SERVICE_COLORS.length].bar,
                          opacity: 0.8,
                        }}
                      />
                      <span className="text-[0.55rem] font-bold text-[var(--muted)] mt-1">
                        {d.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </AnalyticsSection>

          {/* ── 5. UTILISATION METRICS ── */}
          <AnalyticsSection
            id="utilisation" title="Utilisation Metrics"
            icon={Activity}
          >
            {/* Slot Utilisation Rate */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-[var(--muted)]">
                  Slot Utilisation Rate
                </h3>
                <span className="text-2xl font-extrabold text-[var(--ink)]">
                  {utilisationMetrics.slotUtilisationRate}%
                </span>
              </div>
              <div className="h-4 bg-[var(--progress-track)] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--ink)] motion-safe:transition-colors duration-700"
                  style={{
                    width: `${Math.max(utilisationMetrics.slotUtilisationRate, 2)}%`,
                  }}
                />
              </div>
              <p className="text-[0.55rem] font-semibold text-[var(--muted)] mt-1">
                Booked slots vs available slots (last 30 days)
              </p>
            </div>

            {/* Cancellation Rate */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-[var(--muted)]">
                  Cancellation Rate
                </h3>
                <span className="text-2xl font-extrabold text-[var(--ink)]">
                  {utilisationMetrics.cancellationRate}%
                </span>
              </div>
              <div className="h-4 bg-[var(--progress-track)] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--plum)] motion-safe:transition-colors duration-700"
                  style={{
                    width: `${Math.max(utilisationMetrics.cancellationRate, 2)}%`,
                  }}
                />
              </div>
              <p className="text-[0.55rem] font-semibold text-[var(--muted)] mt-1">
                Across all cancelled bookings vs total
              </p>
            </div>

            {/* Count Boxes */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="flex flex-col items-center p-4 border border-[var(--rule)] bg-[#DCFCE7]">
                <span className="text-3xl font-extrabold text-[#16A34A]">
                  {utilisationMetrics.sessionsCompleted}
                </span>
                <span className="text-[0.6rem] font-bold text-[#166534] mt-1">
                  Sessions Completed
                </span>
              </div>
              <div className="flex flex-col items-center p-4 border border-[var(--rule)] bg-[#FEE2E2]">
                <span className="text-3xl font-extrabold text-[#99263f]">
                  {utilisationMetrics.sessionsCancelled}
                </span>
                <span className="text-[0.6rem] font-bold text-[#991B1B] mt-1">
                  Sessions Cancelled
                </span>
              </div>
            </div>

            {/* Free Cancellation Quota */}
            <div className="p-4 border border-[#F97316] bg-[var(--gold-tint)]">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-[var(--ink)]">
                  Free Cancellation Quota
                </h3>
                <span className="text-sm font-extrabold text-[#715018]">
                  {utilisationMetrics.freeCancellationsUsed} / {utilisationMetrics.freeCancellationsTotal} Used
                </span>
              </div>
              <div className="h-3 bg-[var(--progress-track)] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full motion-safe:transition-colors duration-700"
                  style={{
                    width: `${
                      utilisationMetrics.freeCancellationsTotal > 0
                        ? (utilisationMetrics.freeCancellationsUsed /
                            utilisationMetrics.freeCancellationsTotal) *
                          100
                        : 0
                    }%`,
                    backgroundColor:
                      utilisationMetrics.freeCancellationsUsed >=
                      utilisationMetrics.freeCancellationsTotal
                        ? "#EF4444"
                        : "#F97316",
                  }}
                />
              </div>
              <p className="text-[0.55rem] font-semibold text-[var(--muted)] mt-1.5">
                {utilisationMetrics.freeCancellationsTotal -
                  utilisationMetrics.freeCancellationsUsed}{" "}
                free cancellations remaining this year. After exhausting,
                a 5% penalty applies.
              </p>
            </div>
          </AnalyticsSection>
        </div>
      </div>
    </div>
  );
}
