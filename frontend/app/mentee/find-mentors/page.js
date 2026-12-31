"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useRef, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Star,
  BookOpen,
  Clock,
  CalendarCheck,
  Filter,
} from "lucide-react";
import { publicMentorApi, resolveUploadUrl } from "../../../lib/api";

import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import WorkspaceDialog from "../../../components/shared/WorkspaceDialog";
import styles from "../../../components/shared/Workspace.module.css";

/* ─── Constants ─────────────────────────────────────────────── */
const SCHOOLS = [
  "",
  "IIM Ahmedabad",
  "IIM Bangalore",
  "IIM Calcutta",
  "IIM Lucknow",
  "IIM Kozhikode",
  "FMS Delhi",
  "XLRI Jamshedpur",
  "SPJIMR Mumbai",
  "ISB Hyderabad",
];

const SPECIALIZATIONS = [
  "",
  "Interview Preparation",
  "Resume Review",
  "Career Guidance",
  "Case Study Practice",
  "GD/WAT Preparation",
  "College Selection",
  "Application Strategy",
  "Mock Interviews",
  "Essay Writing",
  "Networking Tips",
];

const AVAILABILITY_OPTIONS = [
  { label: "Any", value: "" },
  { label: "Available Today", value: "today" },
  { label: "This Week", value: "week" },
  { label: "This Month", value: "month" },
];

const EXPERIENCE_OPTIONS = [
  { label: "Any", value: "" },
  { label: "1-3 years", value: "1-3" },
  { label: "3-5 years", value: "3-5" },
  { label: "5-8 years", value: "5-8" },
  { label: "8+ years", value: "8+" },
];

const RATING_OPTIONS = [
  { label: "All", value: 0 },
  { label: "4+", value: 4 },
  { label: "4.5+", value: 4.5 },
  { label: "5", value: 5 },
];

const SORT_OPTIONS = [
  { label: "Highest Rated", value: "rating" },
  { label: "Most Sessions", value: "sessions" },
  { label: "Price: Low to High", value: "price_asc" },
];

/* ─── Helpers ─────────────────────────────────────────────── */
function formatNextAvailable(dateStr) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  const now = new Date();
  const diffMs = d - now;
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return "Next available Today";
  if (diffDays === 1) return "Next available Tomorrow";
  if (diffDays <= 7)
    return `Next available ${diffDays} days`;
  return `Next available ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
}

/* ─── SelectField ───────────────────────────────────────────── */
function SelectField({ label, value, onChange, options, placeholder }) {
  return (
    <Field label={label} as="select" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder || "Select…"}</option>
      {options.map((option) => typeof option === "string" ? (
        <option key={option}>{option}</option>
      ) : <option key={option.value} value={option.value}>{option.label}</option>)}
    </Field>
  );
}

/* ─── MentorCard ───────────────────────────────────────────── */
function MentorCard({ mentor }) {
  const college = mentor.pgCollege || mentor.ugCollege || "B-School";
  const price = mentor.startingPrice;
  const tags = (mentor.expertiseTags || []).slice(0, 3);
  const nextDayLabel = formatNextAvailable(mentor.nextAvailableDate);
  const reviewCount = mentor.totalReviews || 0;

  return (
    <Link
      href={`/mentee/find-mentors/${mentor.id}`}
      className="group block h-full min-w-0 no-underline"
    >
      <div className={`${styles.panel} flex h-full flex-col overflow-hidden motion-safe:transition-colors group-hover:border-[var(--accent)]`}>
        {/* ── Header Row ── */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 p-3.5 sm:p-5 pb-2.5 sm:pb-3 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            {/* Avatar */}
            <div className="h-11 w-11 sm:h-12 sm:w-12 shrink-0 overflow-hidden rounded-full border border-[var(--rule)] bg-[var(--tint)]">
              {mentor.profilePicture ? (
                <img
                  src={resolveUploadUrl(mentor.profilePicture)}
                  alt={mentor.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-base sm:text-lg font-black text-[var(--accent)]">
                  {mentor.name?.charAt(0) || "M"}
                </div>
              )}
            </div>
            {/* Info */}
            <div className="min-w-0 flex-1">
              <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink)] leading-tight truncate">
                {mentor.name}
              </h3>
              <div className="mt-0.5 flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 fill-[var(--soft)] text-[#72521f] shrink-0" />
                <span className="text-xs font-bold text-[var(--ink)]">
                  {mentor.rating > 0 ? mentor.rating.toFixed(1) : "New"}
                </span>
                <span className="text-[11px] text-[var(--muted)] truncate">
                  ({reviewCount} reviews)
                </span>
              </div>
              <p className="mt-0.5 text-xs font-medium text-[var(--muted)] truncate">
                {college}
              </p>
            </div>
          </div>
          {/* Price */}
          {price !== null && price !== undefined && (
            <div className="text-right shrink-0">
              <p className="text-base sm:text-xl font-extrabold text-[var(--accent)]">
                ₹{Number(price).toLocaleString("en-IN")}
              </p>
              <p className="text-[10px] font-semibold text-[var(--muted)] -mt-0.5">
                per session
              </p>
            </div>
          )}
        </div>

        {/* ── Bio ── */}
        {mentor.bio && (
          <p className="px-3.5 sm:px-5 mt-2 text-xs text-[var(--muted)] line-clamp-2 break-words overflow-hidden leading-relaxed">
            {mentor.bio}
          </p>
        )}

        {/* ── Tags ── */}
        <div className="flex flex-wrap gap-1.5 px-3.5 sm:px-5 mt-2">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg border border-[var(--rule)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted)] truncate max-w-full"
            >
              {tag}
            </span>
          ))}
        </div>

        {/* ── Stats Row ── */}
        <div className="mt-2.5 sm:mt-3 flex flex-wrap items-center gap-3 sm:gap-4 px-3.5 sm:px-5 text-[11px] sm:text-xs font-semibold text-[var(--muted)]">
          <div className="flex items-center gap-1">
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span>{mentor.totalSessions} sessions</span>
          </div>
          {mentor.workExperience && (
            <div className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{mentor.workExperience}</span>
            </div>
          )}
        </div>

        {/* ── Next Available ── */}
        {nextDayLabel && (
          <p className="mt-2 px-3.5 sm:px-5 text-[11px] sm:text-xs font-medium text-[var(--muted)] italic truncate">
            {nextDayLabel}
          </p>
        )}

        {/* ── CTA ── */}
        <div className="mt-auto px-3.5 pb-3.5 pt-3 sm:px-5 sm:pb-5">
          <div className="flex w-full items-center justify-center gap-2 bg-[var(--ink)] group-hover:bg-[var(--accent)] py-2.5 sm:py-3 text-xs sm:text-sm font-extrabold text-white motion-safe:transition-colors ">
            <CalendarCheck className="h-4 w-4" />
            Book Session
          </div>
        </div>
      </div>
    </Link>
  );
}

/* ─── Main Page ───────────────────────────────────────────── */
export default function ExploreMentorsPage() {
  const [mentors, setMentors] = useState([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [search, setSearch] = useState("");
  const [school, setSchool] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [maxPrice, setMaxPrice] = useState(5000);
  const [minRating, setMinRating] = useState(0);
  const [availability, setAvailability] = useState("");
  const [experience, setExperience] = useState("");
  const [sort, setSort] = useState("rating");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const fetchMentors = useCallback(async (signal) => {
    try {
      setIsLoading(true);
      const params = {
        search: search.trim() || undefined,
        college: school || undefined,
        specialization: specialization || undefined,
        maxPrice: maxPrice < 5000 ? maxPrice : undefined,
        minRating: minRating > 0 ? minRating : undefined,
        availability: availability || undefined,
        experience: experience || undefined,
        sort,
        limit: 20,
      };
      const res = await publicMentorApi.listMentors(params, { signal });
      if (signal?.aborted) return;
      setMentors(res.data?.mentors || []);
      setTotal(res.data?.total || 0);
      setLoadError(false);
    } catch {
      if (!signal?.aborted) setLoadError(true);
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, [search, school, specialization, maxPrice, minRating, availability, experience, sort]);

  // Load on entry immediately. Only debounce changes to search and price.
  const lastFilters = useRef({ search, maxPrice });
  useEffect(() => {
    const changed = lastFilters.current.search !== search || lastFilters.current.maxPrice !== maxPrice;
    lastFilters.current = { search, maxPrice };
    const controller = new AbortController();
    const timer = setTimeout(() => void fetchMentors(controller.signal), changed ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchMentors, search, maxPrice]);

  const clearAllFilters = () => {
    setSchool("");
    setSpecialization("");
    setMaxPrice(5000);
    setMinRating(0);
    setAvailability("");
    setExperience("");
    setSearch("");
  };

  const filterSidebarContent = (
    <div className={`${styles.panelPadding} ${styles.stack}`}>
      {/* Filters */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[var(--ink)]" />
          <h2 className={styles.sectionTitle}>Filters</h2>
        </div>
        <button
          onClick={clearAllFilters}
          className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
        >
          Clear
        </button>
      </div>

      {/* School */}
      <SelectField
        label="School"
        value={school}
        onChange={setSchool}
        options={SCHOOLS.filter(Boolean)}
        placeholder="All Schools"
      />

      {/* Specialization */}
      <SelectField
        label="Specialization"
        value={specialization}
        onChange={setSpecialization}
        options={SPECIALIZATIONS.filter(Boolean)}
        placeholder="All Specializations"
      />

      {/* Price Range */}
      <div className="mb-5">
        <label className="mb-2 block text-sm font-bold text-[var(--ink)]">
          Maximum Price (₹/session)
        </label>
        <input
          type="range"
          aria-label="Maximum price per session in rupees"
          min={500}
          max={5000}
          step={100}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-[var(--accent)] h-1.5 rounded-full cursor-pointer"
        />
        <div className="mt-1.5 flex justify-between text-xs sm:text-sm font-bold">
          <span className="text-[var(--muted)]">₹500</span>
          <span className="text-[var(--accent)]">
            {maxPrice >= 5000 ? "₹5,000+" : `₹${maxPrice.toLocaleString("en-IN")}`}
          </span>
        </div>
      </div>

      {/* Minimum Rating */}
      <div className="mb-5">
        <label className="mb-2 block text-sm font-bold text-[var(--ink)]">
          Minimum Rating
        </label>
        <div className="flex gap-1.5 flex-wrap">
          {RATING_OPTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={minRating === r.value}
              onClick={() => setMinRating(r.value)}
              className={`border px-3 py-1 text-xs font-bold motion-safe:transition-colors cursor-pointer ${
                minRating === r.value
                  ? "border-[var(--plum)] bg-[var(--plum)] text-white"
                  : "border-[var(--rule)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Availability */}
      <SelectField
        label="Availability"
        value={availability}
        onChange={setAvailability}
        options={AVAILABILITY_OPTIONS.filter((o) => o.value)}
        placeholder="Any"
      />

      {/* Experience Level */}
      <SelectField
        label="Experience Level"
        value={experience}
        onChange={setExperience}
        options={EXPERIENCE_OPTIONS.filter((o) => o.value)}
        placeholder="Any"
      />
    </div>
  );

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Explore Mentors" description="Find mentors by business school, expertise, and availability." />
      <div className={styles.directoryLayout}>
        <aside className={`${styles.panel} ${styles.directoryFilters}`} aria-label="Mentor filters">
          {filterSidebarContent}
        </aside>

        <div className={`${styles.directoryResults} ${styles.stack}`}>
          <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
            <Field label="Search mentors" type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, school, or expertise" />
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className={styles.actions}>
                <p className="self-center text-sm font-bold" role="status">
                  {isLoading ? null : loadError ? "Mentors unavailable" : `${total} ${total === 1 ? "mentor" : "mentors"} found`}
                </p>
                <button type="button" className={`${styles.secondary} ${styles.filterTrigger}`} onClick={() => setFiltersOpen(true)}>
                  <Filter size={16} aria-hidden="true" /> Filters
                </button>
              </div>
              <Field label="Sort by" as="select" value={sort} onChange={(event) => setSort(event.target.value)}>
                {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Field>
            </div>
          </div>
          {isLoading ? <LoadingSkeleton kind="mentors" gridClass={styles.directoryCards} label="Finding mentors" /> : loadError ? (
            <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
              <p role="alert">We couldn’t load mentors.</p>
              <div><button type="button" className={styles.secondary} onClick={() => void fetchMentors()}>Try again</button></div>
            </div>
          ) : mentors.length ? (
            <div className={styles.directoryCards}>
              {mentors.map((mentor) => <MentorCard key={mentor.id} mentor={mentor} />)}
            </div>
          ) : (
            <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
              <h2 className={styles.sectionTitle}>No mentors found</h2>
              <p className={styles.muted}>Try adjusting your filters or search terms.</p>
              <div><button type="button" className={styles.secondary} onClick={clearAllFilters}>Clear all filters</button></div>
            </div>
          )}
        </div>
      </div>
      {filtersOpen && <WorkspaceDialog title="Filter mentors" onClose={() => setFiltersOpen(false)}>
        <div className="min-h-0 overflow-y-auto">{filterSidebarContent}</div>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.primary} onClick={() => setFiltersOpen(false)}>Show results</button>
        </div>
      </WorkspaceDialog>}
    </div>
  );
}
