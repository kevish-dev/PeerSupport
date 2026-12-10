"use client";

import { useEffect, useRef } from "react";
import styles from "./TestimonialStories.module.css";

export default function TestimonialStoryList({ children }) {
  const list = useRef(null);

  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.dataset.visible = "";
        observer.unobserve(target);
      }
    });

    for (const story of list.current.children) observer.observe(story);
    return () => observer.disconnect();
  }, []);

  return <ul ref={list} className={styles.stories}>{children}</ul>;
}
