"use client";

import { Children, useEffect, useRef, useState } from "react";
import styles from "./TestimonialStories.module.css";

export default function TestimonialStoryList({ children, copies }) {
  const grid = useRef(null);
  const [layout, setLayout] = useState({ columns: 3, moving: false });
  const [repeats, setRepeats] = useState(0);
  const stories = Children.toArray(children);
  const repeatedStories = Children.toArray(copies);
  const count = Math.min(layout.columns, stories.length);
  const moving = layout.moving && stories.length >= 2 * count;
  const columns = Array.from({ length: count }, (_, index) => ({
    stories: stories.filter((_, item) => item % count === index),
    copies: repeatedStories.filter((_, item) => item % count === index),
  }));

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 760px)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setLayout({ columns: wide.matches ? 3 : 1, moving: !reducedMotion.matches });
    update();
    wide.addEventListener("change", update);
    reducedMotion.addEventListener("change", update);
    return () => {
      wide.removeEventListener("change", update);
      reducedMotion.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (!moving || !count) return;

    const viewport = grid.current;
    const lanes = Array.from(viewport.querySelectorAll(`.${styles.column}`), (column, index) => {
      const track = column.firstElementChild;
      return {
        track,
        column,
        group: track.firstElementChild,
        height: 0,
        viewportHeight: 0,
        repeats: 0,
        offset: 0,
        speed: 0,
        baseSpeed: [25, 32, 28][index],
        hovered: false,
      };
    });

    const measure = () => {
      let needed = 0;
      lanes.forEach((lane, index) => {
        const height = lane.group.getBoundingClientRect().height;
        if (!height) return;
        lane.offset = lane.height
          ? lane.offset / lane.height * height
          : index * 0.27 * height;
        lane.height = height;
        lane.viewportHeight = lane.column.clientHeight;
        lane.repeats = Math.ceil(lane.viewportHeight / height);
        needed = Math.max(needed, lane.repeats);
      });
      setRepeats(needed);
    };
    const resize = new ResizeObserver(measure);
    lanes.forEach(({ column, group }) => {
      resize.observe(column);
      resize.observe(group);
    });
    measure();

    let frame = 0;
    let lastTime = 0;
    let lastScroll = window.scrollY;
    let boost = 0;

    const animate = (now) => {
      const seconds = Math.min((now - (lastTime || now)) / 1000, 0.05);
      lastTime = now;
      const scroll = window.scrollY;
      const velocity = Math.abs(scroll - lastScroll) / Math.max(seconds, 1 / 120);
      lastScroll = scroll;
      const targetBoost = Math.min(velocity * 0.08, 110);
      boost += (targetBoost - boost) * (1 - Math.exp(-seconds * (targetBoost > boost ? 18 : 3.5)));

      const focus = document.activeElement;
      lanes.forEach((lane) => {
        if (!lane.height || lane.track.children.length <= lane.repeats) return;

        if (lane.group.contains(focus) && focus.matches(":focus-visible")) {
          const relativeTop = focus.getBoundingClientRect().top - lane.group.getBoundingClientRect().top;
          lane.offset = Math.max(0, Math.min(lane.height - 1, relativeTop - lane.viewportHeight / 2));
          lane.speed = 0;
        } else {
          const targetSpeed = (lane.baseSpeed + boost) * (lane.hovered ? 0.24 : 1);
          lane.speed += (targetSpeed - lane.speed) * (1 - Math.exp(-seconds * 7));
          lane.offset = (lane.offset + lane.speed * seconds) % lane.height;
        }

        lane.track.style.transform = `translate3d(0, ${-lane.offset}px, 0)`;
      });

      frame = requestAnimationFrame(animate);
    };

    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry.isIntersecting) return;
      lastTime = 0;
      lastScroll = window.scrollY;
      boost = 0;
      frame = requestAnimationFrame(animate);
    });
    visibility.observe(viewport);

    const removeListeners = lanes.map((lane) => {
      const enter = (event) => { lane.hovered = event.pointerType !== "touch"; };
      const leave = () => { lane.hovered = false; };
      lane.column.addEventListener("pointerenter", enter);
      lane.column.addEventListener("pointerleave", leave);
      return () => {
        lane.column.removeEventListener("pointerenter", enter);
        lane.column.removeEventListener("pointerleave", leave);
        lane.track.style.removeProperty("transform");
      };
    });

    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      resize.disconnect();
      removeListeners.forEach((remove) => remove());
    };
  }, [count, moving]);

  return (
    <div ref={grid} className={styles.grid} data-motion={moving ? "" : undefined}
      style={{ "--columns": count }}>
      {columns.map((column, index) => (
        <div className={styles.column} key={index}>
          <div className={styles.track}>
            <div className={styles.group}>{column.stories}</div>
            {moving && Array.from({ length: repeats }, (_, repeat) => (
              <div className={styles.group} key={repeat} aria-hidden="true">{column.copies}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
