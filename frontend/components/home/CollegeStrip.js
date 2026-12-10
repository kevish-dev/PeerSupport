"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import styles from "./CollegeStrip.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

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
      const hover = window.matchMedia("(any-hover: hover)");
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
        if (touching.current || scroller.matches(":focus-visible") || (hover.matches && scroller.matches(":hover"))) {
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

        const seconds = Math.min(elapsedMs / 1000, 0.05);
        momentum += (scrollBoost - momentum) * (1 - Math.exp(-seconds * 12));
        scrollBoost *= Math.exp(-seconds * 4);
        position = gsap.utils.wrap(0, cycleWidth, position + (38 + momentum) * seconds);
        scroller.scrollLeft = position;
        lastScrollLeft = scroller.scrollLeft;
      }

      const trigger = ScrollTrigger.create({
        trigger: scroller,
        start: "top bottom",
        end: "bottom top",
        onToggle({ isActive }) {
          if (isActive) {
            gsap.ticker.add(tick);
          } else {
            gsap.ticker.remove(tick);
            scrollBoost = 0;
            momentum = 0;
          }
        },
        onUpdate(self) {
          if (self.isActive) {
            scrollBoost = Math.min(220, Math.abs(self.getVelocity()) * 0.12);
          }
        },
      });
      if (trigger.isActive) gsap.ticker.add(tick);

      return () => {
        gsap.ticker.remove(tick);
        resize.disconnect();
        trigger.kill();
      };
    });

    return () => media.revert();
  }, { scope: viewport });

  return (
    <section className={styles.strip} aria-labelledby="college-strip-heading" data-replay-public-copy="">
      <header className={styles.header}>
        <h2 id="college-strip-heading">B-schools</h2>
      </header>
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
