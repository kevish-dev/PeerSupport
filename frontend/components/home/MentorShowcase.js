"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import styles from "./MentorShowcase.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

function MentorPortrait({ name, portrait }) {
  const [failedUrl, setFailedUrl] = useState(null);
  return (
    <div className={styles.portraitFrame} aria-hidden="true">
      <div className={styles.portrait}>
        {portrait && portrait !== failedUrl ? (
          <img src={portrait} alt="" width={640} height={480} loading="lazy" decoding="async"
            onError={() => setFailedUrl(portrait)} />
        ) : (
          <span>{name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}</span>
        )}
      </div>
    </div>
  );
}

export default function MentorShowcase({ mentors }) {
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

        <ul className={styles.cards} ref={row} style={{ "--card-count": mentors.length }}>
          {mentors.map((mentor) => (
            <li className={styles.card} key={mentor.id} data-replay-private="">
              <MentorPortrait name={mentor.name} portrait={mentor.portrait} />
              <div className={styles.profile}>
                <div>
                  <h3><Link href={mentor.href}>{mentor.name}</Link></h3>
                  {mentor.college && <p className={styles.college}>{mentor.college}</p>}
                </div>
                {mentor.bio && <p className={styles.bio}>{mentor.bio}</p>}
                <div className={styles.cardFooter}>
                  {mentor.specialties.length > 0 && <ul className={styles.specialties} aria-label="Areas of expertise">
                    {mentor.specialties.slice(0, 2).map((specialty) => <li key={specialty}>{specialty}</li>)}
                  </ul>}
                  <div className={styles.cardStats}>
                    {mentor.rating && <span className={styles.rating}>
                      <Star size={13} aria-hidden="true" />
                      <span>{mentor.rating}<span className="sr-only"> out of 5</span></span>
                    </span>}
                    <span>{mentor.totalSessions} {mentor.totalSessions === 1 ? "session" : "sessions"}</span>
                    {mentor.startingPrice != null && <strong>From ₹{mentor.startingPrice}</strong>}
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
