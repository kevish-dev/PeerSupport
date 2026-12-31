"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Calendar, Clock, Star } from "lucide-react";
import { menteeDashboardApi, resolveUploadUrl } from "../../../lib/api";
import { canJoinSession, joinDisabledReason } from "../../../lib/sessionUtils";
import Link from "next/link";
import { format } from "date-fns";

import HomepageLink from "../../../components/shared/HomepageLink";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

function StatCard({ icon: Icon, value, label }) {
  return (
    <article className={`${styles.panel} ${styles.panelPadding} ${styles.metric}`}>
      <Icon size={18} aria-hidden="true" />
      <div><p className={styles.muted}>{label}</p><p className={styles.metricValue}>{value}</p></div>
    </article>
  );
}

function UpcomingSessionCard({ session }) {
  const router = useRouter();
  return (
  <div className={`${styles.panel} flex flex-wrap items-center justify-between gap-3 p-4`}>
    <div className="flex flex-1 min-w-0 items-center gap-3">
      <div className="h-12 w-12 shrink-0 overflow-hidden border border-[var(--rule)] bg-[var(--tint)]">
        {session.mentorPicture ? (
          <img
            src={resolveUploadUrl(session.mentorPicture)}
            alt={session.mentorName}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xl font-bold text-[var(--muted)]">
            {session.mentorName?.charAt(0) || "M"}
          </div>
        )}
      </div>
      <div>
        <h4 className="font-bold text-[var(--ink)]">{session.mentorName}</h4>
        <p className="text-sm font-medium text-[var(--muted)]">{session?.serviceType?.replace(/_/g, " ")}</p>
        <p className="mt-2 text-xs font-medium text-[var(--muted)]">
          {format(new Date(session.startTime), "EEE, MMM d • h:mm a")}
        </p>
      </div>
    </div>
    <button
      disabled={!canJoinSession(session.startTime, session.endTime)}
      className={styles.primary}
      onClick={() => {
         if (canJoinSession(session.startTime, session.endTime) && session.meetingLink) router.push(`/meeting/${session.bookingId || session.id}`);
      }}
      title={!canJoinSession(session.startTime, session.endTime) ? joinDisabledReason(session.startTime) : ""}
    >
      {canJoinSession(session.startTime, session.endTime) ? "Join" : joinDisabledReason(session.startTime)}
    </button>
  </div>
  );
}

const RecommendedMentorCard = ({ mentor }) => (
  <div className="flex flex-col border border-[var(--rule)] bg-[var(--surface)] p-4">
    <div className="flex gap-3">
      <div className="h-12 w-12 overflow-hidden border border-[var(--rule)] bg-[var(--tint)] shrink-0">
        {mentor.profilePicture ? (
          <img
            src={resolveUploadUrl(mentor.profilePicture)}
            alt={mentor.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[var(--muted)]">
            {mentor.name?.charAt(0) || "M"}
          </div>
        )}
      </div>
      <div className="flex flex-col overflow-hidden">
        <h4 className="truncate font-bold text-[var(--ink)] text-sm">{mentor.name}</h4>
        <p className="truncate text-xs font-medium text-[var(--muted)]">{mentor.pgCollege || mentor.ugCollege || "Mentor"}</p>
      </div>
    </div>
    
    <div className="mt-3 text-xs text-[var(--muted)] line-clamp-1 break-words">
       {mentor.expertise?.join(", ")}
    </div>

    {mentor.bio && (
      <p className="mt-1.5 text-xs text-[var(--muted)] line-clamp-2 break-words overflow-hidden leading-relaxed">
        {mentor.bio}
      </p>
    )}
    
    <div className="mt-2 flex items-center gap-2 text-xs font-bold text-[var(--muted)]">
      <span className="flex items-center text-[#72521f]">
        <Star className="mr-1 h-3 w-3 fill-current" />
        {mentor.rating > 0 ? mentor.rating.toFixed(1) : "New"}
      </span>
      <span>•</span>
      <span>{mentor.totalSessions} sessions</span>
    </div>
    
    <Link 
      href={mentor.id ? `/mentee/find-mentors/${mentor.id}` : "/mentee/find-mentors"}
      className={`${styles.secondary} mt-3`}
    >
      View Profile
    </Link>
  </div>
);

export default function MenteeDashboardPage() {
  const [dashboardData, setDashboardData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setIsLoading(true);
        const res = await menteeDashboardApi.getDashboardData();
        setDashboardData(res.data);
      } catch (err) {
        setError(err?.message || "Failed to load dashboard data");
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  if (isLoading || error || !dashboardData) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Home">
          <HomepageLink className={styles.secondary} />
        </WorkspacePageHeader>
        {isLoading ? <LoadingSkeleton kind="dashboard" count={3} label="Loading your dashboard" /> : <p className={styles.notice} role="alert">{error || "Dashboard unavailable."}</p>}
      </div>
    );
  }

  const { stats, upcomingSessions, recommendedMentors } = dashboardData;

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Home" description="Check your upcoming bookings and find a mentor for your next session.">
        <div className={styles.actions}>
          <HomepageLink className={styles.secondary} />
          <Link href="/mentee/find-mentors" className={styles.primary}>Explore Mentors</Link>
        </div>
      </WorkspacePageHeader>
      <section className={`${styles.metricGrid} mb-4`} aria-label="Learning overview">
        <StatCard icon={BookOpen} value={stats.totalSessions || 0} label="Total sessions" />
        <StatCard icon={Calendar} value={stats.upcomingSessions || 0} label="Upcoming sessions" />
        <StatCard icon={Clock} value={`${stats.hoursLearned || 0}h`} label="Hours learned" />
      </section>

      <div className={styles.menteeHomeGrid}>
        <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
          <div className={styles.serviceHeader}>
            <h2 className={styles.sectionTitle}>Upcoming sessions</h2>
            <Link href="/mentee/sessions" className={styles.secondary}>View all sessions</Link>
          </div>
          {upcomingSessions.length ? upcomingSessions.map((session) => (
            <UpcomingSessionCard key={session.id} session={session} />
          )) : <p className={styles.muted}>No upcoming sessions booked.</p>}
        </section>
        <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
          <h2 className={styles.sectionTitle}>Recommended mentors</h2>
          {recommendedMentors.length ? recommendedMentors.map((mentor) => (
            <RecommendedMentorCard key={mentor.id} mentor={mentor} />
          )) : <p className={styles.muted}>No recommendations available yet.</p>}
        </section>
      </div>
    </div>
  );
}
