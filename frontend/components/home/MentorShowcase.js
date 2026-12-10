"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import styles from "./MentorShowcase.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const sampleMentors = [
  {
    name: "Ananya Rao",
    college: "IIM Bangalore",
    portrait: "/mentor-samples/ananya.webp",
    bio: "Helps aspirants shortlist B-schools and prepare for personal interviews.",
    specialties: ["College selection", "Mock interviews"],
    workExperience: "Product strategy",
    rating: "4.9",
    totalSessions: 24,
    startingPrice: 399,
  },
  {
    name: "Rohan Mehta",
    college: "IIM Calcutta",
    portrait: "/mentor-samples/rohan.webp",
    bio: "Works with aspirants to build a CAT study plan and review their mock scores.",
    specialties: ["CAT preparation", "Mock analysis"],
    workExperience: "Financial services",
    rating: "4.8",
    totalSessions: 18,
    startingPrice: 299,
  },
  {
    name: "Meera Shah",
    college: "FMS Delhi",
    portrait: "/mentor-samples/meera.webp",
    bio: "Reviews application essays and helps candidates make their experience clear on a résumé.",
    specialties: ["SOP review", "Résumé review"],
    workExperience: "Brand management",
    rating: "4.9",
    totalSessions: 16,
    startingPrice: 349,
  },
  {
    name: "Arjun Menon",
    college: "XLRI Jamshedpur",
    portrait: "/mentor-samples/arjun.webp",
    bio: "Practises interview answers with candidates and shares what campus life was like.",
    specialties: ["Interview preparation", "B-school life"],
    workExperience: "Consulting",
    rating: "4.7",
    totalSessions: 12,
    startingPrice: 299,
  },
];

export default function MentorShowcase() {
  const stage = useRef(null);
  const heading = useRef(null);
  const row = useRef(null);

  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add("(min-width: 980px) and (min-height: 720px) and (prefers-reduced-motion: no-preference)", () => {
      const stageElement = stage.current;
      const rowElement = row.current;
      const headingElement = heading.current;
      const cards = Array.from(rowElement.children);
      const middle = (cards.length - 1) / 2;

      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: stageElement,
          start: "top top",
          end: () => `+=${Math.round(stageElement.offsetHeight * 1.7)}`,
          pin: true,
          scrub: 0.35,
          invalidateOnRefresh: true,
        },
      });

      timeline.fromTo(cards, {
        // Start from a shared deck position measured against the final grid.
        x: (index, card) => (rowElement.clientWidth - card.offsetWidth) / 2 - card.offsetLeft + (index - middle) * 13,
        y: () => stageElement.offsetHeight * 0.72,
        rotation: (index) => (index - middle) * 7,
        scale: 0.82,
        autoAlpha: 0,
      }, {
        y: (index) => stageElement.offsetHeight * 0.33 - rowElement.offsetTop + (index - middle) * 6,
        autoAlpha: 1,
        ease: "power2.out",
        duration: 0.35,
        stagger: 0.07,
      }, 0);

      timeline.to(cards, {
        x: 0,
        y: 0,
        rotation: 0,
        scale: 1,
        ease: "power2.inOut",
        duration: 0.55,
        stagger: { each: 0.065, from: "center" },
      }, 0.6);

      timeline.fromTo(headingElement, {
        scale: 1.5,
        y: () => stageElement.offsetHeight * 0.24 - headingElement.offsetTop,
      }, {
        scale: 1,
        y: 0,
        ease: "power2.inOut",
        duration: 0.55,
      }, 0.6);
    });

    return () => media.revert();
  }, { scope: stage });

  return (
    <section className={styles.showcase} aria-labelledby="our-mentors-heading" data-replay-public-copy="">
      <div className={styles.stage} ref={stage}>
        <header className={styles.heading} ref={heading}>
          <h2 id="our-mentors-heading">Our Mentors</h2>
          <p>Sample profiles</p>
        </header>

        <ul className={styles.cards} ref={row}>
          {sampleMentors.map((mentor) => (
            <li className={styles.card} key={mentor.name}>
              <img
                className={styles.portrait}
                src={mentor.portrait}
                alt=""
                width={640}
                height={480}
                loading="lazy"
                decoding="async"
              />
              <div className={styles.profile}>
                <div>
                  <h3>{mentor.name}</h3>
                  <p className={styles.college}>{mentor.college}</p>
                </div>
                <p className={styles.bio}>{mentor.bio}</p>
                <ul className={styles.specialties} aria-label="Areas of expertise">
                  {mentor.specialties.map((specialty) => <li key={specialty}>{specialty}</li>)}
                </ul>
                <p className={styles.experience}>{mentor.workExperience}</p>
                <div className={styles.cardFooter}>
                  <span className={styles.rating}>
                    <Star size={13} aria-hidden="true" />
                    <span>{mentor.rating}<span className="sr-only"> out of 5</span></span>
                  </span>
                  <span>{mentor.totalSessions} sessions</span>
                  <strong>From ₹{mentor.startingPrice}</strong>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <Link className={styles.directory} href="/find-mentors">
          Browse mentor directory <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
