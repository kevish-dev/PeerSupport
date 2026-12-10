"use client";

import { Fragment, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import HeadingReveal from "./HeadingReveal";
import styles from "./JourneyCards.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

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

export default function JourneyCards() {
  const stack = useRef(null);

  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add("(min-width: 768px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)", () => {
      const panels = gsap.utils.toArray("[data-journey-panel]", stack.current);
      const markers = gsap.utils.toArray("[data-journey-marker]", stack.current);

      // The markers stay in the document flow while the cards stick.
      panels.slice(0, -1).forEach((panel, index) => {
        gsap.to(panel, {
          scale: 0.92,
          ease: "none",
          scrollTrigger: {
            trigger: markers[index + 1],
            start: "top bottom",
            end: () => `top ${getComputedStyle(panel.parentElement).top}`,
            scrub: true,
          },
        });
      });
    });

    return () => media.revert();
  }, { scope: stack });

  return (
    <section id="how-it-works" className={styles.journey} aria-labelledby="journey-heading" data-replay-public-copy="">
      <h2 id="journey-heading" className="sr-only">How PeerSupport helps through the MBA journey</h2>
      <div ref={stack} className={styles.stack}>
        {cards.map(({ title, question, answer }) => (
          <Fragment key={title}>
            <div data-journey-marker aria-hidden="true" />
            <article className={styles.card}>
              <div className={styles.panel} data-journey-panel>
                <h3><HeadingReveal>{title}</HeadingReveal></h3>
                <div className={styles.details}>
                  <div>
                    <p className={styles.label}>Your question</p>
                    <p className={styles.question}>{question}</p>
                  </div>
                  <div>
                    <p className={styles.label}>How a mentor can help</p>
                    <p className={styles.answer}>{answer}</p>
                  </div>
                </div>
              </div>
            </article>
          </Fragment>
        ))}
      </div>
    </section>
  );
}
