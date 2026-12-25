"use client";

import { usePathname } from "next/navigation";
import LoadingSkeleton from "./LoadingSkeleton";
import styles from "./LoadingSkeleton.module.css";

const workspaceLayouts = {
  dashboard: "dashboard", analytics: "analytics", sessions: "sessions", bookings: "bookings",
  profile: "profile", "work-experience": "form", availability: "offerings", mentees: "support",
  payments: "finance", wallet: "finance", support: "support", book: "booking",
};

function routeKind(group, page, detail, action) {
  if (group === "admin") {
    if (!page || page === "dashboard") return "analytics";
    if (page === "settings") return "form";
    if (page === "reviews") return "reviews";
    if (page === "payments" || page === "payouts") return "finance";
    return page === "content" || page === "support" ? "rows" : "table";
  }
  if (group === "mentor" || group === "mentee") {
    if (page === "find-mentors") return action === "book" ? "form" : detail ? "person" : "directory";
    if (page === "payments" && detail === "return") return "details";
    if (detail === "availability") return "offerings";
    return workspaceLayouts[page] || "dashboard";
  }
  if (!group) return "home";
  if (group === "auth") return page ? "signin" : "auth";
  if (group === "meeting") return "call";
  if (group === "onboarding") return "onboarding";
  if (group === "find-mentors" || group === "explore-mentor") return "directory";
  if (group === "mentors" || group === "mentees") return "person";
  if (group === "faq") return "faq";
  if (group === "notice-board") return "news";
  if (group === "student-stories") return "reviews";
  if (group === "resources") {
    if (!page || page === "mba-transition-guide") return "blogs";
    if (["cat-percentile-checker", "cat-study-plan", "gdpi-wat-preparation", "iim-interview-preparation",
      "mba-interview-experiences", "mba-interview-questions", "mba-profile-checklist"].includes(page)) return "reading";
    return "article";
  }
  return "reading";
}

// Nested loading boundaries already have navigation. Session guards do not.
export default function RouteSkeleton({ nested = false }) {
  const path = usePathname() || "/";
  const [group, page, detail, action] = path.split("/").slice(1);
  const kind = routeKind(group, page, detail, action);
  const workspace = group === "mentor" || group === "mentee";
  const heading = !["home", "auth", "onboarding", "blogs", "person", "signin"].includes(kind);
  const narrow = ["reading", "faq", "call", "signin", "news"].includes(kind) || group === "mentees";
  if (kind === "article") return <LoadingSkeleton kind="article" label="Loading blog" />;

  const content = (
    <div className={`${styles.page} ${narrow ? styles.narrow : ""}`}>
      {heading && <LoadingSkeleton className="mb-6" kind="heading" label="Loading page" />}
      {kind === "blogs" && <LoadingSkeleton className="mb-6" kind="slots" count={1} label="Loading blog search" />}
      <LoadingSkeleton kind={kind} count={group === "mentee" ? { dashboard: 3, analytics: 2 }[kind] : undefined} />
    </div>
  );

  if (nested) return content;
  if (workspace) return (
    <div className={styles.frame}>
      <aside className={styles.rail}><LoadingSkeleton kind="faq" count={7} label="Loading navigation" /></aside>
      <LoadingSkeleton kind="nav" className={`${styles.nav} ${styles.mobileNav}`} label="Loading navigation" />
      {content}
    </div>
  );
  return <>
    {group !== "admin" && group !== "meeting" && <LoadingSkeleton kind="nav" className={styles.nav} label="Loading navigation" />}
    {content}
  </>;
}
