import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowRight } from "lucide-react";
import PublicShell from "../../../components/public/PublicShell";
import { blogs } from "../../../lib/blogs";
import IimShortlisting from "./IimShortlisting";
import InterviewProfile from "./InterviewProfile";
import AfterCat from "./AfterCat";
import Companion from "./Companions";
import BlogActions from "./BlogActions";
import { resolveUploadUrl } from "../../../lib/api";
import { getPublicContent } from "../../../lib/publicContent";
import { absoluteUrl, JsonLd, ORGANIZATION_ID, pageMetadata, resourcePath, summarize } from "../../../lib/seo";

import workspace from "../../../components/shared/Workspace.module.css";
import styles from "./Blog.module.css";

export const dynamic = "force-dynamic";

const journalReaders = new Map([
  ["after-cat", AfterCat],
  ["shortlisting-business-schools", IimShortlisting],
  ["gap-years-academics-work-experience", InterviewProfile],
]);

async function fetchPost(slug) {
  const blog = blogs.find(item => item.slug === slug);
  if (blog) return blog;
  const data = await getPublicContent(`/content/posts/${encodeURIComponent(slug)}`, true);
  return data?.post?.status === "PUBLISHED" ? data.post : null;
}

export async function generateMetadata({ params }) {
  const post = await fetchPost(params.slug);
  if (!post) notFound();

  return pageMetadata({
    path: resourcePath(post.canonicalSlug || post.slug),
    type: "article",
    title: post.title,
    description: summarize(post.excerpt || post.content),
    image: post.artwork || resolveUploadUrl(post.coverImageUrl) || undefined,
    publishedTime: post.publishedAt || undefined,
    modifiedTime: post.updatedAt || undefined,
  });
}

export default async function BlogPage({ params }) {
  const post = await fetchPost(params.slug);
  if (!post) notFound();

  const path = resourcePath(post.canonicalSlug || post.slug);
  const JournalReader = journalReaders.get(post.canonicalSlug || post.slug);
  const cover = post.artwork || resolveUploadUrl(post.coverImageUrl) || blogs[0].artwork;
  const next = blogs[(blogs.findIndex(item => item.slug === post.slug) + 1) % blogs.length];
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: summarize(post.excerpt || post.content),
    datePublished: post.publishedAt || undefined,
    dateModified: post.updatedAt || undefined,
    author: post.authorName ? { "@type": "Person", name: post.authorName } : undefined,
    publisher: { "@id": ORGANIZATION_ID },
    mainEntityOfPage: absoluteUrl(path),
    image: absoluteUrl(cover),
  };

  return (
    <PublicShell immersive>
      <JsonLd data={articleJsonLd} />
      <BlogActions key={post.slug} slug={post.slug} title={post.title} />
      <article className={styles.blog}>
        <header className={styles.hero}>
          <img data-motion-cover="" src={cover} alt="" fetchPriority="high" />
          <div>
            <Link href="/resources#resource-library">Blogs</Link>　/　{post.journal || post.tags?.[0] || "MBA"}
            <h1>{post.title}</h1>
            <p>{[post.authorName, post.publishedAt && new Date(post.publishedAt).toLocaleDateString("en-IN", {
              day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
            }), post.readingMinutes && `${post.readingMinutes} min read`].filter(Boolean).join("   ·   ")}</p>
          </div>
          <a href="#story" aria-label="Read blog"><ArrowDown /></a>
        </header>
        <div id="story" className={styles.story}>
          {post.excerpt && <p className={styles.deck}>{post.excerpt}</p>}
          {post.caption && <p className="caption-small">{post.caption}</p>}
          {JournalReader ? <JournalReader /> :
            post.artwork ? <Companion slug={post.slug} /> :
            post.content.split(/\n{2,}/).filter(block => block.trim()).map((block, i) => (
              <p key={i} className="whitespace-pre-wrap">{block.trim()}</p>
            ))}
          <aside className={styles.next}>
            <Link href={resourcePath(next.slug)}>Next blog <ArrowRight size={16}/><strong>{next.title}</strong></Link>
            <Link href="/find-mentors" className={workspace.primary}>Find a mentor</Link>
          </aside>
        </div>
      </article>
    </PublicShell>
  );
}
