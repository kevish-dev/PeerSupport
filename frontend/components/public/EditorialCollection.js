import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "./Breadcrumbs";
import PublicShell from "./PublicShell";
import { getPublicContent } from "../../lib/publicContent";
import { absoluteUrl, JsonLd, resourcePath } from "../../lib/seo";

export default async function EditorialCollection({ collection }) {
  const data = await getPublicContent(`/content/posts?${new URLSearchParams({ tag: collection.tag, limit: "100" })}`);
  const posts = data?.posts || [];
  if (!posts.length) notFound();

  return (
    <PublicShell title={collection.title} description={collection.description}>
      <Breadcrumbs items={[
        { label: "Home", path: "/" },
        { label: "Resources", path: "/resources" },
        { label: collection.title, path: collection.path },
      ]} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: collection.title,
        itemListElement: posts.map(({ slug, title }, index) => ({
          "@type": "ListItem", position: index + 1, name: title, url: absoluteUrl(resourcePath(slug)),
        })),
      }} />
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
