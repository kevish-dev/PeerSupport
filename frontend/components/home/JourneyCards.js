"use client";

import { useCallback, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import styles from "./JourneyCards.module.css";

gsap.registerPlugin(useGSAP);
const cards = [
  {
    title: "Explore",
    question: "Should I pursue an MBA? Which schools should I consider?",
    answer: "Mentors help you shortlist B-schools and plan your CAT preparation.",
  },
  {
    title: "Prepare",
    question: "How should I build my profile and approach entrance exams?",
    answer: "Get a personalized preparation plan for CAT and other MBA entrance exams, with practical tips from mentors.",
  },
  {
    title: "Apply",
    question: "How can I improve my résumé, essays, and applications?",
    answer: "Get a mentor’s review of your résumé and statement of purpose (SOP).",
  },
  {
    title: "Decide",
    question: "How should I approach interviews and selection rounds?",
    answer: "Practise in a mock interview with a mentor and get feedback on your answers.",
  },
  {
    title: "Experience",
    question: "What’s B-school life like?",
    answer: "Hear about classes, clubs, and campus life firsthand, and learn how mentors decided which B-school to attend.",
  },
];

const points = [[8, 62], [29, 29], [50, 84], [71, 38], [92, 59]];
const wave = "M80 62 C160 62 210 29 290 29 S420 84 500 84 S630 38 710 38 S840 59 920 59";
const lastStep = cards.length - 1;

export default function JourneyCards() {
  const section = useRef(null);
  const stage = useRef(null);
  const progressPath = useRef(null);
  const [active, setActive] = useState(0);
  const activeStep = useRef(0);

  const updateStep = useCallback((progress) => {
    progressPath.current?.setAttribute("stroke-dasharray", `${progress} 1`);
    const next = Math.round(progress * lastStep);
    if (activeStep.current !== next) {
      activeStep.current = next;
      setActive(next);
    }
  }, []);

  useGSAP(() => {
    const root = section.current;
    const content = stage.current;
    const media = window.matchMedia("(min-width: 850px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)");
    let frame = null;

    function readScroll() {
      frame = null;
      if (!root.hasAttribute("data-scroll")) return;
      const { top, height } = root.getBoundingClientRect();
      const distance = height - content.offsetHeight;
      if (distance > 0) updateStep(Math.min(1, Math.max(0, -top / distance)));
    }

    function scheduleScroll() {
      if (root.hasAttribute("data-scroll") && frame === null) frame = requestAnimationFrame(readScroll);
    }

    function configure() {
      const fits = media.matches && content.offsetHeight <= window.innerHeight;
      root.toggleAttribute("data-scroll", fits);
      if (fits) scheduleScroll();
      else updateStep(activeStep.current / lastStep);
    }

    const resize = new ResizeObserver(configure);
    resize.observe(content);
    window.addEventListener("resize", configure);
    window.addEventListener("scroll", scheduleScroll, { passive: true });
    media.addEventListener("change", configure);
    configure();

    return () => {
      resize.disconnect();
      window.removeEventListener("resize", configure);
      window.removeEventListener("scroll", scheduleScroll);
      media.removeEventListener("change", configure);
      if (frame !== null) cancelAnimationFrame(frame);
      root.removeAttribute("data-scroll");
    };
  }, { scope: section, dependencies: [updateStep] });

  function selectStep(index) {
    const progress = index / lastStep;
    const root = section.current;
    if (root.hasAttribute("data-scroll")) {
      const { top, height } = root.getBoundingClientRect();
      const distance = height - stage.current.offsetHeight;
      window.scrollTo({ top: window.scrollY + top + distance * progress, behavior: "instant" });
    }
    updateStep(progress);
  }

  return (
    <section id="how-it-works" ref={section} className={styles.journey} aria-labelledby="journey-heading" data-replay-public-copy="">
      <div ref={stage} className={styles.stage}>
        <h2 id="journey-heading">Aspirant MBA Journey</h2>
        <div className={styles.panels}>
          {cards.map(({ title, question, answer }, index) => (
            <article id={`journey-step-${index}`} className={styles.panel} key={title}
              data-active={active === index ? "" : undefined} aria-hidden={active !== index}>
              <h3>{title}</h3>
              <p className={styles.question}>{question}</p>
              <p>{answer}</p>
            </article>
          ))}
        </div>
        <div className={styles.track}>
          <svg viewBox="0 0 1000 120" aria-hidden="true" className={styles.wave}>
            <path className={styles.guide} d={wave} />
            <path ref={progressPath} className={styles.progress} d={wave} pathLength="1" strokeDasharray="0 1" />
          </svg>
          <ol className={styles.steps} aria-label="MBA journey steps">
            {cards.map(({ title }, index) => (
              <li key={title} style={{ "--step-x": points[index][0] + "%", "--step-y": points[index][1] / 1.2 + "%" }}>
                <button type="button" aria-controls={`journey-step-${index}`} aria-pressed={active === index}
                  data-reached={index <= active ? "" : undefined} onClick={() => selectStep(index)}>
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.stepName}>{title}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
