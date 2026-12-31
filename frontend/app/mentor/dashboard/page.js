"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { IndianRupee, Calendar, Users, Star, Video, ArrowRight } from "lucide-react";
import { useState, useEffect } from "react";
import { mentorBookingApi } from "../../../lib/api";
import { toast } from "sonner";
import { format, isToday, isTomorrow, addDays } from "date-fns";
import Link from "next/link";
import HomepageLink from "../../../components/shared/HomepageLink";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

export default function MentorDashboardPage() {
  const [stats, setStats] = useState(null);
  const [upcomingSessions, setUpcomingSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, sessionsRes] = await Promise.all([
          mentorBookingApi.getDashboardStats(),
          mentorBookingApi.getSessions()
        ]);
        
        setStats(statsRes.data?.stats);
        
        // Filter sessions within next 7 days
        const now = new Date();
        const next7Days = addDays(now, 7);
        const sessions = sessionsRes.data?.upcomingSessions || [];
        const next7DaysSessions = sessions.filter(session => {
          const sessionDate = new Date(session.startTime);
          return sessionDate >= now && sessionDate <= next7Days;
        });
        
        setUpcomingSessions(next7DaysSessions);
      } catch (e) {
        setLoadFailed(true);
        toast.error("Failed to load dashboard data");
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const getSessionDateLabel = (dateString) => {
    const date = new Date(dateString);
    if (isToday(date)) return "Today";
    if (isTomorrow(date)) return "Tomorrow";
    return format(date, "MMM d");
  };


  const cards = [
    {
      label: "Total Revenue",
      value: `₹${stats?.totalEarnings?.toLocaleString() || 0}`,
      subtitle: `This month: ₹${stats?.monthEarnings?.toLocaleString() || 0}`,
      icon: IndianRupee,
    },
    {
      label: "Total Sessions",
      value: stats?.totalSessions || 0,
      subtitle: `This month: ${stats?.monthSessions || 0}`,
      icon: Calendar,
    },
    {
      label: "Active Mentees",
      value: stats?.activeMentees || 0,
      subtitle: "Unique bookings",
      icon: Users,
    },
    {
      label: "Average Rating",
      value: stats?.averageRating?.toFixed(1) || "N/A",
      subtitle: "Based on reviews",
      icon: Star,
    },
  ];

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Home">
        <HomepageLink className={styles.secondary} />
      </WorkspacePageHeader>

      {loadFailed ? <p className={styles.notice} role="alert">We couldn’t load your dashboard.</p> : (
        <div className={styles.stack}>
          {loading ? <LoadingSkeleton kind="metrics" label="Loading your mentoring overview" /> : (
            <section aria-label="Mentoring overview" className={styles.metricGrid}>
              {cards.map(({ label, value, subtitle, icon: Icon }) => (
                <article key={label} className={`${styles.panel} ${styles.panelPadding} ${styles.metric}`}>
                  <Icon size={18} aria-hidden="true" />
                  <div><p className={styles.muted}>{label}</p><p className={styles.metricValue}>{value}</p></div>
                  <p className={`text-sm ${styles.muted}`}>{subtitle}</p>
                </article>
              ))}
            </section>
          )}

          <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`} aria-labelledby="upcoming-sessions">
            <div className={styles.serviceHeader}>
              <div>
                <h2 className={styles.sectionTitle} id="upcoming-sessions">Upcoming sessions</h2>
                <p className={styles.muted}>Next 7 days</p>
              </div>
              <Link href="/mentor/bookings" className={styles.secondary}>View all sessions <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            {loading ? <LoadingSkeleton kind="rows" label="Loading sessions" /> : upcomingSessions.length ? (
              <ul className={styles.sessionList}>
                {upcomingSessions.map((session) => (
                  <li key={session.id}>
                    <div>
                      <p className="font-bold">{session.mentee?.name || "Mentee"}</p>
                      <p className={styles.muted}>{session.serviceName}</p>
                    </div>
                    <time className="font-bold" dateTime={session.startTime}>
                      {getSessionDateLabel(session.startTime)} · {format(new Date(session.startTime), "h:mm a")}
                    </time>
                    <Link href={`/meeting/${session.id}`} className={styles.primary}><Video size={16} aria-hidden="true" /> Join</Link>
                  </li>
                ))}
              </ul>
            ) : <p className={styles.muted}>No sessions booked in the next 7 days.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
