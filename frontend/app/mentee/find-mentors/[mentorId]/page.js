"use client";

import LoadingSkeleton from "../../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft, Star, GraduationCap, Briefcase, BookOpen, Clock, CalendarCheck
} from "lucide-react";
import { publicMentorApi, resolveUploadUrl } from "../../../../lib/api";
import MentorBookingPage from "../../../../components/mentee/v2/MentorBookingPage";

import WorkspacePageHeader from "../../../../components/shared/WorkspacePageHeader";
import styles from "../../../../components/shared/Workspace.module.css";

function parseWorkExp(raw) {
  if (!raw) return null;
  if (typeof raw === "object") {
    if (!raw.hasExperience && !raw.years && !raw.company && !raw.role) return null;
    const yrs = raw.years ? `${raw.years} yrs` : "";
    const comp = raw.company ? ` at ${raw.company}` : "";
    const role = raw.role ? ` as ${raw.role}` : "";
    const text = `${yrs}${comp}${role}`.trim();
    return text || null;
  }
  const parts = String(raw).split("|");
  if (parts.length === 3) {
    const yrs = parts[0]?.trim() ? `${parts[0].trim()} yrs` : "";
    const comp = parts[1]?.trim() ? ` at ${parts[1].trim()}` : "";
    const role = parts[2]?.trim() ? ` as ${parts[2].trim()}` : "";
    const text = `${yrs}${comp}${role}`.trim();
    return text || null;
  }
  const trimmed = String(raw).trim();
  return trimmed === "—" || trimmed === "null" || trimmed === "undefined" || !trimmed ? null : trimmed;
}

function parseCollege(raw) {
  if (!raw) return null;
  const parts = String(raw).split("||");
  if (parts.length === 2) {
    if (!parts[0]?.trim() && !parts[1]?.trim()) return null;
    return parts[1]?.trim() ? `${parts[0].trim()} (${parts[1].trim()})` : parts[0].trim();
  }
  const trimmed = String(raw).trim();
  return trimmed === "—" || trimmed === "null" || trimmed === "undefined" || !trimmed ? null : trimmed;
}

function formatSlotTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

function ReviewCard({ review }) {
  return (
    <div className="border border-[var(--rule)] bg-[var(--surface)] p-3.5 sm:p-4">
      <div className="flex items-start gap-3">
        <div className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 overflow-hidden rounded-full border border-[var(--rule)] bg-[var(--tint)]">
          {review.authorPicture ? (
            <img src={resolveUploadUrl(review.authorPicture)} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs font-black text-[var(--accent)]">
              {review.authorName?.charAt(0) || "?"}
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-bold text-[var(--ink)] truncate">{review.authorName}</h4>
            <span className="text-[10px] sm:text-xs text-[var(--muted)] shrink-0">
              {new Date(review.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-0.5">
            {[...Array(5)].map((_, i) => (
              <Star key={i} className={`h-3 w-3 ${i < review.rating ? "fill-[var(--soft)] text-[#72521f]" : "text-gray-200"}`} />
            ))}
          </div>
          {review.review && <p className="mt-2 text-xs sm:text-sm text-[var(--muted)] leading-relaxed break-words">{review.review}</p>}
        </div>
      </div>
    </div>
  );
}

/* ─── Main Page ────────────────────────────────────────────── */
export default function MentorProfilePage() {
  const params = useParams();
  const [mentor, setMentor] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await publicMentorApi.getMentorProfile(params.mentorId);
        setMentor(res.data);
      } catch {
        toast.error("Could not load mentor profile");
      } finally {
        setLoading(false);
      }
    })();
  }, [params.mentorId]);

  if (loading) return <div className={styles.page}><LoadingSkeleton kind="person" label="Loading mentor profile" /></div>;

  if (!mentor) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Mentor unavailable">
          <Link href="/mentee/find-mentors" className={styles.secondary}>Back to Explore</Link>
        </WorkspacePageHeader>
      </div>
    );
  }

  const college = parseCollege(mentor.pgCollege) || parseCollege(mentor.ugCollege);
  const workExp = parseWorkExp(mentor.workExperience);
  const services = mentor.services || [];
  const reviews = mentor.reviews || [];
  const avgRating = mentor.averageRating || 0;

  const scrollToBook = () => {
    document.getElementById("book-section")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div className={styles.page}>

        {/* ── Back Button ── */}
        <Link
          href="/mentee/find-mentors"
          className="mb-4 sm:mb-6 inline-flex items-center gap-2 border border-[var(--rule)] bg-[var(--surface)] px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold text-[var(--ink)] transition no-underline cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> Back to Explore
        </Link>

        {/* ══════════ HERO CARD ══════════ */}
        <div className="border border-[var(--rule)] bg-[var(--surface)] overflow-hidden">
          {/* Top: Avatar + Info + Book Button */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 p-4 sm:p-6 pb-4">
            <div className="flex flex-wrap items-start gap-3 sm:gap-5 min-w-0 flex-1">
              {/* Avatar */}
              <div className="h-16 w-16 sm:h-24 sm:w-24 shrink-0 overflow-hidden border border-[var(--rule)] bg-[var(--tint)]">
                {mentor.profilePicture ? (
                  <img src={resolveUploadUrl(mentor.profilePicture)} alt={mentor.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl sm:text-3xl font-black text-[var(--accent)]">
                    {mentor.name?.charAt(0)}
                  </div>
                )}
              </div>
              {/* Info */}
              <div className="min-w-0 flex-1">
                <h1 className={styles.title}>{mentor.name}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm text-[var(--muted)]">
                  {college && (
                    <span className="flex items-center gap-1 font-semibold truncate max-w-full">
                      <GraduationCap className="h-4 w-4 text-[var(--accent)] shrink-0" /> <span className="truncate">{college}</span>
                    </span>
                  )}
                  {workExp && (
                    <span className="flex items-center gap-1 font-semibold truncate max-w-full">
                      <Briefcase className="h-4 w-4 text-[var(--muted)] shrink-0" /> <span className="truncate">{workExp}</span>
                    </span>
                  )}
                </div>
                {/* Stats pills */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="flex items-center gap-1 rounded-full border border-[var(--rule)] px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-bold text-[var(--ink)]">
                    <Star className="h-3 w-3 sm:h-3.5 sm:w-3.5 fill-[var(--soft)] text-[#72521f]" />
                    {avgRating > 0 ? avgRating.toFixed(1) : "New"} rating
                  </span>
                  <span className="flex items-center gap-1 rounded-full border border-[var(--rule)] px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-bold text-[var(--ink)]">
                    <BookOpen className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[var(--accent)]" />
                    {mentor.totalSessions} sessions
                  </span>
                </div>
              </div>
            </div>
            {/* Book Session CTA */}
            <button
              onClick={scrollToBook}
              className="w-full sm:w-auto shrink-0 flex items-center justify-center gap-2 rounded-lg bg-[var(--ink)] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-white motion-safe:transition-colors hover:bg-[var(--accent)] cursor-pointer"
            >
              <CalendarCheck className="h-4 w-4" /> Book Session
            </button>
          </div>

          {/* About */}
          {mentor.bio?.trim() && (
            <>
              <div className="mx-4 sm:mx-6 border-t border-[var(--rule)]" />
              <div className="px-4 sm:px-6 py-3.5 sm:py-4">
                <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">About</h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--muted)] break-words whitespace-pre-line max-w-full">
                  {mentor.bio}
                </p>
              </div>
            </>
          )}

          {/* Divider */}
          {mentor.expertiseTags?.length > 0 && <div className="mx-4 sm:mx-6 border-t border-[var(--rule)]" />}

          {/* Areas of Expertise */}
          {mentor.expertiseTags?.length > 0 && (
            <div className="px-4 sm:px-6 py-3.5 sm:py-4">
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Areas of Expertise</h3>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {mentor.expertiseTags.map((tag) => (
                  <span key={tag} className="rounded-lg bg-[var(--ink)] px-2.5 py-1 text-[11px] sm:text-xs font-bold text-white truncate max-w-full">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ══════════ BOTTOM: BOOK + REVIEWS ══════════ */}
        <div id="book-section" className={`${styles.mentorDetailGrid} mt-4`}>
          {/* ── Book a Session ── */}
          <div className="w-full min-w-0">
            <MentorBookingPage mentorProfileId={mentor.id} />
          </div>

          {/* ── Reviews & Ratings ── */}
          <div className="border border-[var(--rule)] bg-[var(--surface)] p-4 sm:p-5 max-h-max min-w-0">
            <h2 className="mb-3 flex items-center gap-2 text-base sm:text-lg font-black text-[var(--ink)]">
              <Star className="h-4 w-4 sm:h-5 sm:w-5 fill-[var(--soft)] text-[#72521f]" /> Reviews & Ratings
            </h2>

            {/* Rating Summary */}
            <div className="mb-4 flex items-center gap-2.5 sm:gap-3">
              <span className="text-2xl sm:text-3xl font-black text-[var(--ink)]">
                {avgRating > 0 ? avgRating.toFixed(1) : "—"}
              </span>
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${i < Math.round(avgRating) ? "fill-[var(--soft)] text-[#72521f]" : "text-gray-200"}`}
                  />
                ))}
              </div>
              <span className="text-xs sm:text-sm text-[var(--muted)]">({reviews.length} reviews)</span>
            </div>

            {/* Review List */}
            {reviews.length === 0 ? (
              <div className="border border-[var(--rule)] bg-[var(--tint)] p-6 text-center">
                <p className="text-xs sm:text-sm text-[var(--muted)]">No reviews yet</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {reviews.map((r) => (
                  <ReviewCard key={r.id} review={r} />
                ))}
              </div>
            )}
          </div>
        </div>

    </div>
  );
}
