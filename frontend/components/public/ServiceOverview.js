import Link from "next/link";
import Breadcrumbs from "./Breadcrumbs";
import PublicShell from "./PublicShell";
import { readPublicIndex } from "../../lib/publicContent";
import { absoluteUrl, JsonLd, mentorProfilePath, ORGANIZATION_ID } from "../../lib/seo";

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
      <div className="space-y-8">
        <Link data-replay-public-copy="" href={directory} className="inline-flex rounded-lg bg-[#5061E4] px-5 py-2.5 font-semibold text-white hover:bg-[#4453cc]">
          {topic === "interviews" ? "Find mock interview mentors" : "Find CAT mentors"}
        </Link>
        {sections.map(({ heading, body, bullets }) => (
          <section data-replay-public-copy="" key={heading}>
            <h2 className="text-xl font-bold text-gray-900">{heading}</h2>
            {body && <p className="mt-3 leading-7 text-gray-700">{body}</p>}
            {bullets && <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-gray-700">{bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
          </section>
        ))}
        <section>
          <h2 data-replay-public-copy="" className="text-xl font-bold text-gray-900">Session prices and duration</h2>
          <p className="mt-3 leading-7 text-gray-700">Mentors set their own rates and session lengths. Check their profile for the current price and choose a slot before paying.</p>
          {offers.length > 0 ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {offers.map((offer) => (
                <li key={offer.id} className="rounded-lg border border-gray-200 p-4">
                  <Link href={mentorProfilePath(offer.mentorProfile.id)} className="font-semibold text-indigo-700 hover:underline">
                    {offer.title || "Mentoring session"} with {offer.mentorProfile.user.name}
                  </Link>
                  <p className="mt-1 text-sm text-gray-600">{offer.durationMinutes} minutes · {formatInr.format(offer.price)}</p>
                    {offer.description && <p className="mt-2 line-clamp-3 text-sm leading-6 text-gray-700">{offer.description}</p>}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm leading-6 text-gray-600">
            {data ? "There are no public session listings for this topic right now." : "Session listings are temporarily unavailable."}{" "}
            <Link href={directory} className="font-semibold text-indigo-700 hover:underline">Browse the mentor directory.</Link>
          </p>}
        </section>
        <section data-replay-public-copy="" aria-labelledby="session-questions">
          <h2 id="session-questions" className="text-xl font-bold text-gray-900">Frequently asked questions</h2>
          <dl className="mt-3 space-y-4">
            {questions.map(([question, answer]) => (
              <div key={question}>
                <dt className="font-semibold text-gray-900">{question}</dt>
                <dd className="mt-1 leading-7 text-gray-700">{answer}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm">
            <Link href="/faq" className="font-semibold text-indigo-700 hover:underline">See booking FAQs</Link>
            {" · "}
            <Link href="/refund-policy" className="font-semibold text-indigo-700 hover:underline">Read the refund policy</Link>
          </p>
        </section>
        <aside data-replay-public-copy="" className="rounded-xl bg-indigo-50 p-5" aria-label="Related resources">
          <ul className="space-y-2">
            {related.map(({ label, href }) => (
              <li key={href}><Link href={href} className="font-semibold text-indigo-700 hover:underline">{label}</Link></li>
            ))}
          </ul>
        </aside>
      </div>
    </PublicShell>
  );
}
