"use client";

import { useEffect, useState } from "react";
import { Bookmark, Share2 } from "lucide-react";
import { bookmarkKey } from "../../../lib/blogs";
import styles from "./Blog.module.css";

export default function BlogActions({ slug, title }) {
  const key = bookmarkKey(slug);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    function sync() {
      try { setSaved(!!localStorage.getItem(key)); } catch { setSaved(false); }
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

  function toggle() {
    try {
      if (saved) localStorage.removeItem(key);
      else localStorage.setItem(key, "1");
      setSaved(!saved);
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

  return <div className={styles.actions}>
    <span role="status">{message}</span>
    <button type="button" onClick={toggle} aria-pressed={saved}>
      <Bookmark size={17} fill={saved ? "currentColor" : "none"}/>{saved ? "Saved" : "Save"}
    </button>
    <button type="button" onClick={share}><Share2 size={17}/>Share</button>
  </div>;
}
