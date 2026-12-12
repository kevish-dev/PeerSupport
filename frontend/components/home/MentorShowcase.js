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
    rating: "4.8",
    totalSessions: 18,
    startingPrice: 299,
  },
  {
    name: "Meera Shah",
    college: "FMS Delhi",
    portrait: "/mentor-samples/meera.webp",
    bio: "Reviews application essays and helps candidates make their experience clear on a resume.",
    specialties: ["SOP review", "Resume review"],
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
    rating: "4.7",
    totalSessions: 12,
    startingPrice: 299,
  },
];

export default function MentorShowcase() {
  const stage = useRef(null);
  const row = useRef(null);

  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", () => {
      // Leave already-visible cards in place when a visitor returns to the section.
      const cards = Array.from(row.current.children)
        .filter((card) => card.getBoundingClientRect().top >= window.innerHeight);

      cards.forEach((card, index) => {
        const portrait = card.querySelector(`.${styles.portrait}`);
        const profile = card.querySelector(`.${styles.profile}`);
        const offset = index * 0.055;

        const reveal = gsap.timeline({
          defaults: { ease: "power2.out" },
          scrollTrigger: { trigger: card, start: "top 92%", once: true },
        });

        reveal.fromTo(card, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35 }, offset);
        reveal.fromTo(portrait, { clipPath: "inset(0 0 100% 0)", scale: 1.05 }, {
          clipPath: "inset(0 0 0% 0)", scale: 1, duration: 0.52,
        }, offset + 0.04);
        reveal.fromTo(profile, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.32 }, offset + 0.18);
      });
    });

    return () => media.revert();
  }, { scope: stage });

  return (
    <section className={styles.showcase} aria-labelledby="our-mentors-heading" data-replay-public-copy="">
      <div className={styles.stage} ref={stage}>
        <header className={styles.heading}>
          <h2 id="our-mentors-heading">Our Mentors</h2>
          <p>MBA mentorship from people who’ve been there.</p>
        </header>

        <ul className={styles.profileGuide} aria-label="How to compare mentor profiles">
          <li>B-School Insight</li>
          <li>Mentor Expertise</li>
          <li>Session Details</li>
        </ul>

        <ul className={styles.cards} ref={row}>
          {sampleMentors.map((mentor) => (
            <li className={styles.card} key={mentor.name}>
              <div className={styles.portraitFrame}>
                <img
                  className={styles.portrait}
                  src={mentor.portrait}
                  alt=""
                  width={640}
                  height={480}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className={styles.profile}>
                <div>
                  <h3>{mentor.name}</h3>
                  <p className={styles.college}>{mentor.college}</p>
                </div>
                <p className={styles.bio}>{mentor.bio}</p>
                <div className={styles.cardFooter}>
                  <ul className={styles.specialties} aria-label="Areas of expertise">
                    {mentor.specialties.slice(0, 2).map((specialty) => <li key={specialty}>{specialty}</li>)}
                  </ul>
                  <div className={styles.cardStats}>
                    <span className={styles.rating}>
                      <Star size={13} aria-hidden="true" />
                      <span>{mentor.rating}<span className="sr-only"> out of 5</span></span>
                    </span>
                    <span>{mentor.totalSessions} sessions</span>
                    <strong>From ₹{mentor.startingPrice}</strong>
                  </div>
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
