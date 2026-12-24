"use client";

import styles from "./Blog.module.css";

export default function RecommendationStrip({ children }) {
  function revealFocusedCard(event) {
    // Browsers may leave a partially visible card clipped when tabbing along the row.
    if (event.target.matches("a:focus-visible")) {
      event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  return (
    <ul className={styles.strip} data-motion-grid="" onFocus={revealFocusedCard}>
      {children}
    </ul>
  );
}
