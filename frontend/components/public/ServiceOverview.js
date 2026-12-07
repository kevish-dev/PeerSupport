import Link from "next/link";
import Breadcrumbs from "./Breadcrumbs";
import PublicShell from "./PublicShell";
import { readPublicIndex } from "../../lib/publicContent";
import { mentorProfilePath } from "../../lib/seo";

const formatInr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export default async function ServiceOverview({ path, title, description, topic, sections, related }) {
  const data = await readPublicIndex(`/mentors/search-profiles/offers/${topic}`);
  const offers = data?.offers || [];
  const directory = topic === "interviews" ? "/find-mentors?specialization=Mock+Interviews" : "/find-mentors";

  return (
    <PublicShell title={title} description={description}>
      <Breadcrumbs items={[{ label: "Home", path: "/" }, { label: title, path }]} />
      <div className="space-y-8">
        <Link href={directory} className="inline-flex rounded-lg bg-[#5061E4] px-5 py-2.5 font-semibold text-white hover:bg-[#4453cc]">
          {topic === "interviews" ? "Find mock interview mentors" : "Find CAT mentors"}
        </Link>
        {sections.map(({ heading, body, bullets }) => (
          <section key={heading}>
            <h2 className="text-xl font-bold text-gray-900">{heading}</h2>
            {body && <p className="mt-3 leading-7 text-gray-700">{body}</p>}
            {bullets && <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-gray-700">{bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
          </section>
        ))}
        <section>
          <h2 className="text-xl font-bold text-gray-900">Session prices and duration</h2>
          <p className="mt-3 leading-7 text-gray-700">Mentors set their own rates and session lengths. Check their profile for the current price and choose a slot before paying.</p>
          {offers.length > 0 && (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {offers.map((offer) => (
                <li key={offer.id} className="rounded-lg border border-gray-200 p-4">
                  <Link href={mentorProfilePath(offer.mentorProfile.id)} className="font-semibold text-indigo-700 hover:underline">
                    {offer.title || "Mentoring session"} with {offer.mentorProfile.user.name}
                  </Link>
                  <p className="mt-1 text-sm text-gray-600">{offer.durationMinutes} minutes · {formatInr.format(offer.price)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="rounded-xl bg-indigo-50 p-5" aria-label="Related resources">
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
