import { blogs } from "../lib/blogs";
import { retiredBlogs } from "../lib/blogRedirects.mjs";
import { absoluteUrl, PUBLIC_ROUTES, SITE_INDEXABLE, mentorProfilePath, resourcePath } from "../lib/seo";
import { getPublicContent } from "../lib/publicContent";
import { editorialCollections, editorialGuides } from "../lib/editorialGuides";

export const revalidate = 300;
const guidesByPath = new Map(Object.values(editorialGuides).map(guide => [guide.path, guide]));
const localBlogSlugs = new Set(blogs.map(({ slug }) => slug));

async function listPublicEntries(path, key) {
  const entries = [];
  const limit = 100;
  for (let page = 1; entries.length < 24900; page += 1) {
    const result = await getPublicContent(`${path}?page=${page}&limit=${limit}`);
    const items = result?.[key];
    if (!Array.isArray(items)) throw new Error(`Invalid sitemap feed for ${path}`);
    if (!items.length) break;
    entries.push(...items);
    if (items.length < limit || entries.length >= result.total) break;
  }
  return entries;
}

function sitemapEntry(path, { updatedAt, publishedAt } = {}) {
  const lastModified = Math.max(...[updatedAt, publishedAt].map(date => Date.parse(date)).filter(Number.isFinite));
  return {
    url: absoluteUrl(path),
    ...(Number.isFinite(lastModified) && { lastModified: new Date(lastModified) }),
  };
}

export default async function sitemap() {
  if (!SITE_INDEXABLE) return [];

  const [mentors, articles] = await Promise.all([
    listPublicEntries("/mentors/search-profiles", "profiles"),
    listPublicEntries("/content/posts", "posts"),
  ]);
  const entries = [
    ...blogs.map(blog => sitemapEntry(resourcePath(blog.slug), blog)),
    ...PUBLIC_ROUTES.map((path) => sitemapEntry(path, guidesByPath.get(path))),
    ...mentors.filter((mentor) => mentor.id).map((mentor) => sitemapEntry(mentorProfilePath(mentor.id), mentor)),
    ...articles.filter((article) => article.slug && article.status === "PUBLISHED"
      && !localBlogSlugs.has(article.slug)
      && !retiredBlogs.has(article.slug)
      && !guidesByPath.has(resourcePath(article.slug))
      && resourcePath(article.slug) !== editorialCollections.interviewExperiences.path)
      .map((article) => sitemapEntry(resourcePath(article.slug), article)),
    ...Object.values(editorialCollections)
      .filter(({ tag }) => articles.some((article) => article.status === "PUBLISHED" && article.tags?.includes(tag)))
      .map(({ path }) => sitemapEntry(path)),
  ];
  return [...new Map(entries.map((entry) => [entry.url, entry])).values()];
}
