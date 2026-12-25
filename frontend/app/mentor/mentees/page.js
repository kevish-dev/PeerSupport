"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { format } from "date-fns";
import { mentorBookingApi, resolveUploadUrl } from "../../../lib/api";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import MentorBookingDetailsModal from "../../../components/mentor/MentorBookingDetailsModal";
import SessionFeedbackModal from "../../../components/shared/SessionFeedbackModal";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import styles from "../../../components/shared/Workspace.module.css";

export default function MyMenteesPage() {
  const [mentees, setMentees] = useState(null);
  const [selectedMentee, setSelectedMentee] = useState(null);
  const [history, setHistory] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [booking, setBooking] = useState(null);
  const [feedbackBooking, setFeedbackBooking] = useState(null);
  const [revision, setRevision] = useState(0);
  const selectedId = selectedMentee?.id;

  useEffect(() => {
    let active = true;
    mentorBookingApi.listMentees().then((result) => {
      if (!active) return;
      const list = result.data?.mentees || [];
      setMentees(list);
      setSelectedMentee(list[0] || null);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    mentorBookingApi.listBookingsForMentee(selectedId).then((result) => {
      if (active) setHistory({ id: selectedId, sessions: result.data?.bookings || [] });
    }).catch(() => {
      if (active) setHistory({ id: selectedId, error: true });
    });
    return () => { active = false; };
  }, [selectedId, revision]);

  function refreshHistory() {
    setHistory(null);
    setRevision((previous) => previous + 1);
  }

  const matches = mentees?.filter((mentee) =>
    [mentee.name, mentee.email].some((value) => value?.toLowerCase().includes(query.trim().toLowerCase()))
  ) || [];
  const currentHistory = history?.id === selectedId ? history : null;

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="My Mentees" description="Find a mentee and review your sessions together." />
      {loadError ? <p className={styles.notice} role="alert">We couldn’t load your mentees.</p> : !mentees ? (
        <LoadingSkeleton kind="support" label="Loading your mentees" />
      ) : !mentees.length ? (
        <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
          <h2 className={styles.sectionTitle}>No mentees yet</h2>
          <p className={styles.muted}>Mentees appear here after booking a session with you.</p>
        </section>
      ) : (
        <div className={styles.menteesGrid}>
          <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`} aria-label="Mentee list">
            <Field label="Search mentees" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
            {!matches.length ? <p className={styles.muted}>No mentees match your search.</p> : (
              <ul className={styles.menteesList}>
                {matches.map((mentee) => (
                  <li key={mentee.id}>
                    <button type="button" aria-pressed={selectedId === mentee.id} onClick={() => {
                      if (selectedId === mentee.id) return;
                      setHistory(null);
                      setSelectedMentee(mentee);
                    }}>
                      <span className={styles.menteeAvatar} aria-hidden="true">
                        {mentee.profilePicture
                          ? <img src={resolveUploadUrl(mentee.profilePicture)} alt="" />
                          : mentee.name?.charAt(0) || "M"}
                      </span>
                      <span className="min-w-0">
                        <strong className="block">{mentee.name || "Mentee"}</strong>
                        <span className={`block text-sm ${styles.muted}`}>{mentee.email}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {selectedMentee && (
            <section className={styles.stack} aria-label="Mentee session history">
              <div className={`${styles.panel} ${styles.panelPadding} ${styles.serviceFooter}`}>
                <h2 className={styles.sectionTitle}>{selectedMentee.name || "Mentee"}</h2>
                <Link href={`/mentees/${selectedId}`} target="_blank" rel="noopener" className={styles.secondary}>
                  View profile <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
              {!currentHistory ? <LoadingSkeleton kind="rows" label="Loading session history" /> : currentHistory.error ? (
                <div className={styles.notice}>
                  <p role="alert">We couldn’t load these sessions.</p>
                  <button type="button" className={styles.secondary} onClick={refreshHistory}>Try again</button>
                </div>
              ) : !currentHistory.sessions.length ? (
                <p className={`${styles.panel} ${styles.panelPadding} ${styles.muted}`}>No sessions on record for this mentee.</p>
              ) : currentHistory.sessions.map((session) => (
                <article key={session.id} className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className={styles.sectionTitle}>{session.serviceName || "Mentoring session"}</h3>
                      <p className={styles.muted}>
                        {format(new Date(session.startTime), "dd MMM yyyy, h:mm a")} · {session.durationMinutes || 0} min
                      </p>
                    </div>
                    {session.status && <span className={`text-sm capitalize ${styles.tag}`}>{session.status.toLowerCase().replaceAll("_", " ")}</span>}
                  </div>
                  {session.purposeOfCall && <p className={styles.bio}>{session.purposeOfCall}</p>}
                  <div className={styles.actions}>
                    <button type="button" className={styles.primary} onClick={() => setBooking(session)}>Booking details</button>
                    {(session.isFeedbackSubmitted || session.feedback) && (
                      <button type="button" className={styles.secondary} onClick={() => setFeedbackBooking(session.id)}>View feedback</button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
      )}

      {booking && (
        <MentorBookingDetailsModal session={booking} mentee={selectedMentee} onSessionUpdated={refreshHistory} onClose={() => setBooking(null)} />
      )}
      {feedbackBooking && (
        <SessionFeedbackModal bookingId={feedbackBooking} onClose={() => setFeedbackBooking(null)} />
      )}
    </div>
  );
}
