"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Share2 } from "lucide-react";
import { bookmarkKey } from "../../../lib/blogs";
import useAuthStore from "../../../store/useAuthStore";
import styles from "./Blog.module.css";

export default function BlogActions({ slug, title, inline = false }) {
  const router = useRouter();
  const userId = useAuthStore(state => state.user?.id);
  const fetchCurrentUser = useAuthStore(state => state.fetchCurrentUser);
  const key = userId ? bookmarkKey(userId, slug) : null;
  const [savedKey, setSavedKey] = useState(null);
  const [checking, setChecking] = useState(false);
  const saved = !!key && savedKey === key;
  const [message, setMessage] = useState("");
  const [visible, setVisible] = useState(false);
  const actions = useRef(null);

  useEffect(() => {
    if (inline) return;
    const controls = actions.current;
    const story = controls.closest("article")?.querySelector("#story");
    if (!story) return;

    // Only show the controls when their entire height falls inside the article body.
    function updateVisibility() {
      const bounds = story.getBoundingClientRect();
      const { top, bottom } = controls.getBoundingClientRect();
      setVisible(bounds.top <= top && bounds.bottom >= bottom);
    }
    const observer = new ResizeObserver(updateVisibility);
    observer.observe(story);
    observer.observe(controls);
    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
    };
  }, [inline]);

  useEffect(() => {
    function sync() {
      try { setSavedKey(key && localStorage.getItem(key) ? key : null); }
      catch { setSavedKey(null); }
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(""), 3000);
    return () => clearTimeout(timeout);
  }, [message]);

  async function toggle() {
    if (checking) return;
    const signIn = () => router.push(`/auth?mode=login&blog=${encodeURIComponent(slug)}`);
    if (!userId && useAuthStore.getState().hasCheckedSession) {
      signIn();
      return;
    }
    setChecking(true);
    // Recheck before writing in case the session expired or changed in another tab.
    const current = await fetchCurrentUser();
    setChecking(false);
    if (!current?.id) {
      signIn();
      return;
    }
    if (userId && userId !== current.id) {
      setMessage("Your account changed. Please try again.");
      return;
    }
    const currentKey = bookmarkKey(current.id, slug);
    try {
      if (saved) localStorage.removeItem(currentKey);
      else localStorage.setItem(currentKey, "1");
      setSavedKey(saved ? null : currentKey);
      setMessage(saved ? "Removed from saved blogs" : "Saved in this browser");
    } catch { setMessage("Allow browser storage to save blogs"); }
  }

  async function share() {
    const url = location.origin + location.pathname;
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; }
      catch (error) { if (error.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
    } catch { window.prompt("Copy blog link", url); }
  }

  return <div ref={actions} className={styles.actions} data-visible={inline || visible}>
    <span role="status" className="sr-only">{message}</span>
    <button type="button" onClick={toggle} disabled={checking} aria-pressed={saved}>
      <Bookmark size={17} fill={saved ? "currentColor" : "none"}/>{saved ? "Saved" : "Save"}
    </button>
    <button type="button" onClick={share}><Share2 size={17}/>{message === "Link copied" ? "Copied" : "Share"}</button>
  </div>;
}
