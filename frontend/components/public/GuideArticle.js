import Link from "next/link";
import Breadcrumbs from "./Breadcrumbs";
import PublicShell from "./PublicShell";
import { absoluteUrl, JsonLd, organizationJsonLd } from "../../lib/seo";

const formatPublishDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

export default function GuideArticle({ guide, answer, related, children }) {
  const publisher = organizationJsonLd();
  const editorialTeam = { "@type": publisher["@type"], "@id": publisher["@id"], name: publisher.name, url: publisher.url };
  return (
    <PublicShell>
      <Breadcrumbs items={[
        { label: "Home", path: "/" },
        { label: "Resources", path: "/resources" },
        { label: guide.title, path: guide.path },
      ]} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "Article",
        headline: guide.title,
        description: guide.description,
        datePublished: guide.publishedAt,
        author: editorialTeam,
        publisher: editorialTeam,
        mainEntityOfPage: absoluteUrl(guide.path),
        inLanguage: "en-IN",
      }} />
      <article data-replay-public-copy="" className="space-y-8 leading-7 text-gray-700">
        <header className="space-y-3">
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">{guide.title}</h1>
          <p>{answer}</p>
          <p className="text-sm text-gray-600">
            By <Link href="/about" className="font-semibold text-indigo-700 hover:underline">PeerSupport</Link>
            {" · "}<time dateTime={guide.publishedAt}>{formatPublishDate.format(new Date(guide.publishedAt))}</time>
          </p>
        </header>
        {children}
        <aside aria-label="Related resources" className="rounded-xl bg-indigo-50 p-5">
          <ul className="space-y-2">
            {related.map(({ href, label }) => (
              <li key={href}><Link href={href} className="font-semibold text-indigo-700 hover:underline">{label}</Link></li>
            ))}
          </ul>
        </aside>
      </article>
    </PublicShell>
  );
}
