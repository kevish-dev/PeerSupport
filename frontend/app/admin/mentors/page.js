"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { adminApi, resolveUploadUrl } from "../../../lib/api";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import MentorVerificationCall from "../../../components/admin/MentorVerificationCall";
import { ProjectReveal } from "../../../components/admin/devclub/project-reveal";
import { SearchInput } from "../../../components/admin/devclub/search-input";

const muted = "text-zinc-500 dark:text-zinc-400";
const bodyText = "whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300";
const detailDividers = "divide-y divide-zinc-200/70 dark:divide-zinc-800";
const button = "inline-flex min-h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800";
const statuses = {
  PENDING: ["Pending", "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300"],
  APPROVED: ["Approved", "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"],
  REJECTED: ["Rejected", "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300"],
  SUSPENDED: ["Suspended", "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"],
};
const filters = [["", "All"], ...Object.entries(statuses).map(([key, [label]]) => [key, label])];
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const onboardingQuestions = [
  ["q1", "Describe your institute’s selection process (WAT, GD, PI, etc.)"],
  ["q2", "How did the interview pattern compare for freshers and candidates with work experience?"],
  ["q3", "What sets your B-school apart, and what should aspirants keep in mind?"],
  ["q4", "What were the highlights and challenges of campus life?"],
  ["q5", "What three things can improve a candidate’s interview outcome?"],
];

function statusLabel(value) {
  return value?.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase()) || "—";
}

function Status({ value }) {
  const [label, tone] = statuses[value] ?? [statusLabel(value), "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"];
  return <span className={`inline-flex shrink-0 rounded-md px-2 py-1 text-[11px] font-medium ${tone}`}>{label}</span>;
}

function formatDate(value) {
  return value ? date.format(new Date(value)) : "—";
}

function legacyFields(value, keys) {
  const parts = (value || "").split("|");
  return Object.fromEntries(keys.map((key, index) => [key, parts[index]?.trim() || ""]));
}

function Facts({ fields }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className={`text-xs ${muted}`}>{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailSection({ title, children }) {
  return (
    <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
      <h3 className="text-base font-semibold tracking-tight">{title}</h3>
      {children}
    </section>
  );
}

function DetailGroup({ title, children }) {
  return (
    <div className="space-y-2.5 py-3.5 first:pt-0 last:pb-0">
      <h4 className="text-sm font-semibold">{title}</h4>
      {children}
    </div>
  );
}

function BackgroundFacts({ fields }) {
  const provided = fields.filter(([, value]) => value != null && value !== "");
  return provided.length ? <Facts fields={provided} /> : <p className={`text-sm ${muted}`}>No details provided.</p>;
}

function ExternalProfileLink({ href, children }) {
  if (!href) return "—";
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-indigo-700 hover:underline dark:text-indigo-300">
      {children} <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}

function MentorDetails({ profile, onChanged }) {
  const [details, setDetails] = useState(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);
  const [note, setNote] = useState(profile.adminReviewNotes ?? "");
  const [action, setAction] = useState("");
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const { id } = profile;

  useEffect(() => {
    const controller = new AbortController();
    adminApi.getMentorDetail(id, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) { setDetails(data); setError(""); }
    }).catch((err) => {
      if (controller.signal.aborted) return;
      if (err.status === 404) onChanged();
      else setError(err.message || "Could not load the full mentor record.");
    });
    return () => controller.abort();
  }, [id, request, onChanged]);

  async function changeStatus(next) {
    if (action) return;
    const reviewNotes = note.trim();
    if (next === "REJECTED" && !reviewNotes) return;
    setAction(next);
    try {
      if (next === "SUSPENDED") await adminApi.suspendMentor(id);
      else if (approvalStatus === "SUSPENDED") await adminApi.unsuspendMentor(id);
      else await adminApi.updateApproval(id, {
        approvalStatus: next, adminReviewNotes: reviewNotes, expectedApprovalStatus: "PENDING",
      });
      setDetails((current) => ({
        ...current,
        approvalStatus: next,
        ...(approvalStatus === "PENDING" && { adminReviewNotes: reviewNotes, reviewedAt: new Date().toISOString() }),
      }));
      toast.success(`Mentor ${next.toLowerCase()}`);
      setRequest((current) => current + 1);
      onChanged();
    } catch (err) {
      toast.error(err.message || "Could not update the mentor.");
      if (err.status === 404) onChanged();
      if (err.status === 409) {
        setRequest((current) => current + 1);
        onChanged();
      }
    } finally {
      setAction("");
    }
  }

  const mentor = { ...profile, ...details };
  const approvalStatus = mentor.approvalStatus;
  const responses = onboardingQuestions.map(([key, question]) => {
    const answer = mentor.mentoringQA?.[key];
    return { key, question, answer: typeof answer === "string" ? answer.trim() : "" };
  });
  const hasAnswers = responses.some(({ answer }) => answer);
  const mba = mentor.education?.mba ?? legacyFields(mentor.pgCollegeProfile ?? mentor.pgProfile, ["college", "specialization", "graduationYear"]);
  const undergraduate = mentor.education?.undergraduate ?? legacyFields(mentor.ugCollegeProfile, ["college", "degree", "specialization", "graduationYear"]);
  const work = mentor.professionalExperience ?? legacyFields(mentor.workExperience, ["years", "company", "role"]);
  const workDuration = work.years != null && work.years !== ""
    ? `${work.years} ${Number(work.years) === 1 ? "year" : "years"}`
    : undefined;
  const wallet = details?.wallet;
  const balance = (minor, legacy) => currency.format(minor == null ? legacy : minor / 100);
  const deactivated = mentor.user?.isActive === false || profile.isActive === false;
  const reviewActions = deactivated ? []
    : approvalStatus === "PENDING" ? [["APPROVED", "Approve"], ["REJECTED", "Reject"]]
    : approvalStatus === "APPROVED" ? [["SUSPENDED", "Suspend"]]
    : approvalStatus === "SUSPENDED" ? [["APPROVED", "Unsuspend"]] : [];

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
          <p>{error}</p>
          <button type="button" onClick={() => setRequest((current) => current + 1)} className={button}>Retry</button>
        </div>
      )}
      {!details && !error && <LoadingSkeleton kind="details" label="Loading full record" />}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold tracking-tight">Application overview</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Status value={approvalStatus} />
            {deactivated ? <span className={`text-xs ${muted}`}>Account deactivated</span> : null}
          </div>
        </div>
        <Facts fields={[
          ["Joined", formatDate(mentor.createdAt)],
          ["Application submitted", formatDate(mentor.onboardingSubmittedAt)],
          ["Last reviewed", formatDate(mentor.reviewedAt)],
          ["Phone", mentor.contactNumber ? `+91 ${mentor.contactNumber}` : "—"],
          ["LinkedIn", <ExternalProfileLink href={mentor.linkedInUrl ? (mentor.linkedInUrl.startsWith("https://") || mentor.linkedInUrl.startsWith("http://") ? mentor.linkedInUrl : `https://${mentor.linkedInUrl}`) : null}>View LinkedIn</ExternalProfileLink>],
          ["Verification document", <ExternalProfileLink href={resolveUploadUrl(mentor.collegeDocumentUrl)}>View document</ExternalProfileLink>],
        ]} />
      </section>

      {(reviewActions.length > 0 || mentor.adminReviewNotes) && (
        <DetailSection title="Review and actions">
          {approvalStatus === "PENDING" && (
            <>
              <SearchInput as="textarea" label="Review notes" placeholder="Write a note to the mentor" rows={2} value={note} onChange={setNote} maxLength={2000} disabled={Boolean(action) || Boolean(maintenance)} />
              <p className={`text-xs ${muted}`}>A reason is required to reject. An approval note is optional. The mentor receives your note by email.</p>
            </>
          )}
          {approvalStatus !== "PENDING" && mentor.adminReviewNotes && (
            <div className="space-y-1">
              <h4 className="text-sm font-semibold">{approvalStatus === "REJECTED" ? "Rejection reason" : "Review note"}</h4>
              <p className={bodyText}>{mentor.adminReviewNotes}</p>
            </div>
          )}
          {reviewActions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {reviewActions.map(([next, label]) => (
                <button
                  key={next}
                  type="button"
                  disabled={Boolean(action) || Boolean(maintenance) || !details || Boolean(error) || (next === "REJECTED" && !note.trim())}
                  onClick={() => changeStatus(next)}
                  className={button}
                >
                  {action === next ? "Saving…" : label}
                </button>
              ))}
            </div>
          )}
        </DetailSection>
      )}

      <DetailSection title="Education and work">
        <div className={detailDividers}>
          <DetailGroup title="Postgraduate / MBA">
            <BackgroundFacts fields={[
              ["Institution", mba.college],
              ["Specialization", mba.specialization],
              ["Graduation year", mba.graduationYear],
            ]} />
          </DetailGroup>
          <DetailGroup title="Undergraduate">
            <BackgroundFacts fields={[
              ["Institution", undergraduate.college],
              ["Degree", undergraduate.degree],
              ["Specialization", undergraduate.specialization],
              ["Graduation year", undergraduate.graduationYear],
            ]} />
          </DetailGroup>
          <DetailGroup title="Work experience">
            {work.hasExperience === false ? (
              <p className={`text-sm ${muted}`}>No prior work experience.</p>
            ) : (
              <BackgroundFacts fields={[
                ["Company", work.company],
                ["Role", work.role],
                ["Duration", workDuration],
              ]} />
            )}
          </DetailGroup>
        </div>
      </DetailSection>

      {(details || mentor.bio || mentor.expertiseTags?.length > 0) && (
        <DetailSection title="Profile">
          <div className={detailDividers}>
            <DetailGroup title="Bio">
              {mentor.bio?.trim()
                ? <p className={bodyText}>{mentor.bio}</p>
                : <p className={`text-sm ${muted}`}>No bio provided.</p>}
            </DetailGroup>
            <DetailGroup title="Areas of expertise">
              {mentor.expertiseTags?.length > 0 ? (
                <ul aria-label="Areas of expertise" className="flex flex-wrap gap-2">
                  {mentor.expertiseTags.map((tag) => (
                    <li key={tag} className="max-w-full break-words rounded-md bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">{tag}</li>
                  ))}
                </ul>
              ) : <p className={`text-sm ${muted}`}>No expertise added.</p>}
            </DetailGroup>
          </div>
        </DetailSection>
      )}

      {(details || hasAnswers) && (
        <DetailSection title="Onboarding Q&A">
          {hasAnswers ? (
            <dl className={detailDividers}>
              {responses.map(({ key, question, answer }) => (
                <div key={key} className="space-y-2 py-3.5 first:pt-0 last:pb-0">
                  <dt className="text-sm font-semibold">{question}</dt>
                  <dd className={answer ? bodyText : `text-sm ${muted}`}>{answer || "No answer provided."}</dd>
                </div>
              ))}
            </dl>
          ) : <p className={`text-sm ${muted}`}>No onboarding answers on file.</p>}
        </DetailSection>
      )}

      {!deactivated && (
        <section className="border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <MentorVerificationCall mentorProfileId={id} />
        </section>
      )}

      <DetailSection title="Mentoring activity">
        <Facts fields={[
          ["Sessions", details?.stats?.totalBookings ?? profile.totalSessions],
          ["Completed sessions", details?.stats?.completedBookings],
          ["Cancellations", details?.cancellationStat?.cancellationCount ?? profile.cancellations],
          ["Rating", profile.totalReviews ? `${mentor.averageRating?.toFixed(1)} (${profile.totalReviews} reviews)` : "—"],
          ["Services", details?.mentorServices?.length ?? profile.totalServices],
        ]} />
      </DetailSection>

      {wallet && (
        <DetailSection title="Wallet">
          <Facts fields={[
            ["Available", balance(wallet.availableMinor, wallet.availableBalance)],
            ["Pending", balance(wallet.pendingMinor, wallet.pendingBalance)],
            ["Withdrawn", balance(wallet.paidMinor, wallet.withdrawnBalance)],
          ]} />
        </DetailSection>
      )}

      {details?.mentorServices?.length > 0 && (
        <DetailSection title="Services">
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {details.mentorServices.map((service) => (
              <li key={service.id} className="flex flex-wrap justify-between gap-1 py-2 text-xs">
                <span className="font-medium">{service.title || "Mentoring session"}</span>
                <span className={muted}>{service.durationMinutes} min · {currency.format(service.price)} · {service.isActive ? "Active" : "Inactive"}</span>
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      {details?.payouts?.length > 0 && (
        <DetailSection title="Recent payouts">
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {details.payouts.map((payout) => (
              <li key={payout.id} className="flex flex-wrap justify-between gap-1 py-2 text-xs">
                <span className="font-medium">{currency.format(payout.netAmount)} · {statusLabel(payout.status)}</span>
                <span className={muted}>{formatDate(payout.requestedAt)}</span>
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      {details?.reviews?.length > 0 && (
        <DetailSection title="Recent reviews">
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {details.reviews.map((review) => (
              <li key={review.id} className="space-y-1 py-2 text-xs">
                <p className="font-medium">{review.author?.name || "Mentee"} · {review.rating}/5 · {formatDate(review.createdAt)}</p>
                {review.review && <p className={`whitespace-pre-wrap break-words ${muted}`}>{review.review}</p>}
              </li>
            ))}
          </ul>
        </DetailSection>
      )}
    </div>
  );
}

export default function AdminMentorsPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({ search: "", status: "", page: 1 });
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  function applySearch(value) {
    const next = value.trim();
    setQuery((current) => current.search === next ? current : { ...current, search: next, page: 1 });
  }

  useEffect(() => {
    const timer = setTimeout(() => applySearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    adminApi.listMentors({
      search: query.search, approvalStatus: query.status, page: query.page, signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (query.page > Math.max(1, data.pagination.totalPages)) {
        setQuery((current) => ({ ...current, page: Math.max(1, data.pagination.totalPages) }));
        return;
      }
      setResult({ query, revision, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ query, revision, error: error.message || "Could not load mentors." });
    });
    return () => controller.abort();
  }, [query, revision]);

  const loading = result?.query !== query || result.revision !== revision;
  const activeResult = result?.query === query ? result : null;
  const pagination = activeResult?.data?.pagination;
  const items = (activeResult?.data?.mentors ?? []).map((profile) => ({
    id: profile.id,
    title: profile.name,
    subtitle: profile.email || (profile.username ? `@${profile.username}` : ""),
    image: resolveUploadUrl(profile.profilePicture),
    status: <Status value={profile.approvalStatus} />,
    profile,
  }));

  const reload = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);

  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  return (
    <div className="mx-auto max-w-6xl space-y-4 pt-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Mentors</h1>
          {pagination && <p className={`mt-1 text-sm ${muted}`}>{pagination.total} {pagination.total === 1 ? "mentor" : "mentors"}</p>}
        </div>
        <SearchInput
          label="Search mentors"
          placeholder="Search name, email or username"
          value={search}
          onChange={setSearch}
          onSubmit={applySearch}
          onClear={() => { setSearch(""); applySearch(""); }}
          clearLabel="Clear mentor search"
          busy={loading && Boolean(query.search)}
          className="sm:w-80"
        />
      </header>

      <div role="group" aria-label="Mentor approval status" className="flex flex-wrap gap-1.5">
        {filters.map(([status, label]) => (
          <button
            key={status}
            type="button"
            aria-pressed={query.status === status}
            onClick={() => setQuery((current) => current.status === status ? current : { ...current, status, page: 1 })}
            className={`${button} ${query.status === status ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-white" : muted}`}
          >
            {label}
          </button>
        ))}
      </div>

      <section aria-label="Mentor results" aria-busy={loading}>
        {loading && !pagination && <LoadingSkeleton kind="table" label="Loading mentors" />}
        {!loading && activeResult?.error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p>{activeResult.error}</p>
            <button type="button" onClick={reload} className={button}>Retry</button>
          </div>
        )}
        {!loading && pagination && items.length === 0 && (
          <p className={`rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm dark:border-zinc-800 dark:bg-zinc-900 ${muted}`}>No mentors match these filters.</p>
        )}
        {pagination && (
          <ProjectReveal items={items} renderDetails={({ profile }) => <MentorDetails key={profile.id} profile={profile} onChanged={reload} />} />
        )}
      </section>

      {pagination?.totalPages > 1 && (
        <nav aria-label="Mentor pages" className="flex items-center justify-between gap-3">
          <button type="button" disabled={loading || query.page <= 1} onClick={() => setQuery((current) => ({ ...current, page: current.page - 1 }))} className={button}>Previous</button>
          <span className={`text-xs tabular-nums ${muted}`}>Page {query.page} of {pagination.totalPages}</span>
          <button type="button" disabled={loading || query.page >= pagination.totalPages} onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))} className={button}>Next</button>
        </nav>
      )}
    </div>
  );
}
