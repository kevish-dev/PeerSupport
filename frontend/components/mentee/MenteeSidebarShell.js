"use client";

import { isStaff, staffHome } from "../../lib/staffRoles";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import useAuthStore from "../../store/useAuthStore";
import {
  MENTEE_NAV_ITEMS,
  normalizeMenteePath,
} from "./menteeNavigation";
import { Home, CalendarDays, Compass, UserRound, BarChart3, CircleHelp } from "lucide-react";
import brand from "../../app/landingTheme.module.css";
import styles from "../shared/Workspace.module.css";
import WorkspaceNavigation from "../shared/WorkspaceNavigation";

const BOOKING_INTENT_KEY = "peersupport:booking-return";
const MENTOR_BOOKING_PATH = /^\/mentee\/(?:book|find-mentors)\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const BOOKING_INTENT_TTL_MS = 30 * 60 * 1000;

function rememberBookingPath(pathname) {
  if (!MENTOR_BOOKING_PATH.test(pathname)) return;
  try {
    sessionStorage.setItem(BOOKING_INTENT_KEY, JSON.stringify({ pathname, createdAt: Date.now() }));
  } catch {
    // The booking path is still accessible when browser storage is unavailable.
  }
}

function takeBookingPath() {
  try {
    const saved = sessionStorage.getItem(BOOKING_INTENT_KEY);
    if (!saved) return null;
    sessionStorage.removeItem(BOOKING_INTENT_KEY);
    const intent = JSON.parse(saved);
    if (MENTOR_BOOKING_PATH.test(intent?.pathname) && Date.now() - intent.createdAt < BOOKING_INTENT_TTL_MS) {
      return intent.pathname;
    }
  } catch {
    // The regular dashboard is the fallback after sign-in.
  }
  return null;
}

const iconsByLabel = {
  Home,
  "My Sessions": CalendarDays,
  Analytics: BarChart3,
  "Explore Mentors": Compass,
  Profile: UserRound,
  Support: CircleHelp,
};

const navigation = MENTEE_NAV_ITEMS.map((item) => ({
  ...item,
  icon: iconsByLabel[item.label] || Home,
}));

export default function MenteeSidebarShell({ children }) {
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
      rememberBookingPath(pathname);
      router.replace("/auth?mode=login");
      return;
    }

    if (user.role !== "MENTEE") {
      const targetPath =
        user.role === "MENTOR"
          ? "/mentor/dashboard"
          : isStaff(user.role)
            ? staffHome(user.role)
            : "/auth?mode=login";
      router.replace(targetPath);
      return;
    }

    if (pathname === "/mentee" || pathname === "/mentee/dashboard") {
      const bookingPath = takeBookingPath();
      if (bookingPath) router.replace(bookingPath);
    }
  }, [hasCheckedSession, user, router, pathname]);

  const normalizedPath = normalizeMenteePath(pathname);

  if (!user || user.role !== "MENTEE") {
    return null;
  }

  return (
    <div className={`${brand.theme} ${styles.shell}`}>
      <WorkspaceNavigation role="Mentee" items={navigation} activePath={normalizedPath} homeHref="/mentee/dashboard" />

      <main className={styles.content} id="mentee-content">
        {children}
      </main>
    </div>
  );
}
