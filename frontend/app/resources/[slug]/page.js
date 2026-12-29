import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown } from "lucide-react";
import PublicShell from "../../../components/public/PublicShell";
import { blogs, findLocalBlog } from "../../../lib/blogs";
import { editorialGuides } from "../../../lib/editorialGuides";
import IimShortlisting from "./IimShortlisting";
import InterviewProfile from "./InterviewProfile";
import AfterCat from "./AfterCat";
import WhyMbaInterview from "./WhyMbaInterview";
import FinalAdmissionScore from "./FinalAdmissionScore";
import scoreStyles from "./FinalAdmissionScore.module.css";
import AcademicBackground from "./AcademicBackground";
import backgroundStyles from "./AcademicBackground.module.css";
import BlogActions from "./BlogActions";
import BlogCard from "../BlogCard";
import RecommendationStrip from "./RecommendationStrip";
import { resolveUploadUrl } from "../../../lib/api";
import { getPublicContent } from "../../../lib/publicContent";
import { absoluteUrl, blogBreadcrumbJsonLd, JsonLd, organizationJsonLd, pageMetadata, resourcePath, summarize } from "../../../lib/seo";

import workspace from "../../../components/shared/Workspace.module.css";
import styles from "./Blog.module.css";

export const dynamic = "force-dynamic";

const journalReaders = new Map([
  ["after-cat", AfterCat],
  ["shortlisting-business-schools", IimShortlisting],
  ["gap-years-academics-work-experience", InterviewProfile],
  ["why-mba-interview-question", WhyMbaInterview],
  ["iim-final-admission-score-calculation", FinalAdmissionScore],
  ["engineer-vs-non-engineer-iim-interview", AcademicBackground],
]);

const relatedReading = new Map([
  ["after-cat", ["shortlisting-business-schools", "gap-years-academics-work-experience", "why-mba-interview-question"]],
  ["shortlisting-business-schools", ["iim-final-admission-score-calculation", "after-cat", "gap-years-academics-work-experience"]],
  ["iim-final-admission-score-calculation", ["shortlisting-business-schools", "why-mba-interview-question", "gap-years-academics-work-experience"]],
  ["gap-years-academics-work-experience", ["why-mba-interview-question", "engineer-vs-non-engineer-iim-interview", "shortlisting-business-schools"]],
  ["why-mba-interview-question", ["gap-years-academics-work-experience", "engineer-vs-non-engineer-iim-interview", "shortlisting-business-schools"]],
  ["engineer-vs-non-engineer-iim-interview", ["why-mba-interview-question", "gap-years-academics-work-experience", "iim-final-admission-score-calculation"]],
]);

function recommendedBlogs(slug) {
  const originals = new Map(blogs.filter(blog => blog.slug !== slug)
    .map(blog => [blog.slug, blog]));
  const order = new Set([...(relatedReading.get(slug) || []), ...originals.keys()]);
  return [...order].map(key => originals.get(key)).filter(Boolean).slice(0, 3);
}

// CMS articles are plain text. Keep the author's copy intact and link only to known guides.
const topicGuides = [
  [/\b(?:percentiles?|cut[ -]?offs?|shortlists?|shortlisting)\b/i, editorialGuides.percentileChecker],
  [/\b(?:gd|gdpi|wat|group discussions?|current affairs)\b/i, editorialGuides.gdpiWat],
  [/\b(?:interviews?|pi)\b/i, editorialGuides.interviewQuestions],
  [/\b(?:profile|academics|gap years?|work experience|sop)\b/i, editorialGuides.profileChecklist],
  [/\b(?:mocks?|test series)\b/i, editorialGuides.mockAnalysis],
  [/\b(?:cat|varc|dilr|quant|qa)\b/i, editorialGuides.studyPlan],
];

function PublishedArticle({ post }) {
  const topics = [post.title, ...(post.tags || [])].join(" ");
  const guide = topicGuides.find(([pattern]) => pattern.test(topics))?.[1];
  return (
    <>
      {post.content.split(/\n{2,}/).filter(block => block.trim()).map((block, i) => (
        <p key={i} className="whitespace-pre-wrap">{block.trim()}</p>
      ))}
      {guide && <p>Related guide · <Link href={guide.path}>{guide.title}</Link></p>}
    </>
  );
}

async function fetchPost(slug) {
  const blog = findLocalBlog(slug);
  if (blog) return blog;
  const data = await getPublicContent(`/content/posts/${encodeURIComponent(slug)}`, true);
  return data?.post?.status === "PUBLISHED" ? data.post : null;
}

function articleCover(post) {
  const src = post.artwork || resolveUploadUrl(post.coverImageUrl);
  return src ? { url: absoluteUrl(src), ...post.cover } : undefined;
}

export async function generateMetadata({ params }) {
  const post = await fetchPost(params.slug);
  if (!post) notFound();

  return pageMetadata({
    path: resourcePath(post.slug),
    type: "article",
    blogFeed: true,
    title: post.seoTitle || post.title,
    description: post.description || summarize(post.excerpt || post.content),
    image: articleCover(post),
    publishedTime: post.publishedAt || undefined,
    modifiedTime: post.updatedAt || undefined,
  });
}

export default async function BlogPage({ params }) {
  const post = await fetchPost(params.slug);
  if (!post) notFound();

  const path = resourcePath(post.slug);
  const JournalReader = journalReaders.get(post.slug);
  const featureClass = JournalReader === FinalAdmissionScore ? scoreStyles.feature
    : JournalReader === AcademicBackground ? backgroundStyles.feature : undefined;
  const sidebarActions = JournalReader === FinalAdmissionScore && !!post.authorBio;
  const actions = <BlogActions key={post.slug} slug={post.slug} title={post.title} inline={sidebarActions} />;
  const cover = articleCover(post);
  const { "@context": context, ...publisher } = organizationJsonLd();
  const recommendations = recommendedBlogs(post.slug);
  const articleJsonLd = {
    "@context": context,
    "@type": "BlogPosting",
    url: absoluteUrl(path),
    inLanguage: "en-IN",
    headline: post.title,
    description: post.description || summarize(post.excerpt || post.content),
    datePublished: post.publishedAt || undefined,
    dateModified: post.updatedAt || undefined,
    author: post.authorName ? { "@type": post.authorType || "Person", name: post.authorName } : undefined,
    editor: post.editorName ? { "@type": "Person", name: post.editorName } : undefined,
    publisher,
    mainEntityOfPage: absoluteUrl(path),
    image: cover?.url,
  };

  const byline = post.authorHref ? (
    <Link href={post.authorHref}>{post.authorName}</Link>
  ) : post.authorName;
  const formatDate = value => value && new Date(value).toLocaleDateString("en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
  });
  const published = formatDate(post.publishedAt);
  const updated = formatDate(post.updatedAt);

  return (
    <PublicShell immersive>
      <JsonLd data={blogBreadcrumbJsonLd({ label: post.title, path })} />
      <JsonLd data={articleJsonLd} />
      <article className={featureClass}>
        <header className={styles.hero}>
          {cover && (
            <picture className={styles.cover}>
              {post.portraitArtwork && <source media="(orientation: portrait)" srcSet={post.portraitArtwork} />}
              <img data-motion-cover="" src={post.artwork || cover.url} alt={cover.alt || ""}
                width={cover.width} height={cover.height} loading="eager" fetchPriority="high" />
            </picture>
          )}
          <div>
            <Link href="/resources#resource-library" scroll={false}>Blogs</Link>{post.journal && `　/　${post.journal}`}
            <h1>{post.title}</h1>
            <p>
              {byline}
              {published && <>{byline && "   ·   "}<time dateTime={post.publishedAt}>{published}</time></>}
              {updated && updated !== published && (
                <>{(byline || published) && "   ·   "}Updated <time dateTime={post.updatedAt}>{updated}</time></>
              )}
              {post.readingMinutes && <>{(byline || published || updated) && "   ·   "}<span className="whitespace-nowrap">{post.readingMinutes} min read</span></>}
            </p>
          </div>
          <a href="#story" aria-label="Read blog"><ArrowDown /></a>
        </header>
        {!sidebarActions && actions}
        <div id="story" className={post.authorBio || JournalReader ? styles.readingLayout : undefined}>
          {post.authorBio && (
            <aside className={styles.credits} aria-label="Article credits">
              <h2>About the author</h2>
              <p>{byline} {post.authorBio}</p>
              <p className={styles.editor}>Edited by <strong>{post.editorName}</strong></p>
              {sidebarActions && actions}
            </aside>
          )}
          <div className={styles.story}>
            {post.excerpt && <p className={styles.deck}>{post.excerpt}</p>}
            {post.caption && <p className="caption-small">{post.caption}</p>}
            {JournalReader ? <JournalReader /> : <PublishedArticle post={post} />}
          </div>
        </div>
      </article>
      <aside className={styles.recommendations} aria-labelledby="recommended-blogs">
        <h2 id="recommended-blogs">Recommended blogs</h2>
        <RecommendationStrip>
          {recommendations.map(blog => <BlogCard key={blog.slug} post={blog} heading="h3" />)}
        </RecommendationStrip>
        <Link href="/find-mentors" className={workspace.primary}>Find a mentor</Link>
      </aside>
    </PublicShell>
  );
}
