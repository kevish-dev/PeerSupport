"use client";

import LoadingSkeleton from "../../components/shared/LoadingSkeleton";
import { useRef, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, CalendarDays, ChevronDown, Clock, Filter, Search, Star, X } from "lucide-react";
import PublicMain from "../../components/public/PublicMain";
import { publicMentorApi, resolveUploadUrl } from "../../lib/api";
import { SPECIALIZATIONS } from "./specializations";
import { mentorProfilePath } from "../../lib/seo";
import brand from "../landingTheme.module.css";
import styles from "./MentorDirectory.module.css";

function formatNextAvailable(dateStr) {
  if (!dateStr) return "Availability TBD";
  const d = new Date(`${dateStr}T00:00:00`);
  return `Next available: ${d.toLocaleDateString("en-IN", { month: "short", day: "numeric" })}`;
}

const COLLEGES = [
  "All Colleges", "IIM Ahmedabad", "IIM Bangalore", "IIM Calcutta",
  "IIM Lucknow", "IIM Kozhikode", "FMS Delhi", "XLRI Jamshedpur",
  "SPJIMR Mumbai", "ISB Hyderabad",
];

const RATING_OPTIONS = [
  { label: "All", value: 0 },
  { label: "4+", value: 4 },
  { label: "4.5+", value: 4.5 },
  { label: "4.8+", value: 4.8 },
];

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
});

function MentorCard({ mentor }) {
  const college = mentor.pgCollege || mentor.ugCollege;
  const tags = (mentor.expertiseTags || []).slice(0, 3);
  const href = mentor.hasSearchProfile ? mentorProfilePath(mentor.id) : `/mentee/find-mentors/${mentor.id}`;

  return (
    <Link href={href} className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.portrait} aria-hidden="true">
          {mentor.profilePicture ? (
            <img src={resolveUploadUrl(mentor.profilePicture)} alt="" loading="lazy" decoding="async" />
          ) : (
            <span>{mentor.name?.charAt(0) || "M"}</span>
          )}
        </div>
        <div className={styles.identity}>
          <h3>{mentor.name}</h3>
          {college && <p>{college}</p>}
        </div>
      </div>

      {mentor.bio && <p className={styles.bio}>{mentor.bio}</p>}
      {tags.length > 0 && (
        <ul className={styles.tags} aria-label="Expertise">
          {tags.map((tag) => <li key={tag}>{tag}</li>)}
        </ul>
      )}

      <div className={styles.cardDetails}>
        <div className={styles.stats}>
          <span>
            <Star size={15} className={styles.star} aria-hidden="true" />
            {mentor.rating > 0 ? <>{Number(mentor.rating).toFixed(1)}<span className="sr-only"> out of 5</span></> : "New"}
          </span>
          <span><BookOpen size={15} aria-hidden="true" /> {mentor.totalSessions ?? 0} sessions</span>
          {mentor.workExperience && <span><Clock size={15} aria-hidden="true" /> {mentor.workExperience}</span>}
        </div>
        <p className={styles.availability}><CalendarDays size={16} aria-hidden="true" /> {formatNextAvailable(mentor.nextAvailableDate)}</p>
      </div>

      <div className={styles.cardFooter}>
        {mentor.startingPrice != null && <span>From <strong>{currency.format(mentor.startingPrice)}</strong></span>}
        <span className={styles.cardAction}>
          {mentor.hasSearchProfile ? "View profile" : "Book a session"} <ArrowUpRight size={17} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

function DirectorySelect({ label, value, onChange, children, hideLabel = false }) {
  return (
    <label className={styles.selectField}>
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
      <span className={styles.selectControl}>
        <select value={value} onChange={onChange}>{children}</select>
        <ChevronDown size={16} aria-hidden="true" />
      </span>
    </label>
  );
}

export default function MentorDirectory({ initialResults, initialSearch, initialSpecialization }) {
  const [mentors, setMentors] = useState(initialResults?.mentors || []);
  const [total, setTotal] = useState(initialResults?.total || 0);
  const [isLoading, setIsLoading] = useState(!initialResults);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const [search, setSearch] = useState(initialSearch);
  const [college, setCollege] = useState("All Colleges");
  const [specialization, setSpecialization] = useState(initialSpecialization);
  const [maxPrice, setMaxPrice] = useState(3000);
  const [minRating, setMinRating] = useState(0);
  const [sort, setSort] = useState("rating");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const fetchMentors = useCallback(async (signal) => {
    try {
      setIsLoading(true);
      setLoadFailed(false);
      const params = {
        search: search.trim() || undefined,
        college: college === "All Colleges" ? undefined : college,
        specialization: specialization === "All Specializations" ? undefined : specialization,
        maxPrice: maxPrice < 3000 ? maxPrice : undefined,
        minRating: minRating > 0 ? minRating : undefined,
        sort,
        limit: 20,
      };
      const res = await publicMentorApi.listMentors(params, { signal });
      if (signal.aborted) return;
      setMentors(res.data?.mentors || []);
      setTotal(res.data?.total || 0);
    } catch {
      if (!signal.aborted) {
        setMentors([]);
        setTotal(0);
        setLoadFailed(true);
      }
    } finally {
      if (!signal.aborted) setIsLoading(false);
    }
  }, [search, college, specialization, maxPrice, minRating, sort]);

  // Load on entry immediately. Only debounce changes to search and price.
  const lastFilters = useRef({ search, maxPrice });
  useEffect(() => {
    const changed = lastFilters.current.search !== search || lastFilters.current.maxPrice !== maxPrice;
    lastFilters.current = { search, maxPrice };
    const isInitialFilter = search === initialSearch && specialization === initialSpecialization &&
      college === "All Colleges" && maxPrice === 3000 && minRating === 0 && sort === "rating";
    if (initialResults && isInitialFilter) {
      setMentors(initialResults.mentors || []);
      setTotal(initialResults.total || 0);
      setIsLoading(false);
      setLoadFailed(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => fetchMentors(controller.signal), changed ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchMentors, initialResults, search, specialization, initialSearch, initialSpecialization, college, maxPrice, minRating, sort, retryCount]);

  const clearFilters = () => {
    setCollege("All Colleges");
    setSpecialization("All Specializations");
    setMaxPrice(3000);
    setMinRating(0);
    setSort("rating");
  };

  const clearSearchAndFilters = () => {
    setSearch("");
    clearFilters();
  };

  return (
    <PublicMain className={`${brand.theme} ${styles.page}`}>
      <section className={styles.hero} aria-labelledby="directory-heading">
        <div className={styles.intro} data-replay-public-copy="">
          <h1 id="directory-heading">Find your MBA mentor</h1>
          <p>Explore one-to-one guidance for CAT preparation, MBA interviews, and choosing a B-school.</p>
        </div>

        <div className={styles.search} role="search" aria-label="Mentor directory" data-replay-private="">
          <label htmlFor="mentor-search">Search mentors</label>
          <div className={styles.searchBox}>
            <Search size={20} aria-hidden="true" />
            <input
              id="mentor-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, college, or expertise"
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </section>

      <div className={styles.directory}>
        <div className={styles.toolbar}>
          <h2>Mentor directory</h2>
          <div className={styles.toolbarControls}>
            <button
              type="button"
              className={styles.filterToggle}
              aria-expanded={filtersOpen}
              aria-controls="mentor-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <Filter size={16} aria-hidden="true" /> Filters
            </button>
            <DirectorySelect label="Sort mentors" value={sort} onChange={(event) => setSort(event.target.value)} hideLabel>
              <option value="rating">Highest rated</option>
              <option value="sessions">Most sessions</option>
            </DirectorySelect>
          </div>
        </div>

        <aside id="mentor-filters" className={styles.filters} data-open={filtersOpen} aria-labelledby="mentor-filters-heading">
          <div className={styles.filterHeading}>
            <h2 id="mentor-filters-heading">Filters</h2>
            <button type="button" onClick={clearFilters} className={styles.clear}>Reset</button>
          </div>

          <DirectorySelect label="B-school" value={college} onChange={(event) => setCollege(event.target.value)}>
            {COLLEGES.map((school) => <option key={school}>{school}</option>)}
          </DirectorySelect>

          <DirectorySelect label="Specialization" value={specialization} onChange={(event) => setSpecialization(event.target.value)}>
            {SPECIALIZATIONS.map((option) => <option key={option}>{option}</option>)}
          </DirectorySelect>

          <div className={styles.priceFilter}>
            <label htmlFor="mentor-max-price">Maximum price per session</label>
            <output htmlFor="mentor-max-price">{maxPrice === 3000 ? "Any price" : currency.format(maxPrice)}</output>
            <input
              id="mentor-max-price"
              type="range"
              min={500}
              max={3000}
              step={100}
              value={maxPrice}
              onChange={(event) => setMaxPrice(Number(event.target.value))}
              aria-valuetext={maxPrice === 3000 ? "Any price" : currency.format(maxPrice)}
            />
          </div>

          <fieldset className={styles.ratingFilter}>
            <legend>Minimum rating</legend>
            <div>
              {RATING_OPTIONS.map(({ label, value }) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={minRating === value}
                  onClick={() => setMinRating(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
        </aside>

        <section className={styles.results} aria-label="Mentor results" aria-busy={isLoading}>
          <p className={styles.resultCount} role="status">
            {isLoading ? null : loadFailed ? "Mentors are temporarily unavailable" : `${total} mentor${total === 1 ? "" : "s"} found`}
          </p>
          {isLoading ? (
            <LoadingSkeleton kind="mentors" gridClass={styles.grid} label="Finding mentors" />
          ) : mentors.length ? (
            <div className={styles.grid} data-motion-grid="">
              {mentors.map((mentor) => <MentorCard key={mentor.id} mentor={mentor} />)}
            </div>
          ) : (
            <div className={styles.empty}>
              <Search size={25} aria-hidden="true" />
              <h3>{loadFailed ? "Couldn’t load mentors" : "No mentors found"}</h3>
              <p>{loadFailed ? "Try loading the directory again." : "Try a different search or reset your filters."}</p>
              <button
                type="button"
                className={styles.primary}
                onClick={loadFailed ? () => setRetryCount((count) => count + 1) : clearSearchAndFilters}
              >
                {loadFailed ? "Try again" : "Clear search and filters"}
              </button>
            </div>
          )}
        </section>
      </div>
    </PublicMain>
  );
}
