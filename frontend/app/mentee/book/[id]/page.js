"use client";

import LoadingSkeleton from "../../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Star, UserRound } from "lucide-react";
import { publicMentorApi, resolveUploadUrl } from "../../../../lib/api";
import MentorBookingPage from "../../../../components/mentee/v2/MentorBookingPage";
import WorkspacePageHeader from "../../../../components/shared/WorkspacePageHeader";
import styles from "../../../../components/shared/Workspace.module.css";

export default function BookMentorPage({ params, searchParams }) {
  const { id: mentorProfileId } = params;
  const [mentor, setMentor] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    publicMentorApi.getMentorProfile(mentorProfileId).then((result) => {
      if (active) setMentor(result.data?.mentor || result.data);
    }).catch(() => {
      if (active) setMentor(null);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [mentorProfileId]);

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Book a Session">
        <Link className={styles.secondary} href="/mentee/find-mentors"><ArrowLeft size={16} aria-hidden="true" /> Back to Explore</Link>
      </WorkspacePageHeader>
      {loading ? <LoadingSkeleton kind="booking" label="Loading mentor details" /> : !mentor ? (
        <p className={styles.notice} role="alert">We couldn’t load this mentor’s booking page.</p>
      ) : (
        <div className={`${styles.stack} max-w-3xl`}>
          <div className={`${styles.panel} ${styles.panelPadding} flex flex-wrap items-center gap-3`}>
            <span className={styles.menteeAvatar} aria-hidden="true">
              {mentor.profilePicture ? <img src={resolveUploadUrl(mentor.profilePicture)} alt="" /> : <UserRound size={19} />}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className={styles.sectionTitle}>{mentor.name || "Mentor"}</h2>
              {mentor.bio && <p className={`line-clamp-2 ${styles.muted}`}>{mentor.bio}</p>}
            </div>
            {Number(mentor.averageRating) > 0 && (
              <span className={`${styles.badge} items-center gap-1`}>
                <Star size={14} fill="var(--soft)" aria-hidden="true" /> {Number(mentor.averageRating).toFixed(1)}
              </span>
            )}
          </div>
          <MentorBookingPage key={`${mentorProfileId}:${searchParams?.serviceId || ""}`}
            mentorProfileId={mentorProfileId} initialMentor={mentor}
            initialServiceId={typeof searchParams?.serviceId === "string" ? searchParams.serviceId : ""} />
        </div>
      )}
    </div>
  );
}
