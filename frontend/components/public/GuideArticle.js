import Link from "next/link";
import Breadcrumbs from "./Breadcrumbs";
import PublicShell from "./PublicShell";
import { absoluteUrl, JsonLd, organizationJsonLd } from "../../lib/seo";

import workspace from "../shared/Workspace.module.css";
import styles from "./Public.module.css";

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
      <article data-replay-public-copy="" className={`${styles.editorial} space-y-7 leading-7`}>
        <header className={`${styles.editorialHeader} ${workspace.stack}`}>
          <h1 className={workspace.title}>{guide.title}</h1>
          <p>{answer}</p>
          <p className="text-sm text-[var(--muted)]">
            By <Link href="/about" className="font-semibold text-[var(--accent)] hover:underline">PeerSupport</Link>
            {" · "}<time dateTime={guide.publishedAt}>{formatPublishDate.format(new Date(guide.publishedAt))}</time>
          </p>
        </header>
        {children}
        <aside aria-label="Related resources" className={styles.related}>
          <h2 className={`${workspace.sectionTitle} mb-2`}>Related resources</h2>
          <ul className="space-y-2">
            {related.map(({ href, label }) => (
              <li key={href}><Link href={href} scroll={!href.includes("#")} className="font-semibold text-[var(--accent)] hover:underline">{label}</Link></li>
            ))}
          </ul>
        </aside>
      </article>
    </PublicShell>
  );
}
