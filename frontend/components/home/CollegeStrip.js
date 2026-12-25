"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import styles from "./CollegeStrip.module.css";

gsap.registerPlugin(useGSAP);

const colleges = [
  "IIM Ahmedabad",
  "IIM Bangalore",
  "IIM Calcutta",
  "IIM Lucknow",
  "IIM Kozhikode",
  "IIM Indore",
  "XLRI Jamshedpur",
  "FMS Delhi",
  "ISB Hyderabad",
  "SPJIMR Mumbai",
  "MDI Gurgaon",
  "JBIMS Mumbai",
  "IMT Ghaziabad",
];

function CollegeNames() {
  return colleges.map((college) => <li key={college}>{college}</li>);
}

export default function CollegeStrip() {
  const viewport = useRef(null);
  const list = useRef(null);
  const touching = useRef(false);

  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", () => {
      const scroller = viewport.current;
      let inView = false;
      let lastScrollY = window.scrollY;
      let cycleWidth = list.current.offsetWidth;
      let position = scroller.scrollLeft;
      let lastScrollLeft = position;
      let scrollBoost = 0;
      let momentum = 0;

      const resize = new ResizeObserver(() => {
        cycleWidth = list.current.offsetWidth;
      });
      resize.observe(list.current);

      function tick(_time, elapsedMs) {
        const scrollY = window.scrollY;
        const distance = Math.abs(scrollY - lastScrollY);
        lastScrollY = scrollY;
        if (touching.current || scroller.matches(":focus-visible")) {
          scrollBoost = 0;
          momentum = 0;
          return;
        }
        if (!cycleWidth) return;

        // Let a native swipe or trackpad gesture finish before resuming autoplay.
        if (scroller.scrollLeft !== lastScrollLeft) {
          position = scroller.scrollLeft;
          lastScrollLeft = position;
          return;
        }

        if (distance && elapsedMs > 0) {
          scrollBoost = Math.min(220, (distance / elapsedMs) * 120);
        }
        const seconds = Math.min(elapsedMs / 1000, 0.05);
        momentum += (scrollBoost - momentum) * (1 - Math.exp(-seconds * 12));
        scrollBoost *= Math.exp(-seconds * 4);
        position = gsap.utils.wrap(0, cycleWidth, position + (38 + momentum) * seconds);
        scroller.scrollLeft = position;
        lastScrollLeft = scroller.scrollLeft;
      }

      function syncPlayback() {
        if (inView && !document.hidden) {
          lastScrollY = window.scrollY;
          gsap.ticker.add(tick);
        } else {
          gsap.ticker.remove(tick);
          touching.current = false;
          scrollBoost = 0;
          momentum = 0;
        }
      }

      // The journey above can change height after mount without a window resize.
      const visibility = new IntersectionObserver((entries) => {
        inView = entries[entries.length - 1].isIntersecting;
        syncPlayback();
      });
      visibility.observe(scroller);
      document.addEventListener("visibilitychange", syncPlayback);

      return () => {
        document.removeEventListener("visibilitychange", syncPlayback);
        visibility.disconnect();
        gsap.ticker.remove(tick);
        resize.disconnect();
      };
    });

    return () => media.revert();
  }, { scope: viewport });

  return (
    <section className={styles.strip} aria-label="B-schools" data-replay-public-copy="">
      <div
        className={styles.viewport}
        ref={viewport}
        role="group"
        aria-label="College names"
        tabIndex={0}
        onTouchStart={() => { touching.current = true; }}
        onTouchEnd={(event) => { touching.current = event.touches.length > 0; }}
        onTouchCancel={(event) => { touching.current = event.touches.length > 0; }}
      >
        <div className={styles.track}>
          <ul ref={list} className={styles.list}>
            <CollegeNames />
          </ul>
          <ul aria-hidden="true" className={`${styles.list} ${styles.copy}`}>
            <CollegeNames />
          </ul>
        </div>
      </div>
    </section>
  );
}
