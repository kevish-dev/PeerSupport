"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { resourcePath } from "../../lib/seo";
import { contentApi, resolveUploadUrl } from "../../lib/api";
import { formatDate } from "../../components/ui/kit";
import { OnboardingField as Field } from "../../components/onboarding/OnboardingFlow";
import workspace from "../../components/shared/Workspace.module.css";
import styles from "../../components/public/Public.module.css";

export default function ResourceDirectory({ initialPosts, initialTags }) {
  const [posts, setPosts] = useState(initialPosts || []);
  const [tags, setTags] = useState(initialTags || []);
  const [activeTag, setActiveTag] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(!initialPosts);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (initialTags) return;
    contentApi
      .listTags()
      .then((res) => setTags(res.data?.tags || []))
      .catch(() => setTags([]));
  }, [initialTags]);

  const load = useCallback(async (signal) => {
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
      <h2 className={workspace.sectionTitle} id="resource-library">Article library</h2>
      <div className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
        <Field label="Search articles" type="search" value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by topic, school, or interview question" />
        {tags.length > 0 && (
          <div className={workspace.switcher} role="group" aria-label="Article topics">
            <button type="button" aria-pressed={!activeTag} onClick={() => setActiveTag("")}>All topics</button>
            {tags.map((tag) => (
              <button type="button" key={tag} aria-pressed={activeTag === tag} onClick={() => setActiveTag(tag)}>{tag}</button>
            ))}
          </div>
        )}
      </div>

      {loading ? <p role="status">Finding articles…</p> : loadError ? (
        <p role="alert">We couldn’t load articles right now.</p>
      ) : !posts.length ? (
        <div className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
          <p role="status">{search || activeTag ? "No articles match those filters." : "No articles are available yet."}</p>
          {(search || activeTag) && <div><button type="button" className={workspace.secondary} onClick={() => { setSearch(""); setActiveTag(""); }}>Clear filters</button></div>}
        </div>
      ) : (
        <ul className={styles.cards}>
          {posts.map((post) => (
            <li key={post.id} className={`${workspace.panel} ${styles.resourceCard}`}>
              <Link href={resourcePath(post.slug)} className="group flex h-full flex-col">
                {post.coverImageUrl && <img src={resolveUploadUrl(post.coverImageUrl)} loading="lazy" decoding="async" alt="" />}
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
