import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "../../../components/public/Breadcrumbs";
import PublicShell from "../../../components/public/PublicShell";
import { resolveUploadUrl } from "../../../lib/api";
import { getPublicContent } from "../../../lib/publicContent";
import { publicMentor } from "../../../lib/publicMentors";
import { absoluteUrl, JsonLd, mentorProfilePath, pageMetadata, summarize } from "../../../lib/seo";

import { ArrowDown, ArrowRight, Clock, Star } from "lucide-react";
import workspace from "../../../components/shared/Workspace.module.css";
import styles from "../../../components/public/Public.module.css";

export const dynamic = "force-dynamic";

async function getMentor(id) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
  const data = await getPublicContent(`/mentors/search-profiles/${encodeURIComponent(id)}`, true);
  if (!data?.profile) notFound();
  return publicMentor(data.profile);
}

export async function generateMetadata({ params }) {
  const mentor = await getMentor(params.id);
  return pageMetadata({
    path: mentorProfilePath(mentor.id),
    title: `${mentor.name} — MBA Mentor`,
    description: summarize(mentor.bio) || `See ${mentor.name}'s expertise and mentoring sessions on PeerSupport.`,
    image: resolveUploadUrl(mentor.image) || undefined,
    type: "profile",
  });
}

const formatInr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export default async function PublicMentorProfile({ params }) {
  const mentor = await getMentor(params.id);
  const path = mentorProfilePath(mentor.id);
  const photo = resolveUploadUrl(mentor.image);
  const bookingPath = `/mentee/book/${encodeURIComponent(mentor.id)}`;
  const expertise = [...new Set(mentor.expertise || [])];
  const rating = Number(mentor.averageRating);
  const reviewCount = Number(mentor.totalReviews);
  const sessionCount = Number(mentor.totalSessions);
  const breadcrumbs = [
    { label: "Home", path: "/" },
    { label: "Find mentors", path: "/find-mentors" },
    { label: mentor.name, path },
  ];
  return (
    <PublicShell wide>
      <Breadcrumbs items={breadcrumbs} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        url: absoluteUrl(path),
        dateCreated: mentor.createdAt,
        dateModified: mentor.updatedAt,
        mainEntity: {
          "@type": "Person",
          name: mentor.name,
          description: mentor.bio,
          url: absoluteUrl(path),
          ...(photo && { image: photo }),
          ...(expertise.length > 0 && { knowsAbout: expertise }),
        },
      }} />
      <article className={workspace.stack}>
        <header className={`${workspace.panel} ${workspace.panelPadding} ${styles.profileLead}`}>
          <div className={styles.portrait} aria-hidden="true">
            {photo ? <img src={photo} alt="" width={136} height={136} decoding="async" /> : mentor.name?.charAt(0)}
          </div>
          <div className="min-w-0 flex-1 basis-48">
            <p className={`${workspace.muted} mb-1 text-sm font-bold`}>PeerSupport mentor</p>
            <h1 className={workspace.title}>{mentor.name}</h1>
            {mentor.mbaCollege && <p className="mt-2 font-bold">{mentor.mbaCollege}</p>}
            {(reviewCount > 0 && rating > 0 || sessionCount > 0) && (
              <div className={`${workspace.statsLine} mt-3 text-sm ${workspace.muted}`}>
                {reviewCount > 0 && rating > 0 && <span><Star size={15} aria-hidden="true" />
                  {rating.toFixed(1)} / 5 · {reviewCount} {reviewCount === 1 ? "review" : "reviews"}</span>}
                {sessionCount > 0 && <span>{sessionCount} mentoring {sessionCount === 1 ? "session" : "sessions"}</span>}
              </div>
            )}
          </div>
          {mentor.services.length > 0 && (
            <a href="#sessions" className={workspace.primary}>Compare sessions <ArrowDown size={16} aria-hidden="true" /></a>
          )}
        </header>

        <div className={styles.profileContent}>
          <div className={workspace.stack}>
            {mentor.bio && (
              <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
                <h2 className={workspace.sectionTitle}>About {mentor.name.split(" ")[0]}</h2>
                <p className={styles.blockText}>{mentor.bio}</p>
              </section>
            )}
            {expertise.length > 0 && (
              <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
                <h2 className={workspace.sectionTitle}>What you can get help with</h2>
                <ul className={workspace.tags}>
                  {expertise.map((topic) => <li key={topic} className={workspace.tag}>{topic}</li>)}
                </ul>
              </section>
            )}
            {(mentor.mbaCollege || mentor.undergraduateCollege) && (
              <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
                <h2 className={workspace.sectionTitle}>Education</h2>
                <dl className={workspace.valuePairs}>
                  {mentor.mbaCollege && <div><dt>MBA or postgraduate studies</dt>
                    <dd>{mentor.mbaCollege}{mentor.mbaGraduationYear && ` · ${mentor.mbaGraduationYear}`}</dd></div>}
                  {mentor.undergraduateCollege && <div><dt>Undergraduate studies</dt>
                    <dd>{mentor.undergraduateCollege}{mentor.undergraduateGraduationYear && ` · ${mentor.undergraduateGraduationYear}`}</dd></div>}
                </dl>
              </section>
            )}
          </div>

          <section id="sessions" aria-labelledby="sessions-heading"
            className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack} ${styles.publicServices}`}>
            <div>
              <h2 className={workspace.sectionTitle} id="sessions-heading">Sessions and prices</h2>
              {mentor.services.length > 0 && <p className={`mt-1 text-sm ${workspace.muted}`}>Choose a session, then sign in to see available times and book.</p>}
            </div>
            {mentor.services.length ? (
              <ul>
                {mentor.services.map((service) => {
                  const title = service.title || "Mentoring session";
                  return (
                    <li key={service.id}>
                      <h3 className={styles.serviceTitle}>{title}</h3>
                      <p className={styles.serviceMeta}>
                        <strong>{formatInr.format(service.price)}</strong>
                        <span className="inline-flex items-center gap-1"><Clock size={14} aria-hidden="true" /> {service.durationMinutes} min</span>
                      </p>
                      {service.description && <p className={`text-sm ${styles.blockText}`}>{service.description}</p>}
                      <div><Link href={`${bookingPath}?serviceId=${encodeURIComponent(service.id)}`}
                        className={workspace.primary} aria-label={`View times for ${title}`}>
                        View times <ArrowRight size={16} aria-hidden="true" />
                      </Link></div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <>
                <p className={workspace.muted}>This mentor has no bookable sessions listed.</p>
                <div><Link href="/find-mentors" className={workspace.secondary}>Browse other mentors</Link></div>
              </>
            )}
            {mentor.services.length > 0 && (
              <div className="border-t border-[var(--rule)] pt-3 text-sm">
                <Link href="/refund-policy" className="font-bold text-[var(--accent)] underline underline-offset-4">Cancellation and refund policy</Link>
              </div>
            )}
          </section>
        </div>
      </article>
    </PublicShell>
  );
}
