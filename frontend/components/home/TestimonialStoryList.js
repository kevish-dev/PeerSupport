"use client";

import { Children, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import styles from "./TestimonialStories.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export default function TestimonialStoryList({ children }) {
  const grid = useRef(null);
  const stories = Children.toArray(children);
  const count = Math.min(3, stories.length);
  const columns = Array.from({ length: count }, (_, index) => stories.filter((_, item) => item % count === index));

  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", () => {
      grid.current.querySelectorAll(`.${styles.card}`).forEach((card) => {
        if (card.getBoundingClientRect().top < window.innerHeight) return;
        gsap.fromTo(card, { y: 24, opacity: 0.64 }, {
          y: 0, opacity: 1, duration: 0.6, ease: "power2.out",
          scrollTrigger: { trigger: card, start: "top 94%", once: true },
        });
      });
    });

    media.add("(min-width: 760px) and (prefers-reduced-motion: no-preference)", () => {
      if (count < 2) return;
      gsap.fromTo(Array.from(grid.current.children),
        { y: (index) => index === 1 ? -54 : 36 + index * 7 },
        {
          y: (index) => index === 1 ? 54 : -36 - index * 7,
          ease: "none",
          scrollTrigger: { trigger: grid.current, start: "top bottom", end: "bottom top", scrub: 0.6 },
        });
    });
    return () => media.revert();
  }, { scope: grid, dependencies: [count], revertOnUpdate: true });

  return (
    <div ref={grid} className={styles.grid} data-motion={count > 1 ? "" : undefined}
      style={{ "--columns": count }}>
      {columns.map((column, index) => <div className={styles.column} key={index}>{column}</div>)}
    </div>
  );
}
