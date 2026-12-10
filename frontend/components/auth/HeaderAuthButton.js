"use client";

import { useEffect } from "react";
import Link from "next/link";
import useAuthStore from "../../store/useAuthStore";
import { isStaff, staffHome } from "../../lib/staffRoles";

export default function HeaderAuthButton({ className }) {
  const { user, hasCheckedSession, fetchCurrentUser } = useAuthStore();

  useEffect(() => {
    if (!hasCheckedSession) fetchCurrentUser();
  }, [hasCheckedSession, fetchCurrentUser]);

  if (!user) return <Link href="/auth?mode=login" className={className}>Sign in</Link>;

  const accountPath = isStaff(user.role)
    ? staffHome(user.role)
    : !user.onboardingCompleted
      ? "/onboarding"
      : user.role === "MENTOR" ? "/mentor/dashboard" : "/mentee/dashboard";

  return <Link href={accountPath} className={className}>My account</Link>;
}
