"use client";

import LoadingSkeleton from "../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import useAuthStore from "../../store/useAuthStore";
import MentorOnboardingWizard from "../../components/mentor/MentorOnboardingWizard";
import MenteeOnboardingWizard from "../../components/mentee/MenteeOnboardingWizard";
import { menteeProfileApi, mentorProfileApi } from "../../lib/api";
import { isStaff, staffHome } from "../../lib/staffRoles";
import brand from "../landingTheme.module.css";
import styles from "../../components/onboarding/Onboarding.module.css";

const loadingProfile = { status: "loading", data: null };

function OnboardingProfile({ api, profileId, Wizard, onComplete }) {
  const [profile, setProfile] = useState(profileId ? loadingProfile : { status: "ready", data: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!profileId) return;
    let active = true;
    api.getMine().then((result) => {
      if (active) setProfile({ status: "ready", data: result.data?.profile || null });
    }).catch((error) => {
      if (active) setProfile({ status: error.status === 404 ? "ready" : "error", data: null });
    });
    return () => { active = false; };
  }, [api, profileId, attempt]);

  if (profile.status === "error") {
    return (
      <div className={styles.status}>
        <p role="alert">We couldn’t load your saved profile. Try again to continue.</p>
        <button type="button" className={styles.secondary} onClick={() => {
          setProfile(loadingProfile);
          setAttempt((previous) => previous + 1);
        }}>Try again</button>
      </div>
    );
  }

  if (profile.status === "loading") {
    return <LoadingSkeleton kind="onboarding" label="Loading your saved profile" />;
  }

  return <Wizard existingProfile={profile.data} onComplete={onComplete} />;
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isLoading, hasCheckedSession, fetchCurrentUser } = useAuthStore();
  const isMentee = user?.role === "MENTEE";
  const isMentor = user?.role === "MENTOR";
  const profilePath = isMentee ? "/mentee/profile" : "/mentor/profile";
  let redirect = null;
  if (!user) redirect = "/auth?mode=login";
  else if (isStaff(user.role)) redirect = staffHome(user.role);
  else if (!isMentee && !isMentor) redirect = "/";
  else if (user.onboardingCompleted) redirect = profilePath;

  useEffect(() => {
    if (!hasCheckedSession) fetchCurrentUser();
  }, [hasCheckedSession, fetchCurrentUser]);

  useEffect(() => {
    if (hasCheckedSession && !isLoading && redirect) router.replace(redirect);
  }, [hasCheckedSession, isLoading, redirect, router]);

  const profileId = isMentee ? user?.menteeProfileId : user?.mentorProfileId;
  return (
    <main className={`${brand.theme} ${styles.page}`}>
      {!hasCheckedSession || isLoading || redirect ? (
        <LoadingSkeleton kind="onboarding" label="Loading onboarding" />
      ) : (
        <OnboardingProfile
          key={`${user.id}:${profileId || "new"}`}
          api={isMentee ? menteeProfileApi : mentorProfileApi}
          profileId={profileId}
          Wizard={isMentee ? MenteeOnboardingWizard : MentorOnboardingWizard}
          onComplete={() => router.replace(profilePath)}
        />
      )}
    </main>
  );
}
