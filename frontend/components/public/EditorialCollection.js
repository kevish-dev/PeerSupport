import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "./Breadcrumbs";
import PublicShell from "./PublicShell";
import { getPublicContent } from "../../lib/publicContent";
import { absoluteUrl, JsonLd, resourcePath } from "../../lib/seo";

export default async function EditorialCollection({ collection, search }) {
  const base = new URLSearchParams({ tag: collection.tag, limit: search ? "1" : "100" });
  const data = await getPublicContent(`/content/posts?${base}`);
  if (!data?.posts?.length) notFound();
  const results = search
    ? await getPublicContent(`/content/posts?${new URLSearchParams({ tag: collection.tag, limit: "100", search })}`, true)
    : data;
  const posts = results?.posts || [];

  return (
    <PublicShell title={collection.title} description={collection.description}>
      <Breadcrumbs items={[
        { label: "Home", path: "/" },
        { label: "Resources", path: "/resources" },
        { label: collection.title, path: collection.path },
      ]} />
      {!search && <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: collection.title,
        itemListElement: posts.map(({ slug, title }, index) => ({
          "@type": "ListItem", position: index + 1, name: title, url: absoluteUrl(resourcePath(slug)),
        })),
      }} />}
      {search !== undefined && (
        <form action={collection.path} className="mb-6">
          <label htmlFor="interview-search" className="block text-sm font-semibold text-gray-900">Search interview experiences</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input id="interview-search" name="q" type="search" maxLength={100} defaultValue={search}
              placeholder="School, programme or year" className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-2" />
            <button type="submit" className="rounded-md bg-[#5061E4] px-4 py-2 font-semibold text-white">Search</button>
          </div>
          {search && <Link href={collection.path} className="mt-2 inline-block text-sm font-semibold text-indigo-700 hover:underline">Clear search</Link>}
        </form>
      )}
      {search && !posts.length && <p className="text-gray-700">No interview experiences match this search.</p>}
      <ul className="grid gap-4 sm:grid-cols-2">
        {posts.map((post) => (
          <li key={post.id} className="rounded-lg border border-gray-200 p-5">
            <h2><Link href={resourcePath(post.slug)} className="font-semibold text-indigo-700 hover:underline">{post.title}</Link></h2>
            {post.excerpt && <p className="mt-2 text-sm leading-6 text-gray-700">{post.excerpt}</p>}
          </li>
        ))}
      </ul>
      <Link href={collection.related.path} className="mt-8 inline-block font-semibold text-indigo-700 hover:underline">
        {collection.related.label}
      </Link>
    </PublicShell>
  );
}
