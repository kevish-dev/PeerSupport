import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock } from "lucide-react";
import PublicShell from "../../../components/public/PublicShell";
import Breadcrumbs from "../../../components/public/Breadcrumbs";
import { resolveUploadUrl } from "../../../lib/api";
import { getPublicContent } from "../../../lib/publicContent";
import { absoluteUrl, JsonLd, ORGANIZATION_ID, pageMetadata, resourcePath, summarize } from "../../../lib/seo";

import workspace from "../../../components/shared/Workspace.module.css";
import styles from "../../../components/public/Public.module.css";

export const dynamic = "force-dynamic";

async function fetchPost(slug) {
  const data = await getPublicContent(`/content/posts/${encodeURIComponent(slug)}`, true);
  return data?.post?.status === "PUBLISHED" ? data.post : null;
}

export async function generateMetadata({ params }) {
  const post = await fetchPost(params.slug);
  if (!post) notFound();

  return pageMetadata({
    path: resourcePath(post.slug),
    type: "article",
    title: post.title,
    description: summarize(post.excerpt || post.content),
    image: resolveUploadUrl(post.coverImageUrl) || undefined,
    publishedTime: post.publishedAt || undefined,
    modifiedTime: post.updatedAt || undefined,
  });
}

export default async function ArticlePage({ params }) {
  const post = await fetchPost(params.slug);
  if (!post) notFound();

  const path = resourcePath(post.slug);
  const cover = resolveUploadUrl(post.coverImageUrl);
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: summarize(post.excerpt || post.content),
    datePublished: post.publishedAt || undefined,
    dateModified: post.updatedAt || undefined,
    author: post.authorName ? { "@type": "Person", name: post.authorName } : undefined,
    publisher: { "@id": ORGANIZATION_ID },
    mainEntityOfPage: absoluteUrl(path),
    image: cover || undefined,
  };

  return (
    <PublicShell>
      <JsonLd data={articleJsonLd} />
      <Breadcrumbs items={[
        { label: "Home", path: "/" },
        { label: "Resources", path: "/resources" },
        { label: post.title, path },
      ]} />

      <article>
        <header className={`${styles.editorialHeader} mb-5`}>
          {post.tags?.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="bg-[var(--tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <h1 className={workspace.title}>
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="mt-3 text-base leading-relaxed text-[var(--muted)]">{post.excerpt}</p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
            {post.authorName && (
              <span className="font-medium text-[var(--muted)]">{post.authorName}</span>
            )}
            {post.publishedAt && (
              <time dateTime={post.publishedAt}>
                {new Date(post.publishedAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </time>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {post.readingMinutes} min read
            </span>
          </div>
        </header>

        {cover && (
          <img
            src={cover}
            decoding="async"
            alt=""
            className="mb-8 w-full border border-[var(--rule)] object-cover"
          />
        )}

        {/* Content is authored as plain text/markdown-ish prose by admins, so it
            renders as escaped paragraphs rather than raw HTML. */}
        <div className="space-y-4">
          {post.content
            .split(/\n{2,}/)
            .filter((block) => block.trim())
            .map((block, i) => (
              <p key={i} className="whitespace-pre-wrap text-[15px] leading-7 text-[var(--ink)]">
                {block.trim()}
              </p>
            ))}
        </div>
      </article>

      <p className="mt-8 text-sm"><Link href="/resources/iim-interview-preparation" className="font-semibold text-[var(--accent)] hover:underline">Read the IIM interview preparation guide</Link></p>

      <div className={`${styles.related} mt-7`}>
        <p className="text-sm font-bold text-[var(--ink)]">Want feedback on your own profile?</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Compare available one-to-one mentoring or MBA mock interview sessions.
        </p>
        <Link
          href="/find-mentors"
          className={`${workspace.primary} mt-4`}
        >
          Find a mentor
        </Link>
      </div>
    </PublicShell>
  );
}
