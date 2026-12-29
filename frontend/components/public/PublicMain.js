"use client";

import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

function reveal(elements, { y, duration, stagger = 0 }) {
  gsap.fromTo(elements, { y, opacity: 0.6 }, {
    y: 0, opacity: 1, duration, stagger, ease: "power2.out",
    clearProps: "transform,opacity",
  });
}

export default function PublicMain({ children, className }) {
  const main = useRef(null);

  // Cross-page section links opt out of Next's instant scroll. Once their
  // destination mounts, let the browser use the same motion as a local anchor.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target || !main.current?.contains(target)) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }, []);

  useGSAP(() => {
    const root = main.current;
    const media = gsap.matchMedia();

    media.add("screen and (prefers-reduced-motion: no-preference)", (_, contextSafe) => {
      const intro = root.querySelectorAll("h1, h1 + p");
      if (intro.length) reveal(intro, { y: 9, duration: 0.46, stagger: 0.07 });

      const cover = root.querySelector("[data-motion-cover]");
      if (cover) {
        gsap.fromTo(cover, { scale: 1.03 }, {
          scale: 1, duration: 1.1, ease: "power2.out", clearProps: "transform",
        });
      }

      // Observe the initial cards only. Searching and filtering should feel instant.
      const cards = root.querySelectorAll("[data-motion-grid] > :nth-child(-n+6)");
      let observer;
      if (cards.length && "IntersectionObserver" in window) {
        observer = new IntersectionObserver(contextSafe((entries) => {
          const visible = entries.filter(entry => entry.isIntersecting).map(entry => entry.target);
          visible.forEach(card => observer.unobserve(card));
          if (visible.length) reveal(visible, { y: 12, duration: 0.42, stagger: 0.045 });
        }));
        cards.forEach(card => observer.observe(card));
      }

      // Keep native disclosure behavior, including keyboard and screen reader support.
      const onToggle = contextSafe(({ target }) => {
        if (!target.matches("details[open]")) return;
        const answer = target.querySelector(":scope > summary + div");
        if (answer) reveal(answer, { y: -4, duration: 0.22 });
      });
      root.addEventListener("toggle", onToggle, true);
      return () => {
        observer?.disconnect();
        root.removeEventListener("toggle", onToggle, true);
      };
    });

    return () => media.revert();
  }, { scope: main });

  return <main ref={main} className={className}>{children}</main>;
}
