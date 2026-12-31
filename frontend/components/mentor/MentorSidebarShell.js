"use client";

import SessionError from "../shared/SessionError";
import RouteSkeleton from "../shared/RouteSkeleton";
import { isStaff, staffHome } from "../../lib/staffRoles";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import useAuthStore from "../../store/useAuthStore";
import {
  MENTOR_NAV_ITEMS,
  getMentorApprovalMeta,
  isMentorApproved,
  isMentorRouteAllowedWithoutApproval,
  normalizeMentorPath,
} from "./mentorNavigation";

import brand from "../../app/landingTheme.module.css";
import styles from "../shared/Workspace.module.css";
import HomepageLink from "../shared/HomepageLink";
import WorkspaceNavigation from "../shared/WorkspaceNavigation";
import { rememberFeedbackLink, takeFeedbackLink } from "../../lib/feedbackReturn";

export default function MentorSidebarShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();

  const {
    user,
    hasCheckedSession,
    sessionError,
    fetchCurrentUser,
  } = useAuthStore();

  useEffect(() => {
    if (!hasCheckedSession) {
      fetchCurrentUser();
    }
  }, [hasCheckedSession, fetchCurrentUser]);

  useEffect(() => {
    if (!hasCheckedSession) {
      return;
    }

    if (!user) {
      rememberFeedbackLink("MENTOR", pathname);
      router.replace("/auth?mode=login");
      return;
    }

    if (user.role !== "MENTOR") {
      const targetPath =
        user.role === "MENTEE"
          ? "/mentee/dashboard"
          : isStaff(user.role)
            ? staffHome(user.role)
            : "/auth?mode=login";
      router.replace(targetPath);
      return;
    }

    if (!user.onboardingCompleted) {
      router.replace("/onboarding");
      return;
    }
    if (["/mentor", "/mentor/dashboard", "/mentor/profile"].includes(pathname) && isMentorApproved(user)) {
      const feedbackLink = takeFeedbackLink("MENTOR");
      if (feedbackLink) router.replace(feedbackLink);
    }
  }, [hasCheckedSession, user, router, pathname]);

  const normalizedPath = normalizeMentorPath(pathname);
  const approved = isMentorApproved(user);
  const approvalMeta = getMentorApprovalMeta(user);

  const showRestrictedView =
    Boolean(user) &&
    user.role === "MENTOR" &&
    user.onboardingCompleted &&
    !approved &&
    !isMentorRouteAllowedWithoutApproval(normalizedPath);

  if (sessionError) return <SessionError message={sessionError} onRetry={fetchCurrentUser} />;

  if (!user || user.role !== "MENTOR" || !user.onboardingCompleted) {
    return <RouteSkeleton />;
  }

  return (
    <div className={`${brand.theme} ${styles.shell}`}>
      <WorkspaceNavigation
        role="Mentor"
        items={MENTOR_NAV_ITEMS.map((item) => ({ ...item, locked: item.requiresApproval && !approved }))}
        activePath={normalizedPath}
        homeHref={approved ? "/mentor/dashboard" : "/mentor/profile"}
      />

      <main className={styles.content} id="mentor-content">
        {showRestrictedView ? (
          <div className={styles.page}>
            <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
              <h1 className={styles.title}>{approvalMeta.title}</h1>
              <p className={styles.muted}>{approvalMeta.description}</p>
              <div className={styles.actions}>
                <HomepageLink className={styles.secondary} />
                <Link href="/mentor/profile" className={styles.primary}>Open Profile</Link>
              </div>
            </section>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
