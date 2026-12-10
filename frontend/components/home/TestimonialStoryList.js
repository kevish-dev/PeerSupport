"use client";

import { Children, useId, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";
import styles from "./TestimonialStories.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export default function TestimonialStoryList({ header, tabs, children }) {
  const stage = useRef(null);
  const tabList = useRef(null);
  const stories = useRef(null);
  const scrollToStory = useRef(null);
  const currentIndex = useRef(0);
  const id = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  const count = tabs.length;
  const multiple = count > 1;

  function showStory(index) {
    if (index === currentIndex.current) return;
    const previous = stories.current.children[currentIndex.current];
    if (previous.contains(document.activeElement)) {
      tabList.current?.children[index]?.focus({ preventScroll: true });
    }
    currentIndex.current = index;
    setActiveIndex(index);
  }

  useGSAP(() => {
    if (!multiple) return;
    const media = gsap.matchMedia();

    media.add({
      animate: "(min-height: 600px) and (prefers-reduced-motion: no-preference)",
      stacked: "(max-width: 520px)",
    }, ({ conditions }) => {
      if (!conditions.animate) return;

      const pinned = stage.current;
      const panels = Array.from(stories.current.children);
      pinned.dataset.scroll = "";

      // Only pin the deck when the whole ticket fits on screen.
      if (pinned.offsetHeight > window.innerHeight - 48) {
        delete pinned.dataset.scroll;
        return;
      }

      const separation = conditions.stacked
        ? { body: { x: -6, y: -29, rotation: -2 }, stub: { x: 14, y: 51, rotation: 8 } }
        : { body: { x: -38, y: 10, rotation: -2 }, stub: { x: 61, y: 24, rotation: 9 } };
      const flex = conditions.stacked ? { y: 3, skewY: 1 } : { x: 3, skewX: -2 };
      const tearClosed = conditions.stacked ? "inset(0 100% 0 0)" : "inset(0 0 100% 0)";
      const joined = { x: 0, y: 0, rotation: 0, skewX: 0, skewY: 0, autoAlpha: 1, "--torn-edge": "0px" };
      const timeline = gsap.timeline({
        onUpdate: () => showStory(Math.min(count - 1, Math.floor(timeline.time() + 0.38))),
      });

      panels.forEach((panel, index) => {
        const body = panel.querySelector(`.${styles.ticketBody}`);
        const stub = panel.querySelector(`.${styles.stub}`);
        const tear = panel.querySelector(`.${styles.tear}`);
        const bodyApart = { ...separation.body, autoAlpha: 0, "--torn-edge": "6px" };
        const stubApart = { ...separation.stub, autoAlpha: 0, "--torn-edge": "6px" };

        if (index > 0) {
          timeline.fromTo(body, bodyApart, { ...joined, duration: 0.29, ease: "power2.out" }, index - 0.37);
          timeline.fromTo(stub, stubApart, { ...joined, duration: 0.29, ease: "back.out(1.35)" }, index - 0.31);
        }

        if (index < count - 1) {
          timeline.fromTo(tear, { clipPath: tearClosed, opacity: 1 }, {
            clipPath: "inset(0 0 0 0)", duration: 0.24, ease: "power2.in",
          }, index + 0.25);
          timeline.to(stub, { ...flex, duration: 0.18, ease: "power2.in" }, index + 0.32);
          timeline.to(tear, { opacity: 0, duration: 0.09 }, index + 0.48);
          timeline.to([body, stub], { "--torn-edge": "6px", duration: 0.08 }, index + 0.48);
          timeline.to(stub, { ...stubApart, skewX: 0, skewY: 0, duration: 0.22, ease: "power2.out" }, index + 0.49);
          timeline.to(body, { ...bodyApart, duration: 0.19, ease: "power2.inOut" }, index + 0.54);
        }
      });
      timeline.set(panels[count - 1], { opacity: 1 }, count - 0.65);

      const trigger = ScrollTrigger.create({
        animation: timeline,
        trigger: pinned,
        start: () => `top ${Math.max(24, (window.innerHeight - pinned.offsetHeight) / 2)}px`,
        end: () => `+=${Math.round(window.innerHeight * 0.72 * timeline.duration())}`,
        pin: true,
        scrub: 0.25,
      });

      scrollToStory.current = (index) => {
        const progress = index / timeline.duration();
        trigger.scroll(trigger.start + (trigger.end - trigger.start) * progress);
        ScrollTrigger.update();
        trigger.getTween()?.progress(1);
        timeline.time(index);
        showStory(index);
      };

      return () => {
        scrollToStory.current = null;
        delete pinned.dataset.scroll;
      };
    });

    return () => media.revert();
  }, { scope: stage, dependencies: [count], revertOnUpdate: true });

  function selectStory(index) {
    if (scrollToStory.current) scrollToStory.current(index);
    else showStory(index);
  }

  function handleTabKey(event, index) {
    let next;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        next = (index + count - 1) % count;
        break;
      case "ArrowRight":
      case "ArrowDown":
        next = (index + 1) % count;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = count - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    selectStory(next);
    tabList.current.children[next]?.focus({ preventScroll: true });
  }

  return (
    <div className={styles.stage} ref={stage}>
      {header}
      <div className={styles.deck} data-multiple={multiple ? "" : undefined}>
        {multiple && (
          <div className={styles.tabs} role="tablist" aria-label="Mentorship stories" ref={tabList}>
            {tabs.map(({ topic, authorName }, index) => (
              <button
                type="button"
                id={`${id}-tab-${index}`}
                role="tab"
                key={`${topic}-${index}`}
                className={styles.tab}
                aria-controls={`${id}-story-${index}`}
                aria-selected={index === activeIndex}
                tabIndex={index === activeIndex ? 0 : -1}
                onClick={() => selectStory(index)}
                onKeyDown={(event) => handleTabKey(event, index)}
              >
                <span>
                  <strong data-replay-public-copy="">{topic}</strong>
                  <span className={styles.tabAuthor} data-replay-private="">{authorName}</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}

        <div className={styles.stories} ref={stories}>
          {Children.map(children, (child, index) => (
            <div
              className={styles.story}
              id={`${id}-story-${index}`}
              role={multiple ? "tabpanel" : undefined}
              aria-labelledby={multiple ? `${id}-tab-${index}` : undefined}
              data-active={index === activeIndex ? "" : undefined}
              aria-hidden={index !== activeIndex ? true : undefined}
              inert={index !== activeIndex ? "" : undefined}
            >
              {child}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
