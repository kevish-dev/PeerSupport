import Link from "next/link";
import Breadcrumbs from "./Breadcrumbs";
import PublicShell from "./PublicShell";
import { readPublicIndex } from "../../lib/publicContent";
import { absoluteUrl, JsonLd, mentorProfilePath, ORGANIZATION_ID } from "../../lib/seo";

import workspace from "../shared/Workspace.module.css";
import styles from "./Public.module.css";

const formatInr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export default async function ServiceOverview({ path, title, description, topic, sections, questions, related }) {
  const data = await readPublicIndex(`/mentors/search-profiles/offers/${topic}`, true);
  const offers = data?.offers || [];
  const directory = topic === "interviews" ? "/find-mentors?specialization=Mock+Interviews" : "/find-mentors";

  return (
    <PublicShell title={title} description={description}>
      <Breadcrumbs items={[{ label: "Home", path: "/" }, { label: title, path }]} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "Service",
        name: title,
        description,
        url: absoluteUrl(path),
        areaServed: { "@type": "Country", name: "India" },
        brand: { "@type": "Organization", "@id": ORGANIZATION_ID, name: "PeerSupport" },
        ...(offers.length > 0 && { offers: offers.map((offer) => ({
          "@type": "Offer",
          name: offer.title || "Mentoring session",
          url: absoluteUrl(mentorProfilePath(offer.mentorProfile.id)),
          price: offer.price,
          priceCurrency: "INR",
        })) }),
      }} />
      <div className={`${styles.editorial} space-y-7`}>
        <Link data-replay-public-copy="" href={directory} className={workspace.primary}>
          {topic === "interviews" ? "Find mock interview mentors" : "Find CAT mentors"}
        </Link>
        {sections.map(({ heading, body, bullets }) => (
          <section data-replay-public-copy="" key={heading}>
            <h2 className="text-xl font-bold text-[var(--ink)]">{heading}</h2>
            {body && <p className="mt-3 leading-7 text-[var(--ink)]">{body}</p>}
            {bullets && <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-[var(--ink)]">{bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
          </section>
        ))}
        <section>
          <h2 data-replay-public-copy="" className="text-xl font-bold text-[var(--ink)]">Session prices and duration</h2>
          <p className="mt-3 leading-7 text-[var(--ink)]">Mentors set their own rates and session lengths. Check their profile for the current price and choose a slot before paying.</p>
          {offers.length > 0 ? (
            <ul className={`${styles.cards} mt-4`} data-motion-grid="">
              {offers.map((offer) => (
                <li key={offer.id} className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
                  <Link href={`${mentorProfilePath(offer.mentorProfile.id)}#sessions`} scroll={false} className="font-semibold text-[var(--accent)] hover:underline">
                    {offer.title || "Mentoring session"} with {offer.mentorProfile.user.name}
                  </Link>
                  <p className="mt-1 text-sm text-[var(--muted)]">{offer.durationMinutes} minutes · {formatInr.format(offer.price)}</p>
                    {offer.description && <p className="mt-2 line-clamp-3 text-sm leading-6 text-[var(--ink)]">{offer.description}</p>}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            {data ? "There are no public session listings for this topic right now." : "Session listings are temporarily unavailable."}{" "}
            <Link href={directory} className="font-semibold text-[var(--accent)] hover:underline">Browse the mentor directory.</Link>
          </p>}
        </section>
        <section data-replay-public-copy="" aria-labelledby="session-questions">
          <h2 id="session-questions" className="text-xl font-bold text-[var(--ink)]">Frequently asked questions</h2>
          <div className={`${styles.faqList} mt-3`}>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <div>{answer}</div>
              </details>
            ))}
          </div>
          <p className="mt-4 text-sm">
            <Link href="/faq" className="font-semibold text-[var(--accent)] hover:underline">See booking FAQs</Link>
            {" · "}
            <Link href="/refund-policy" className="font-semibold text-[var(--accent)] hover:underline">Read the refund policy</Link>
          </p>
        </section>
        <aside data-replay-public-copy="" className={styles.related} aria-label="Related resources">
          <ul className="space-y-2">
            {related.map(({ label, href }) => (
              <li key={href}><Link href={href} className="font-semibold text-[var(--accent)] hover:underline">{label}</Link></li>
            ))}
          </ul>
        </aside>
      </div>
    </PublicShell>
  );
}
