"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, UserRound } from "lucide-react";
import { publicMenteeApi, resolveUploadUrl } from "../../../lib/api";
import { WorkHistoryList } from "../../../components/mentee/MenteeWorkHistory";
import brand from "../../landingTheme.module.css";
import workspace from "../../../components/shared/Workspace.module.css";
import styles from "../../../components/public/Public.module.css";

function qualifications(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
}

function linkedinLink(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && (url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com"))) return url.href;
  } catch {}
  return null;
}

function ProfileSection({ title, children }) {
  return (
    <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
      <h2 className={workspace.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

export default function MenteeProfilePage({ params }) {
  const id = params.id;
  const [request, setRequest] = useState(null);

  useEffect(() => {
    let active = true;
    publicMenteeApi.getMenteeProfile(id).then((result) => {
      if (active) setRequest({ id, data: result.data?.mentee });
    }).catch((error) => {
      if (active) setRequest({ id, status: error.status });
    });
    return () => { active = false; };
  }, [id]);

  const loading = request?.id !== id;
  const mentee = loading ? null : request?.data;
  const profile = mentee?.profile;
  const education = qualifications(profile?.education).filter(Boolean);
  const workHistory = profile?.professionalExperience ?? [];
  const hasWorkExperience = workHistory.length > 0 || Boolean(profile?.workExperience);
  const tags = Array.isArray(profile?.skillsets) ? [...new Set(profile.skillsets.filter(Boolean))] : [];
  const linkedin = linkedinLink(profile?.linkedInUrl);
  const name = mentee?.name || "Mentee";

  return (
    <div className={`${brand.theme} ${workspace.palette} ${styles.shell}`}>
      <main className={`${workspace.page} ${styles.narrow} ${workspace.stack}`}>
        {loading ? <LoadingSkeleton kind="person" label="Loading mentee profile" /> : !profile ? (
          <div className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
            <h1 className={workspace.title}>Mentee profile unavailable</h1>
            {request?.status === 401 ? (
              <>
                <p>Sign in with an account that has access to this profile.</p>
                <div><Link className={workspace.primary} href="/auth?mode=login">Sign in</Link></div>
              </>
            ) : (
              <p>{request?.status === 403 ? "Your account does not have access to this mentee’s profile." : "We couldn’t load this profile."}</p>
            )}
          </div>
        ) : (
          <>
            <header className={`${workspace.panel} ${workspace.panelPadding} ${styles.profileLead}`}>
              <div className={styles.portrait} aria-hidden="true">
                {mentee.profilePicture ? <img src={resolveUploadUrl(mentee.profilePicture)} alt="" referrerPolicy="no-referrer" /> : <UserRound size={38} />}
              </div>
              <div className="min-w-0">
                <h1 className={workspace.title}>{name}</h1>
                <p className={`mt-1 ${workspace.muted}`}>PeerSupport mentee</p>
              </div>
            </header>
            {profile.expectations && (
              <ProfileSection title="Mentoring goals"><p className={styles.blockText}>{profile.expectations}</p></ProfileSection>
            )}
            {education.length > 0 && (
              <ProfileSection title="Education">
                <ol className={styles.profileList}>
                  {education.map((item, index) => {
                    const years = [item.fromYear, item.toYear].filter(Boolean).join("–") || item.year;
                    return (
                      <li key={index}>
                        <h3 className={styles.serviceTitle}>{item.institutionName || item.institution || "Education"}</h3>
                        <p className={workspace.muted}>{[item.type || item.degree, years].filter(Boolean).join(" · ")}</p>
                        {item.score != null && item.score !== "" && <p className="mt-1 text-sm">Score {item.score}</p>}
                      </li>
                    );
                  })}
                </ol>
              </ProfileSection>
            )}
            {(hasWorkExperience || profile.certifications) && (
              <ProfileSection title="Professional background">
                {hasWorkExperience && <div className={workspace.stack}>
                  <h3 className={styles.serviceTitle}>Work experience</h3>
                  {workHistory.length > 0 && <WorkHistoryList entries={workHistory} />}
                  {profile.workExperience && <p className={styles.blockText}>{profile.workExperience}</p>}
                </div>}
                {profile.certifications && <div><h3 className={styles.serviceTitle}>Certifications</h3>
                  <p className={styles.blockText}>{profile.certifications}</p></div>}
              </ProfileSection>
            )}
            {tags.length > 0 && <ProfileSection title="Skills">
              <ul className={workspace.tags}>{tags.map((tag) => <li key={tag} className={workspace.tag}>{tag}</li>)}</ul>
            </ProfileSection>}
            {linkedin && <ProfileSection title="Professional link">
              <div><a href={linkedin} target="_blank" rel="noopener noreferrer" className={workspace.secondary}>
                View LinkedIn profile <ArrowUpRight size={16} aria-hidden="true" />
              </a></div>
            </ProfileSection>}
            {!profile.expectations && !education.length && !hasWorkExperience && !profile.certifications && !tags.length && !linkedin && (
              <p className={workspace.muted}>This mentee hasn’t added any profile details yet.</p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
