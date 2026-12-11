"use client";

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

import WorkspaceNavigation from "../shared/WorkspaceNavigation";

export default function MentorSidebarShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();

  const {
    user,
    hasCheckedSession,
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
    }
  }, [hasCheckedSession, user, router]);

  const normalizedPath = normalizeMentorPath(pathname);
  const approved = isMentorApproved(user);
  const approvalMeta = getMentorApprovalMeta(user);

  const showRestrictedView =
    Boolean(user) &&
    user.role === "MENTOR" &&
    user.onboardingCompleted &&
    !approved &&
    !isMentorRouteAllowedWithoutApproval(normalizedPath);

  if (!user || user.role !== "MENTOR" || !user.onboardingCompleted) {
    return null;
  }

  return (
    <main className="h-screen bg-[#FAF9F6] flex flex-col md:flex-row text-black overflow-hidden">
      <WorkspaceNavigation
        role="Mentor"
        items={MENTOR_NAV_ITEMS.map((item) => ({ ...item, locked: item.requiresApproval && !approved }))}
        activePath={normalizedPath}
        homeHref={approved ? "/mentor/dashboard" : "/mentor/profile"}
      />

      <section className="flex-1 flex flex-col h-screen relative">
        {showRestrictedView ? (
          <div className="px-8 lg:px-12 h-full overflow-y-auto w-full">
            <div className="rounded-3xl border-2 border-black bg-[#fff7dd] p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-black/60">Access Restricted</p>
              <h3 className="mt-2 text-3xl font-extrabold tracking-[-0.03em]">{approvalMeta.title}</h3>
              <p className="mt-3 max-w-2xl text-base text-black/80">{approvalMeta.description}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/mentor/profile"
                  className="rounded-xl border-2 border-black bg-[#111827] px-5 py-2.5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5"
                >
                  Open Profile
                </Link>
              </div>
            </div>
          </div>
        ) : (
          children
        )}
      </section>
    </main>
  );
}
