import { blogs, findLocalBlog } from "./blogs";
import { retiredBlogs } from "./blogRedirects.mjs";
import { editorialCollections, resourceGuides } from "./editorialGuides";
import { resourcePath } from "./seo";

const reservedPaths = new Set([
  ...resourceGuides.map(guide => guide.path),
  editorialCollections.interviewExperiences.path,
  "/resources/mba-transition-guide",
]);

export function additionalPosts(posts) {
  return (posts || []).filter(post => post.slug && (!post.status || post.status === "PUBLISHED")
    && !retiredBlogs.has(post.slug) && !findLocalBlog(post.slug)
    && !reservedPaths.has(resourcePath(post.slug)));
}

export function latestArticles(posts, limit = 3) {
  return [...blogs, ...additionalPosts(posts)]
    .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0))
    .slice(0, limit);
}
