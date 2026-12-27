"use client";

import LoadingSkeleton from "../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import BlogCard from "./BlogCard";
import { blogs, bookmarkKey, featuredBlogs, findLocalBlog } from "../../lib/blogs";
import { contentApi } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import workspace from "../../components/shared/Workspace.module.css";
import styles from "./Directory.module.css";

const featuredOrder = new Map(featuredBlogs.map(({ slug }, index) => [slug, index]));

export default function ResourceDirectory({ initialPosts }) {
  const userId = useAuthStore(state => state.user?.id);
  const [saved, setSaved] = useState(new Set());
  const [search, setSearch] = useState("");
  const [result, setResult] = useState(null);
  const query = search.trim().toLowerCase();
  const remote = !query && initialPosts ? initialPosts : result?.query === query ? result.posts : null;
  const posts = [
    ...blogs.filter(post => [post.title, post.excerpt].join(" ").toLowerCase().includes(query)),
    ...(remote || []).filter(post => !findLocalBlog(post.slug)),
  ].sort((a, b) => (
    (featuredOrder.get(a.slug) ?? featuredOrder.size) - (featuredOrder.get(b.slug) ?? featuredOrder.size)
    || new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0)
  ));

  useEffect(() => {
    if (!userId) return;
    function refresh() {
      try {
        const prefix = bookmarkKey(userId, "");
        setSaved(new Set(Object.keys(localStorage).filter(key => key.startsWith(prefix))));
      } catch { setSaved(new Set()); }
    }
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [userId]);

  useEffect(() => {
    if (initialPosts && !query) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const res = await contentApi.listPosts({ search: query || undefined, limit: 24 }, { signal });
        if (!signal.aborted) setResult({ query, posts: res.data?.posts || [] });
      } catch {
        if (!signal.aborted) setResult({ query, posts: [], error: true });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [initialPosts, query]);

  return (
    <section id="resource-library" className={workspace.stack} aria-labelledby="blogs-heading">
      <h1 className="sr-only" id="blogs-heading">Blogs</h1>
      <div className={styles.search}>
        <Search size={20} aria-hidden="true" />
        <input type="search" aria-label="Search blogs" placeholder="Search blogs"
          value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      {!posts.length && !remote ? (
        <LoadingSkeleton kind="blogs" gridClass={styles.grid} count={3} label="Finding blogs" />
      ) : !posts.length ? (
        <p role="status">{result?.error
          ? "No matching local blogs. Other blogs couldn’t load." : "No blogs match your search."}</p>
      ) : (
        <ul className={styles.grid} data-motion-grid="">
          {posts.map(post => (
            <BlogCard key={post.slug} post={post} saved={userId && saved.has(bookmarkKey(userId, post.slug))} />
          ))}
        </ul>
      )}
    </section>
  );
}
