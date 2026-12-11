"use client";

import { useEffect, useState } from "react";
import {
  BarChart3, Calendar, Clock, CheckCircle2, Circle, Target,
  Users, Award, MessageSquare, TrendingUp, Star,
  ChevronRight, BookOpen, FileText, GraduationCap,
} from "lucide-react";
import { menteeAnalyticsApi, resolveUploadUrl } from "../../../lib/api";
import { format } from "date-fns";

import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

import Link from "next/link";

const CHART_COLORS = ["var(--accent)", "var(--soft)", "#725477", "#536b60"];

function SessionsByTypeChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-[var(--muted)] font-medium">
        No session data yet
      </div>
    );
  }

  const maxCount = Math.max(...data.map(d => d.count), 1);

  return (
    <div className="flex items-end gap-3 overflow-x-auto" style={{ minHeight: 200 }}>
      {data.map((item, idx) => {
        const heightPct = (item.count / maxCount) * 100;
        return (
          <div key={idx} className="flex max-w-20 flex-[1_0_3rem] flex-col items-center gap-2">
            <span className="text-xs font-bold text-[var(--ink)]">{item.count}</span>
            <div
              className="w-full motion-safe:transition-colors duration-700 ease-out"
              style={{
                height: `${Math.max(heightPct * 1.6, 20)}px`,
                backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                minWidth: 36,
              }}
            />
            <span className="text-[10px] font-bold text-[var(--muted)] text-center leading-tight line-clamp-2">
              {item.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   HORIZONTAL BAR CHART (for college breakdown)
   ═══════════════════════════════════════════════════════════════════ */
function HorizontalBarChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-[var(--muted)] font-medium">
        No mentor data yet
      </div>
    );
  }

  const maxCount = Math.max(...data.map(d => d.count), 1);

  return (
    <div className="space-y-3">
      {data.map((item, idx) => (
        <div key={idx} className="flex items-center gap-3">
          <span className="text-xs font-bold text-[var(--muted)] w-16 truncate flex-shrink-0">
            {item.college.length > 8 ? item.college.slice(0, 8) : item.college}
          </span>
          <div className="flex-1 h-6 bg-[var(--tint)] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full motion-safe:transition-colors duration-700 ease-out"
              style={{
                width: `${(item.count / maxCount) * 100}%`,
                backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                minWidth: 24,
              }}
            />
          </div>
          <span className="text-xs font-bold text-[var(--ink)] w-6 text-right">{item.count}</span>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   LINE CHART (for satisfaction trend) — pure CSS/SVG
   ═══════════════════════════════════════════════════════════════════ */
function SatisfactionTrendChart({ data }) {
  const validData = data.filter(d => d.avgRating !== null);

  if (validData.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-[var(--muted)] font-medium">
        No satisfaction data yet
      </div>
    );
  }

  const width = 300;
  const height = 140;
  const padding = { top: 20, right: 20, bottom: 30, left: 30 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const minR = 0;
  const maxR = 5;

  const points = data.map((d, i) => {
    const x = padding.left + (i / Math.max(data.length - 1, 1)) * chartW;
    const rating = d.avgRating ?? 0;
    const y = padding.top + chartH - ((rating - minR) / (maxR - minR)) * chartH;
    return { x, y, rating: d.avgRating, label: d.label };
  });

  const validPoints = points.filter(p => p.rating !== null);
  const pathD = validPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ minWidth: 250 }}>
        {/* Grid lines */}
        {[1, 2, 3, 4, 5].map(v => {
          const y = padding.top + chartH - ((v - minR) / (maxR - minR)) * chartH;
          return (
            <g key={v}>
              <line x1={padding.left} y1={y} x2={width - padding.right} y2={y} stroke="#F3F4F6" strokeWidth="1" />
              <text x={padding.left - 8} y={y + 3} textAnchor="end" className="text-[8px] fill-gray-400">{v}</text>
            </g>
          );
        })}

        {/* Line */}
        <path d={pathD} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {/* Points */}
        {validPoints.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill="var(--accent)" stroke="white" strokeWidth="2" />
          </g>
        ))}

        {/* X Labels */}
        {points.map((p, i) => (
          <text key={i} x={p.x} y={height - 5} textAnchor="middle" className="text-[8px] fill-gray-500 font-medium">
            {p.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   FEEDBACK THEMES BAR CHART
   ═══════════════════════════════════════════════════════════════════ */
function FeedbackThemesChart({ themes }) {
  if (!themes || themes.length === 0) return null;

  const barColors = CHART_COLORS;

  return (
    <div className="space-y-3">
      {themes.map((theme, idx) => (
        <div key={idx} className="flex items-center gap-3">
          <span className="text-xs font-bold text-[var(--muted)] w-28 truncate flex-shrink-0">
            {theme.label}
          </span>
          <div className="flex-1 h-4 bg-[var(--tint)] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full motion-safe:transition-colors duration-700 ease-out"
              style={{
                width: `${theme.score}%`,
                backgroundColor: barColors[idx % barColors.length],
              }}
            />
          </div>
          <span className="text-[10px] font-bold text-[var(--muted)] w-14 text-right">
            {theme.score}/{theme.maxScore}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   CIRCULAR PROGRESS RING
   ═══════════════════════════════════════════════════════════════════ */
function CircularProgress({ percentage, size = 80, strokeWidth = 6, color = "var(--accent)" }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <svg width={size} height={size} className="transform -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#F3F4F6" strokeWidth={strokeWidth} />
      <circle
        cx={size / 2} cy={size / 2} r={radius} fill="none"
        stroke={color} strokeWidth={strokeWidth}
        strokeDasharray={circumference} strokeDashoffset={offset}
        strokeLinecap="round"
        className="motion-safe:transition-colors duration-1000 ease-out"
      />
    </svg>
  );
}

function SectionTitle({ title }) {
  return <h2 className={`${styles.sectionTitle} mb-4 mt-6`}>{title}</h2>;
}

function CardShell({ children, className = "" }) {
  return <div className={`${styles.panel} ${className}`}>{children}</div>;
}

function CardHeader({ children }) {
  return <div className={`${styles.panelPadding} border-b border-[var(--rule)] bg-[var(--tint)]`}>{children}</div>;
}

export default function MenteeAnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mockGoal, setMockGoal] = useState(6);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await menteeAnalyticsApi.getAnalytics();
        setData(res.data);
      } catch (err) {
        setError(err?.message || 'Failed to load analytics');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading || error || !data) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Analytics" />
        {loading ? <p role="status">Loading your analytics…</p> : (
          <p className={styles.notice} role="alert">{error || "Analytics unavailable."}</p>
        )}
      </div>
    );
  }

  const { sessionTracking, progressTracking, mentorInteraction, feedbackInsights } = data;

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Analytics" description="Track your sessions, preparation progress, and mentor feedback." />

      {/* ═══════════════════════════════════════════════════════════════
         1. SESSION TRACKING
         ═══════════════════════════════════════════════════════════════ */}
      <SectionTitle title="Session Tracking" />

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 mb-6">
        <CardShell>
          <div className="p-5">
            <p className="text-xs font-bold text-[var(--muted)] mb-1">Total Sessions – All Time</p>
            <p className="text-4xl font-black text-[var(--ink)]">{sessionTracking.totalSessions}</p>
          </div>
        </CardShell>
        <CardShell>
          <div className="p-5">
            <p className="text-xs font-bold text-[var(--muted)] mb-1">Completed Sessions</p>
            <p className="text-4xl font-black text-[var(--ink)]">{sessionTracking.completedCount}</p>
          </div>
        </CardShell>
      </div>

      {/* Sessions by Type */}
      <CardShell className="mb-6">
        <CardHeader>
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <BarChart3 size={16} />
            Sessions by Type
          </h3>
        </CardHeader>
        <div className="p-5">
          <SessionsByTypeChart data={sessionTracking.sessionsByType} />
        </div>
      </CardShell>

      {/* Upcoming Sessions */}
      <CardShell className="mb-6">
        <CardHeader>
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <Calendar size={16} />
            Upcoming Sessions
          </h3>
        </CardHeader>
        <div className="p-5">
          {sessionTracking.upcomingSessions.length > 0 ? (
            <div className="space-y-3">
              {sessionTracking.upcomingSessions.map(session => (
                <div key={session.id} className="flex items-center gap-3 border border-[var(--rule)] p-3 hover:bg-[var(--tint)] transition-colors">
                  <div className="h-10 w-10 overflow-hidden rounded-full border border-[var(--rule)] bg-[var(--tint)] flex-shrink-0">
                    {session.mentorPicture ? (
                      <img src={resolveUploadUrl(session.mentorPicture)} alt={session.mentorName} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm font-bold text-[var(--muted)]">
                        {session.mentorName?.charAt(0)}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[var(--ink)] truncate">{session.mentorName}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {session.serviceType} • {format(new Date(session.startTime), "MMM d, yyyy • h:mm a")}
                    </p>
                  </div>
                  <ChevronRight size={16} className="text-[var(--muted)] flex-shrink-0" />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-sm text-[var(--muted)] font-medium py-6">No upcoming sessions</p>
          )}
        </div>
      </CardShell>

      {/* Session History Timeline */}
      <CardShell className="mb-10">
        <CardHeader>
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <Clock size={16} />
            Session History Timeline
          </h3>
        </CardHeader>
        <div className="p-5">
          {sessionTracking.sessionHistory.length > 0 ? (
            <div className="relative">
              {/* Timeline line */}
              <div className="absolute left-[18px] top-3 bottom-3 w-0.5 bg-gray-200" />
              <div className="space-y-0">
                {sessionTracking.sessionHistory.map((item, idx) => (
                  <div key={item.id} className="flex gap-4 py-3 relative">
                    {/* Timeline dot */}
                    <div
                      className="w-[10px] h-[10px] rounded-full flex-shrink-0 mt-1.5 z-10 ring-4 ring-white"
                      style={{ backgroundColor: item.statusColor }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[var(--ink)]">{item.mentorName}</p>
                        <span
                          className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: item.statusColor }}
                        >
                          {item.status.replace(/_/g, ' ')}
                        </span>
                        {item.rating && (
                          <span className="flex items-center gap-0.5 text-xs text-yellow-500 font-bold">
                            <Star size={10} className="fill-current" /> {item.rating}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-0.5">
                        {item.serviceType} • {format(new Date(item.startTime), "EEE, MMM d, yyyy")}
                      </p>
                    </div>
                    <ChevronRight size={14} className="text-gray-300 flex-shrink-0 mt-1" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-center text-sm text-[var(--muted)] font-medium py-6">No session history yet</p>
          )}
        </div>
      </CardShell>

      {/* ═══════════════════════════════════════════════════════════════
         2. PROGRESS TRACKING
         ═══════════════════════════════════════════════════════════════ */}
      <SectionTitle title="Progress Tracking" />

      {/* Preparation Checklist Completion */}
      <CardShell className="mb-6">
        <CardHeader>
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <CheckCircle2 size={16} />
            Preparation Checklist Completion
          </h3>
        </CardHeader>
        <div className="p-5">
          <div className="flex items-center gap-6 mb-6">
            <div className="relative">
              <CircularProgress percentage={progressTracking.checklistPercentage} size={80} color="var(--accent)" />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-lg font-black text-[var(--ink)]">{progressTracking.checklistPercentage}%</span>
              </div>
            </div>
            <p className="text-xs text-[var(--muted)] font-medium">
              {progressTracking.completedChecklist} of {progressTracking.totalChecklist} items done
            </p>
          </div>

          <div className="space-y-3">
            {progressTracking.checklistItems.map(item => (
              <label key={item.key} className="flex items-center gap-3 cursor-default">
                {item.completed ? (
                  <CheckCircle2 size={18} className="text-[var(--accent)] flex-shrink-0" />
                ) : (
                  <Circle size={18} className="text-gray-300 flex-shrink-0" />
                )}
                <span className={`text-sm font-medium ${item.completed ? 'text-[var(--ink)] line-through' : 'text-[var(--muted)]'}`}>
                  {item.label}
                </span>
              </label>
            ))}
          </div>
        </div>
      </CardShell>

      {/* Preparation Checklist Detail */}
      <CardShell className="mb-6">
        <CardHeader>
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <FileText size={16} />
            Preparation Checklist
          </h3>
        </CardHeader>
        <div className="p-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div>
              <p className="text-[10px] font-bold text-[var(--muted)] uppercase mb-1">Shortcut Id</p>
              <p className="text-sm font-bold text-[var(--ink)]">{progressTracking.preparationChecklist.shortcutId || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[var(--muted)] uppercase mb-1">Name of College</p>
              <p className="text-sm font-bold text-[var(--ink)]">{progressTracking.preparationChecklist.nameOfCollege || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[var(--muted)] uppercase mb-1">GPA</p>
              <p className="text-sm font-bold text-[var(--ink)]">{progressTracking.preparationChecklist.gpa || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[var(--muted)] uppercase mb-1">Upload</p>
              <p className="text-sm font-bold text-[var(--ink)]">{progressTracking.preparationChecklist.upload || 0}</p>
            </div>
          </div>

          <div className="border-t border-[var(--rule)] pt-4">
            <Link href="/mentee/find-mentors" className={styles.secondary}>Find a mentor for a mock interview</Link>
          </div>
        </div>
      </CardShell>

      {/* Goal Completion Rate */}
      <CardShell className="mb-10">
        <CardHeader>
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <Target size={16} />
            Goal Completion Rate
          </h3>
        </CardHeader>
        <div className="p-5">
          <p className="text-xs text-[var(--muted)] mb-2 font-medium">
            Goal based on preparation milestones
          </p>

          <div className="flex items-center gap-4 mb-4">
            <div className="relative flex items-center gap-3">
              <CircularProgress percentage={progressTracking.goalCompletion.percentage} size={64} strokeWidth={5} color="var(--accent)" />
              <div className="absolute inset-0 flex items-center justify-center" style={{ width: 64, height: 64 }}>
                <Award size={20} className="text-[var(--accent)]" />
              </div>
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--ink)]">
                {progressTracking.goalCompletion.mockInterviewsDone} of {progressTracking.goalCompletion.mockInterviewGoal} mock interviews completed
              </p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="h-4 bg-[var(--tint)] rounded-full overflow-hidden mb-4">
            <div
              className="h-full rounded-full motion-safe:transition-colors duration-1000 ease-out"
              style={{
                width: `${progressTracking.goalCompletion.percentage}%`,
                backgroundColor: "var(--accent)",
              }}
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-[var(--muted)]">Set goal (mock interviews)</span>
            <div className="flex items-center border border-[var(--rule)] overflow-hidden">
              <button
                onClick={() => setMockGoal(g => Math.max(1, g - 1))}
                className="px-2 py-1 text-xs font-bold text-[var(--muted)] hover:bg-[var(--tint)] transition-colors"
              >
                −
              </button>
              <span className="px-3 py-1 text-xs font-bold text-[var(--ink)] bg-[var(--surface)]">{mockGoal}</span>
              <button
                onClick={() => setMockGoal(g => g + 1)}
                className="px-2 py-1 text-xs font-bold text-[var(--muted)] hover:bg-[var(--tint)] transition-colors"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </CardShell>

      {/* ═══════════════════════════════════════════════════════════════
         3. MENTOR INTERACTION
         ═══════════════════════════════════════════════════════════════ */}
      <SectionTitle title="Mentor Interaction" />

      {/* Mentor Stats */}
      <div className="grid gap-4 sm:grid-cols-2 mb-6">
        <CardShell>
          <div className="p-5">
            <p className="text-xs font-bold text-[var(--muted)] mb-1 flex items-center gap-1">
              <Users size={12} /> All Unique/Repeat mentors so far
            </p>
            <p className="text-4xl font-black text-[var(--ink)]">{mentorInteraction.totalUniqueMentors}</p>
          </div>
        </CardShell>
        <CardShell>
          <div className="p-5">
            <p className="text-xs font-bold text-[var(--muted)] mb-1 flex items-center gap-1">
              <Star size={12} /> Most Booked/Interacted Mentor
            </p>
            {mentorInteraction.mostBookedMentor ? (
              <div className="flex items-center gap-3 mt-2">
                <div className="h-10 w-10 rounded-full border border-[var(--rule)] bg-[var(--tint)] overflow-hidden flex-shrink-0">
                  {mentorInteraction.mostBookedMentor.picture ? (
                    <img
                      src={resolveUploadUrl(mentorInteraction.mostBookedMentor.picture)}
                      alt={mentorInteraction.mostBookedMentor.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-sm font-bold text-[var(--muted)]">
                      {mentorInteraction.mostBookedMentor.name?.charAt(0)}
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--ink)]">{mentorInteraction.mostBookedMentor.name}</p>
                  <p className="text-xs text-[var(--muted)]">{mentorInteraction.mostBookedMentor.sessionCount} sessions</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)] mt-2">No mentors yet</p>
            )}
          </div>
        </CardShell>
      </div>

      {/* Mentors by College */}
      <CardShell className="mb-10">
        <CardHeader>
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <GraduationCap size={16} />
            Mentors by College
          </h3>
        </CardHeader>
        <div className="p-5">
          <HorizontalBarChart data={mentorInteraction.mentorsByCollege} />
        </div>
      </CardShell>

      {/* ═══════════════════════════════════════════════════════════════
         4. FEEDBACK & LEARNING INSIGHTS
         ═══════════════════════════════════════════════════════════════ */}
      <SectionTitle title="Feedback & Learning Insights" />

      <div className="grid gap-6 md:grid-cols-2 mb-10">
        {/* Recurring Feedback Themes */}
        <CardShell>
          <CardHeader>
            <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
              <MessageSquare size={16} />
              Recurring Feedback Themes
            </h3>
          </CardHeader>
          <div className="p-5">
            <FeedbackThemesChart themes={feedbackInsights.recurringFeedbackThemes} />
          </div>
        </CardShell>

        {/* Session Satisfaction Trend */}
        <CardShell>
          <CardHeader>
            <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
              <TrendingUp size={16} />
              Session Satisfaction Trend
            </h3>
          </CardHeader>
          <div className="p-5">
            <SatisfactionTrendChart data={feedbackInsights.satisfactionTrend} />
          </div>
        </CardShell>
      </div>

      {/* Recent Feedback */}
      {feedbackInsights.recentFeedback.length > 0 && (
        <CardShell className="mb-10">
          <CardHeader>
            <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
              <BookOpen size={16} />
              Recent Mentor Feedback
            </h3>
          </CardHeader>
          <div className="p-5 space-y-4">
            {feedbackInsights.recentFeedback.map(fb => (
              <div key={fb.id} className="border border-[var(--rule)] p-4 hover:bg-[var(--tint)] transition-colors">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-bold text-[var(--ink)]">{fb.mentorName}</span>
                  <span className="text-xs text-[var(--muted)]">•</span>
                  <span className="text-xs text-[var(--muted)]">{format(new Date(fb.date), "MMM d, yyyy")}</span>
                </div>
                {fb.strengths && (
                  <div className="mb-1">
                    <span className="text-[10px] font-bold text-emerald-600 uppercase">Strengths: </span>
                    <span className="text-xs text-[var(--muted)]">{fb.strengths}</span>
                  </div>
                )}
                {fb.weaknesses && (
                  <div className="mb-1">
                    <span className="text-[10px] font-bold text-orange-500 uppercase">Areas to Improve: </span>
                    <span className="text-xs text-[var(--muted)]">{fb.weaknesses}</span>
                  </div>
                )}
                {fb.recommendations && (
                  <div>
                    <span className="text-[10px] font-bold text-[var(--accent)] uppercase">Recommendations: </span>
                    <span className="text-xs text-[var(--muted)]">{fb.recommendations}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </CardShell>
      )}
    </div>
  );
}
