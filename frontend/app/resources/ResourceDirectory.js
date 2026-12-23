"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { blogs, bookmarkKey } from "../../lib/blogs";
import { resourcePath } from "../../lib/seo";
import { contentApi, resolveUploadUrl } from "../../lib/api";
import { formatDate } from "../../components/ui/kit";
import { OnboardingField as Field } from "../../components/onboarding/OnboardingFlow";
import workspace from "../../components/shared/Workspace.module.css";
import styles from "../../components/public/Public.module.css";

export default function ResourceDirectory({ initialPosts, initialTags }) {
  const [remote, setPosts] = useState(initialPosts || []);
  const [remoteTags, setTags] = useState(initialTags || []);
  const [activeTag, setActiveTag] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(!initialPosts);
  const [savedOnly, setSavedOnly] = useState(false);
  const [saved, setSaved] = useState([]);
  const tags = [...new Set([...blogs.flatMap(post => post.tags), ...remoteTags])];
  const query = search.trim().toLowerCase();
  const posts = [
    ...blogs.filter(post => (!activeTag || post.tags.includes(activeTag)) &&
      [post.title, post.excerpt, ...post.tags].join(" ").toLowerCase().includes(query)),
    ...remote.filter(post => !blogs.some(blog => blog.slug === post.slug)),
  ].filter(post => !savedOnly || saved.includes(post.slug));

  useEffect(() => {
    function refresh() {
      try {
        const prefix = bookmarkKey("");
        setSaved(Object.keys(localStorage).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)));
      } catch { setSaved([]); }
    }
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (initialTags) return;
    contentApi
      .listTags()
      .then((res) => setTags(res.data?.tags || []))
      .catch(() => setTags([]));
  }, [initialTags]);

  const load = useCallback(async (signal) => {
    setPosts([]);
    setLoading(true);
    try {
      const res = await contentApi.listPosts({
        tag: activeTag || undefined,
        search: search.trim() || undefined,
        limit: 24,
      }, { signal });
      if (!signal.aborted) {
        setPosts(res.data?.posts || []);
        setLoadError(false);
      }
    } catch {
      if (!signal.aborted) setLoadError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [activeTag, search]);

  useEffect(() => {
    if (initialPosts && !activeTag && !search.trim()) {
      setPosts(initialPosts);
      setLoading(false);
      setLoadError(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => load(controller.signal), 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load, initialPosts, activeTag, search]);

  return (
    <section className={workspace.stack} aria-labelledby="resource-library">
      <div className="flex items-center justify-between gap-3">
        <h2 className={workspace.sectionTitle} id="resource-library">Blogs</h2>
        <button type="button" className={savedOnly ? workspace.primary : workspace.secondary}
          aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}>Saved blogs</button>
      </div>
      <div className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
        <Field label="Search blogs" type="search" value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by topic, school, or interview question" />
        {tags.length > 0 && (
          <div className={workspace.switcher} role="group" aria-label="Blog topics">
            <button type="button" aria-pressed={!activeTag} onClick={() => setActiveTag("")}>All topics</button>
            {tags.map((tag) => (
              <button type="button" key={tag} aria-pressed={activeTag === tag} onClick={() => setActiveTag(tag)}>{tag}</button>
            ))}
          </div>
        )}
      </div>

      {!posts.length ? (
        <p role="status">{loading ? "Finding blogs…" : savedOnly && !saved.length
          ? "Use Save on a blog to keep it in this browser."
          : loadError ? "No matching local blogs. Other blogs couldn’t load." : "No blogs match those filters."}</p>
      ) : (
        <ul className={styles.cards}>
          {posts.map((post) => (
            <li key={post.id} className={`${workspace.panel} ${styles.resourceCard}`}>
              <Link href={resourcePath(post.slug)} className="group flex h-full flex-col">
                {(post.artwork || post.coverImageUrl) && <img src={post.artwork || resolveUploadUrl(post.coverImageUrl)} loading="lazy" decoding="async" alt="" />}
                <div className={`${workspace.panelPadding} flex flex-1 flex-col gap-2`}>
                  {post.tags?.[0] && <div><span className={workspace.badge}>{post.tags[0]}</span></div>}
                  <h3 className="flex items-start justify-between gap-2 font-bold">
                    <span>{post.title}</span><ArrowUpRight size={16} aria-hidden="true" className="shrink-0 text-[var(--accent)]" />
                  </h3>
                  {post.excerpt && <p className={`text-sm ${workspace.muted}`}>{post.excerpt}</p>}
                  <div className={`mt-auto flex flex-wrap items-center gap-2 pt-1 text-xs ${workspace.muted}`}>
                    {Number(post.readingMinutes) > 0 && <span className="inline-flex items-center gap-1">
                      <Clock size={13} aria-hidden="true" /> {post.readingMinutes} min read
                    </span>}
                    {post.publishedAt && <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
