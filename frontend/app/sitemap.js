import { blogs } from "../lib/blogs";
import { absoluteUrl, PUBLIC_ROUTES, SITE_INDEXABLE, mentorProfilePath, resourcePath } from "../lib/seo";
import { getPublicContent } from "../lib/publicContent";
import { editorialCollections, editorialGuides } from "../lib/editorialGuides";

export const revalidate = 300;
const editorialDates = new Map(Object.values(editorialGuides).map(({ path, publishedAt, updatedAt }) => [path, updatedAt || publishedAt]));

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

function sitemapEntry(path, date) {
  return {
    url: absoluteUrl(path),
    ...(date && Number.isFinite(Date.parse(date)) && { lastModified: new Date(date) }),
  };
}

export default async function sitemap() {
  if (!SITE_INDEXABLE) return [];

  const [mentors, articles] = await Promise.all([
    listPublicEntries("/mentors/search-profiles", "profiles"),
    listPublicEntries("/content/posts", "posts"),
  ]);
  const entries = [
    ...blogs.filter(blog => !blog.canonicalSlug).map(blog => sitemapEntry(resourcePath(blog.slug), blog.publishedAt)),
    ...PUBLIC_ROUTES.map((path) => sitemapEntry(path, editorialDates.get(path))),
    ...mentors.filter((mentor) => mentor.id).map((mentor) => sitemapEntry(mentorProfilePath(mentor.id), mentor.updatedAt)),
    ...articles.filter((article) => article.slug && article.status === "PUBLISHED"
      && !editorialDates.has(resourcePath(article.slug))
      && resourcePath(article.slug) !== editorialCollections.interviewExperiences.path)
      .map((article) => sitemapEntry(resourcePath(article.slug), article.updatedAt || article.publishedAt)),
    ...Object.values(editorialCollections)
      .filter(({ tag }) => articles.some((article) => article.status === "PUBLISHED" && article.tags?.includes(tag)))
      .map(({ path }) => sitemapEntry(path)),
  ];
  return [...new Map(entries.map((entry) => [entry.url, entry])).values()];
}
