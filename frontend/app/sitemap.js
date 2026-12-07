import { absoluteUrl, PUBLIC_ROUTES, SITE_INDEXABLE, mentorProfilePath, resourcePath } from "../lib/seo";
import { readPublicIndex } from "../lib/publicContent";

export const revalidate = 300;

async function listPublicEntries(path, key) {
  const entries = [];
  const limit = 100;
  for (let page = 1; entries.length < 24900; page += 1) {
    const result = await readPublicIndex(`${path}?page=${page}&limit=${limit}`);
    const items = result?.[key];
    if (!Array.isArray(items) || !items.length) break;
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
    ...PUBLIC_ROUTES.map((path) => sitemapEntry(path, path === "/resources/iim-interview-preparation" ? "2026-12-07" : null)),
    ...mentors.filter((mentor) => mentor.id).map((mentor) => sitemapEntry(mentorProfilePath(mentor.id), mentor.updatedAt)),
    ...articles.filter((article) => article.slug && article.status === "PUBLISHED")
      .map((article) => sitemapEntry(resourcePath(article.slug), article.updatedAt || article.publishedAt)),
  ];
  return [...new Map(entries.map((entry) => [entry.url, entry])).values()];
}
