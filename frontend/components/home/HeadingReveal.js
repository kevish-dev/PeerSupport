"use client";

import { useEffect, useRef } from "react";
import styles from "./HeadingReveal.module.css";

let observer;

export default function HeadingReveal({ children, immediate = false, delay = 0 }) {
  const text = useRef(null);

  useEffect(() => {
    if (immediate || typeof IntersectionObserver === "undefined") return;

    const element = text.current;
    observer ??= new IntersectionObserver((entries, revealObserver) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.headingRevealed = "";
        revealObserver.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -24px" });

    observer.observe(element);
    return () => observer.unobserve(element);
  }, [immediate]);

  return (
    <span
      ref={text}
      className={styles.text}
      data-heading-revealed={immediate ? "" : undefined}
      style={delay ? { "--heading-reveal-delay": `${delay}ms` } : undefined}
    >
      {children}
    </span>
  );
}
