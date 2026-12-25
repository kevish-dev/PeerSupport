"use client";

import LoadingSkeleton from "../../../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import BookingWizard from "../../../../../components/mentee/v2/BookingWizard";
import WorkspacePageHeader from "../../../../../components/shared/WorkspacePageHeader";
import { bookingApi, publicMentorApi } from "../../../../../lib/api";
import styles from "../../../../../components/shared/Workspace.module.css";

export default function BookSessionPage() {
  const { mentorId } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mentor, setMentor] = useState(null);
  const [loading, setLoading] = useState(true);

  const profileHref = `/mentee/find-mentors/${encodeURIComponent(mentorId)}`;
  const serviceId = searchParams.get("serviceId");
  const service = mentor?.services?.find((item) => item.id === serviceId);
  const day = searchParams.get("date") || "";
  const time = searchParams.get("slotTime") || "";
  const slotStart = /^\d{4}-\d{2}-\d{2}$/.test(day) && /^\d{2}:\d{2}(:\d{2})?$/.test(time)
    ? new Date(`${day}T${time.length === 5 ? time + ":00" : time}+05:30`)
    : null;
  const duration = Number(service?.durationMinutes);
  const slot = slotStart && Number.isFinite(slotStart.getTime()) && duration > 0 && Number.isFinite(duration) ? {
    startTime: slotStart.toISOString(),
    endTime: new Date(slotStart.getTime() + duration * 60_000).toISOString(),
  } : null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    publicMentorApi.getMentorProfile(mentorId).then((result) => {
      if (active) setMentor(result.data?.mentor || result.data);
    }).catch(() => {
      if (active) setMentor(null);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [mentorId]);

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Book a Session" />
      {loading ? <LoadingSkeleton kind="form" label="Loading booking details" /> : mentor && service && slot ? (
        <div className="max-w-3xl">
          <BookingWizard key={`${mentorId}:${serviceId}:${slot.startTime}`} mentor={mentor} service={service}
            date={slotStart} slot={slot} onBack={() => router.push(profileHref)} createBooking={bookingApi.initiate} />
        </div>
      ) : (
        <div className={styles.notice}>
          <p role="alert">This booking option is unavailable. Choose an available service and time on the mentor’s profile.</p>
          <Link className={`${styles.secondary} mt-2`} href={profileHref}>Back to profile</Link>
        </div>
      )}
    </div>
  );
}
