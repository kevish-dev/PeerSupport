import Link from "next/link";
import PublicShell from "../../components/public/PublicShell";
import { pageMetadata } from "../../lib/seo";
import { editorialCollections, editorialGuides } from "../../lib/editorialGuides";
import { readPublicIndex } from "../../lib/publicContent";
import ResourceDirectory from "./ResourceDirectory";

import workspace from "../../components/shared/Workspace.module.css";
import styles from "../../components/public/Public.module.css";

export const metadata = pageMetadata({
  path: "/resources",
  title: "CAT Preparation and MBA Interview Resources",
  description: "Use free CAT mock worksheets, an IIM percentile cutoff checker, an MBA profile checklist and interview practice guides.",
});

export default async function ResourcesPage() {
  const [posts, tags, ...collectionData] = await Promise.all([
    readPublicIndex("/content/posts?limit=24"),
    readPublicIndex("/content/posts/tags"),
    ...Object.values(editorialCollections).map(({ tag }) =>
      readPublicIndex(`/content/posts?${new URLSearchParams({ tag, limit: "1" })}`)),
  ]);
  const publishedCollections = Object.values(editorialCollections)
    .filter((_collection, index) => collectionData[index]?.posts?.length > 0);
  return (
    <PublicShell wide title="CAT and MBA Preparation Resources"
      description="Study guidance, interview practice and admissions resources for MBA applicants.">
      <section data-replay-public-copy="" aria-labelledby="featured-guides" className="mb-10">
        <h2 id="featured-guides" className="text-xl font-bold text-[var(--ink)]">Preparation guides</h2>
        <ul className={`${styles.cards} mt-4`}>
          {[...Object.values(editorialGuides), ...publishedCollections].map(({ path, title, description }) => (
            <li key={path} className={`${workspace.panel} ${workspace.panelPadding}`}>
              <h3 className="font-bold text-[var(--ink)]">
                <Link href={path} className="text-[var(--accent)] hover:underline">{title}</Link>
              </h3>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{description}</p>
            </li>
          ))}
        </ul>
      </section>
      <ResourceDirectory initialPosts={posts?.posts} initialTags={tags?.tags} />
      <section aria-labelledby="mba-transition-guide" data-replay-public-copy=""
        className={`${workspace.panel} ${workspace.panelPadding} mt-10 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h2 id="mba-transition-guide" className={workspace.sectionTitle}>MBA Transition Guide</h2>
          <p className={`${workspace.muted} mt-2 max-w-xl`}>
            Get a personalised plan for what comes after your entrance exams, from building a shortlist to your first month at B-school.
          </p>
        </div>
        <Link href="/resources/mba-transition-guide" className={workspace.primary}>Create your guide</Link>
      </section>
    </PublicShell>
  );
}
