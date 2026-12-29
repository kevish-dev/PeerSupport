"use client";

import LoadingSkeleton from "../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, BookOpen, Calculator, Search } from "lucide-react";
import BlogCard from "./BlogCard";
import { blogs, bookmarkKey } from "../../lib/blogs";
import { additionalPosts } from "../../lib/resourceCatalog";
import { editorialGuides, resourceGuides } from "../../lib/editorialGuides";
import { contentApi } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import workspace from "../../components/shared/Workspace.module.css";
import styles from "./Directory.module.css";

function searchText(value) {
  return value.toLowerCase().replace(/cut[\s-]+off/g, "cutoff").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function GuideCard({ guide }) {
  const tool = guide === editorialGuides.percentileChecker;
  const Icon = tool ? Calculator : BookOpen;
  return (
    <li className={`${workspace.panel} ${styles.resourceCard}`}>
      <Link href={guide.path} className={`${styles.copy} block h-full`}>
        <div className={styles.meta}>
          <Icon size={16} aria-hidden="true" /> {tool ? "Free tool" : "Preparation guide"}
        </div>
        <h2 className="font-bold">{guide.title}</h2>
        <p className="mt-2 text-sm leading-relaxed">{guide.description}</p>
      </Link>
    </li>
  );
}

export default function ResourceDirectory({ initialPosts }) {
  const userId = useAuthStore(state => state.user?.id);
  const [saved, setSaved] = useState(new Set());
  const [search, setSearch] = useState("");
  const [result, setResult] = useState(null);
  const query = search.trim().toLowerCase();
  const terms = searchText(query).split(" ");
  function matches(...fields) {
    const text = searchText(fields.join(" "));
    return terms.every(term => text.includes(term));
  }
  const guides = resourceGuides.filter(guide =>
    matches(guide.title, guide.description, guide.searchTerms)
  ).map(guide => <GuideCard key={guide.path} guide={guide} />);
  const remote = !query && initialPosts ? initialPosts : result?.query === query ? result.posts : null;
  const posts = [
    ...blogs.filter(post => matches(post.title, post.excerpt, post.description)),
    ...additionalPosts(remote).sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0)),
  ];
  const firstImage = posts.find(post => post.artwork || post.coverImageUrl);
  const empty = !posts.length && !guides.length;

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
      <h1 className="sr-only" id="blogs-heading">Preparation Hub</h1>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={20} aria-hidden="true" />
          <input type="search" aria-label="Search blogs, guides and tools" placeholder="Search resources"
            value={search} onChange={event => setSearch(event.target.value)} />
        </div>
        <a className={styles.guideLink} href="#mba-transition-guide">
          MBA Transition <span>Guide <ArrowDown size={14} aria-hidden="true" /></span>
        </a>
      </div>
      {empty && !remote ? (
        <LoadingSkeleton kind="blogs" gridClass={styles.grid} count={3} label="Finding resources" />
      ) : empty ? (
        <p role="status">{result?.error
          ? "No matching resources. Some blogs couldn’t load." : "No resources match your search."}</p>
      ) : (
        <ul className={styles.grid} data-motion-grid="">
          {query && guides}
          {posts.map(post => (
            <BlogCard key={post.slug} post={post} priority={post === firstImage}
              saved={userId && saved.has(bookmarkKey(userId, post.slug))} />
          ))}
          {!query && guides}
        </ul>
      )}
    </section>
  );
}
