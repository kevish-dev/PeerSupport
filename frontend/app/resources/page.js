import Link from "next/link";
import PublicShell from "../../components/public/PublicShell";
import { pageMetadata } from "../../lib/seo";
import { editorialCollections, editorialGuides } from "../../lib/editorialGuides";
import { readPublicIndex } from "../../lib/publicContent";
import ResourceDirectory from "./ResourceDirectory";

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
        <h2 id="featured-guides" className="text-xl font-bold text-gray-900">Preparation guides</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {[...Object.values(editorialGuides), ...publishedCollections].map(({ path, title, description }) => (
            <li key={path} className="rounded-xl border border-indigo-100 bg-indigo-50 p-5">
              <h3 className="font-bold text-gray-900">
                <Link href={path} className="text-indigo-700 hover:underline">{title}</Link>
              </h3>
              <p className="mt-2 text-sm leading-6 text-gray-600">{description}</p>
            </li>
          ))}
        </ul>
      </section>
      <ResourceDirectory initialPosts={posts?.posts} initialTags={tags?.tags} />
    </PublicShell>
  );
}
