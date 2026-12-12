"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Compass, GraduationCap, ListChecks, MessageSquare, NotebookPen } from "lucide-react";
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "motion/react";
import HeadingReveal from "./HeadingReveal";
import styles from "./JourneyCards.module.css";

const cards = [
  {
    title: "Explore",
    icon: Compass,
    question: "Should I pursue an MBA? Which schools should I consider?",
    answer: "Mentors help you shortlist B-schools and plan your CAT preparation.",
  },
  {
    title: "Prepare",
    icon: ListChecks,
    question: "How should I build my profile and approach entrance exams?",
    answer: "Get a personalized preparation plan for CAT and other MBA entrance exams, with practical tips from mentors.",
  },
  {
    title: "Apply",
    icon: NotebookPen,
    question: "How can I improve my resume, essays, and applications?",
    answer: "Get a mentor’s review of your resume and statement of purpose (SOP).",
  },
  {
    title: "Decide",
    icon: MessageSquare,
    question: "How should I approach interviews and selection rounds?",
    answer: "Practise in a mock interview with a mentor and get feedback on your answers.",
  },
  {
    title: "Experience",
    icon: GraduationCap,
    question: "What’s B-school life like?",
    answer: "Hear about classes, clubs, and campus life firsthand, and learn how mentors decided which B-school to attend.",
  },
];

const points = [[80, 62], [290, 29], [500, 84], [710, 38], [920, 59]];
const stepPositions = points.map(([x, y]) => ({ "--step-x": `${x / 10}%`, "--step-y": `${y / 1.2}%` }));
const wave = "M80 62 C160 62 210 29 290 29 S420 84 500 84 S630 38 710 38 S840 59 920 59";
const lastStep = cards.length - 1;
const defaultStops = cards.map((_, index) => index / lastStep);

function measureStops(path, length) {
  // Every segment moves right, so each milestone's x coordinate maps to one point on the wave.
  return points.map(([x], index) => {
    if (index === 0 || index === lastStep) return defaultStops[index];

    let lower = 0;
    let upper = length;
    for (let sample = 0; sample < 14; sample++) {
      const middle = (lower + upper) / 2;
      if (path.getPointAtLength(middle).x < x) lower = middle;
      else upper = middle;
    }
    return (lower + upper) / (2 * length);
  });
}

export default function JourneyCards() {
  const section = useRef(null);
  const stage = useRef(null);
  const route = useRef(null);
  const reveal = useRef(null);
  const tip = useRef(null);
  const routeLength = useRef(0);
  const stops = useRef(defaultStops);
  const revealId = useId();
  const { scrollY } = useScroll();
  const progress = useMotionValue(0);
  const easedProgress = useSpring(progress, { stiffness: 145, damping: 21, mass: 0.65 });
  const reducedMotion = useReducedMotion();
  const drawnProgress = reducedMotion ? progress : easedProgress;
  const [active, setActive] = useState(0);

  const drawWave = useCallback((value) => {
    if (!routeLength.current) return;
    const distance = Math.min(1, Math.max(0, value)) * routeLength.current;
    const point = route.current.getPointAtLength(distance);
    // The wave moves left to right. One SVG coordinate sets both the reveal and its tip.
    reveal.current.setAttribute("width", point.x);
    tip.current.setAttribute("cx", point.x);
    tip.current.setAttribute("cy", point.y);
  }, []);

  useMotionValueEvent(drawnProgress, "change", drawWave);

  useMotionValueEvent(progress, "change", (value) => {
    const positions = stops.current;
    const next = positions.findIndex((stop, index) => index === lastStep || value < (stop + positions[index + 1]) / 2);
    setActive(next);
  });

  useEffect(() => {
    const root = section.current;
    const content = stage.current;
    const media = window.matchMedia("(min-width: 850px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)");

    function update() {
      if (!root.hasAttribute("data-scroll")) return;
      const { top, height } = root.getBoundingClientRect();
      const distance = height - content.offsetHeight;
      if (distance > 0) progress.set(Math.min(1, Math.max(0, -top / distance)));
    }

    function configure() {
      if (!routeLength.current && window.innerWidth >= 850) {
        routeLength.current = route.current.getTotalLength();
        if (routeLength.current) {
          stops.current = measureStops(route.current, routeLength.current);
          drawWave(drawnProgress.get());
        }
      }
      const fits = media.matches && content.offsetHeight <= window.innerHeight;
      root.toggleAttribute("data-scroll", fits);
      update();
    }

    const unsubscribe = scrollY.on("change", update);
    const observer = new ResizeObserver(configure);
    observer.observe(content);
    window.addEventListener("resize", configure);
    media.addEventListener("change", configure);
    configure();

    return () => {
      unsubscribe();
      observer.disconnect();
      window.removeEventListener("resize", configure);
      media.removeEventListener("change", configure);
      root.removeAttribute("data-scroll");
    };
  }, [drawWave, drawnProgress, progress, scrollY]);

  function selectStep(index) {
    const value = stops.current[index];
    const root = section.current;
    if (root.hasAttribute("data-scroll")) {
      const { top, height } = root.getBoundingClientRect();
      const distance = height - stage.current.offsetHeight;
      window.scrollTo({ top: window.scrollY + top + distance * value, behavior: "instant" });
    }
    progress.set(value);
    setActive(index);
  }

  return (
    <section id="how-it-works" ref={section} className={styles.journey} aria-labelledby="journey-heading" data-replay-public-copy="">
      <div ref={stage} className={styles.stage}>
        <h2 id="journey-heading"><HeadingReveal>Aspirant MBA Journey</HeadingReveal></h2>

        <div className={styles.desktop}>
          <div className={styles.panels}>
            {cards.map(({ title, icon: Icon, question, answer }, index) => (
              <motion.article id={`journey-step-${index}`} className={styles.callout} key={title} style={stepPositions[index]}
                data-active={active === index ? "" : undefined} aria-hidden={active !== index}
                initial={false}
                animate={{ opacity: active === index ? 1 : 0, y: active === index || reducedMotion ? 0 : 8 }}
                transition={{ duration: reducedMotion ? 0 : 0.32, ease: "easeOut" }}>
                <div className={styles.panel}>
                  <span className={styles.stepIcon} aria-hidden="true"><Icon size={20} strokeWidth={1.7} /></span>
                  <div className={styles.panelCopy}>
                    <h3>{title}</h3>
                    <p className={styles.question}>{question}</p>
                    <p>{answer}</p>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
          <div className={styles.track}>
            <svg viewBox="0 0 1000 120" aria-hidden="true" className={styles.wave}>
              <defs>
                <clipPath id={revealId}>
                  <rect ref={reveal} width={points[0][0]} height="120" />
                </clipPath>
              </defs>
              <path ref={route} className={styles.guide} d={wave} />
              <path className={styles.progress} d={wave} clipPath={`url(#${revealId})`} />
              <circle ref={tip} className={styles.tip} cx={points[0][0]} cy={points[0][1]} r="4.5" />
            </svg>
            <ol className={styles.steps} aria-label="MBA journey steps">
              {cards.map(({ title }, index) => (
                <li key={title} style={stepPositions[index]}>
                  <button type="button" aria-controls={`journey-step-${index}`} aria-pressed={active === index}
                    data-reached={index <= active ? "" : undefined} onClick={() => selectStep(index)}>
                    <span className={styles.dot} aria-hidden="true" />
                    <span className={styles.stepName}>{title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div className={styles.counter} aria-hidden="true">
            <span>{active + 1} / {cards.length} steps</span>
            <span className={styles.stepMeter}>
              {cards.map(({ title }, index) => <i key={title} data-reached={index <= active ? "" : undefined} />)}
            </span>
          </div>
        </div>

        <ol className={styles.mobileSteps} aria-label="MBA journey steps">
          {cards.map(({ title, question, answer }, index) => (
            <li key={title}>
              <button type="button" aria-expanded={active === index} aria-controls={`journey-mobile-${index}`}
                onClick={() => selectStep(index)}>
                <span className={styles.dot} aria-hidden="true" /> {title}
                <ChevronDown className={styles.chevron} size={16} aria-hidden="true" />
              </button>
              <div id={`journey-mobile-${index}`} className={styles.mobileDetail}
                data-open={active === index ? "" : undefined} aria-hidden={active !== index}>
                <div>
                  <div className={styles.mobilePanel}>
                    <p className={styles.question}>{question}</p>
                    <p>{answer}</p>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
