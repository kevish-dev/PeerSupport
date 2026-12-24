import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import HeadingReveal from "./HeadingReveal";
import styles from "./OurServices.module.css";

const services = [
  {
    title: "1:1 Mentorship",
    description: "Bring your latest mock scores and build a study plan around the topics you find hardest.",
    illustration: Conversation,
    tone: "lilac",
  },
  {
    title: "SOP & Resume Review",
    description: "Get feedback on your drafts and show how your experience connects to your MBA goals.",
    specialization: "Resume Review",
    illustration: Review,
    tone: "honey",
  },
  {
    title: "B-School Experience & College Selection",
    description: "Compare courses, placements and everyday campus life with someone who’s been there.",
    specialization: "College Selection",
    illustration: Campus,
    tone: "rose",
  },
  {
    title: "Mock Interview",
    description: "Practise answering follow-up questions and get specific feedback on your answers and delivery.",
    specialization: "Mock Interviews",
    illustration: Interview,
    tone: "lilac",
  },
];

export default function OurServices() {
  return (
    <section id="services" className={styles.section} aria-labelledby="services-heading" data-replay-public-copy="">
      <header className={styles.header}>
        <h2 id="services-heading"><HeadingReveal>Our Services</HeadingReveal></h2>
        <Link href="/about">About PeerSupport <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </header>
      <ul className={styles.list}>
        {services.map(({ title, description, specialization, illustration: Illustration, tone }) => (
          <li key={title}>
            <Link className={styles.service} href={specialization ? { pathname: "/find-mentors", query: { specialization } } : "/find-mentors"}>
              <div className={styles.art} data-tone={tone} aria-hidden="true">
                <svg viewBox="0 0 240 150" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
                  <ellipse cx="120" cy="131" rx="72" ry="5" fill="currentColor" opacity=".09" stroke="none" />
                  <Illustration />
                </svg>
              </div>
              <h3>{title}<ArrowUpRight size={20} aria-hidden="true" /></h3>
              <p>{description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Conversation() {
  return (
    <>
      <g transform="rotate(-7 95 70)">
        <path fill="var(--paper)" d="M62 30h68a16 16 0 0 1 16 16v34a16 16 0 0 1-16 16H87l-22 16V96h-3a16 16 0 0 1-16-16V46a16 16 0 0 1 16-16Z" />
        <circle cx="78" cy="55" r="10" fill="var(--soft)" />
        <path d="M61 81a17 17 0 0 1 34 0Z" fill="var(--accent)" />
        <path d="M105 53h25m-25 11h15" />
      </g>
      <g className={styles.detail}>
        <path fill="var(--accent)" d="M123 64h56a14 14 0 0 1 14 14v21a14 14 0 0 1-14 14h-3l1 13-19-13h-35a14 14 0 0 1-14-14V78a14 14 0 0 1 14-14Z" />
        <path stroke="var(--paper)" strokeWidth="7" strokeDasharray=".1 16" d="M135 89h34" />
        <path d="m162 47 2-12m8 16 10-10m-3 18 12-3" />
      </g>
    </>
  );
}

function Review() {
  return (
    <>
      <rect x="71" y="26" width="80" height="98" rx="6" fill="var(--soft)" transform="rotate(-11 111 75)" />
      <g transform="rotate(5 126 74)">
        <rect x="84" y="19" width="82" height="105" rx="5" fill="var(--paper)" />
        <circle cx="106" cy="41" r="10" fill="var(--plum-tint)" />
        <path d="M124 38h27m-27 8h16M99 62h51M99 73h40M99 84h47M99 106h23" />
        <path d="M99 84h28" stroke="var(--soft)" strokeWidth="7" opacity=".8" />
      </g>
      <g className={styles.detail}>
        <path fill="var(--accent)" d="m138 98 43-55q4-5 9-1l6 5q5 4 1 9l-43 55-21 8Z" />
        <path fill="var(--paper)" d="m138 98 16 13-21 8Z" />
        <path d="m176 50 16 13m-20-8 16 13m-48 48-5-4" />
      </g>
    </>
  );
}

function Campus() {
  return (
    <>
      <g className={styles.detail}>
        <circle cx="158" cy="52" r="28" stroke="none" fill="var(--soft)" />
        <path d="M120 54V17l25 7-25 8" fill="var(--accent)" />
        <path d="M52 48q7-3 12 4 4-8 11-7m1-14q6-1 9 5 5-6 11-4" />
      </g>
      <path fill="var(--paper)" d="M52 121V76h136v45Z" />
      <path fill="var(--accent)" d="M47 76V66h146v10Z" />
      <path fill="var(--paper)" d="M83 66h74v55H83Z" />
      <path fill="var(--accent)" d="m75 68 45-30 45 30Z" />
      <circle cx="120" cy="56" r="5" fill="var(--paper)" />
      <path d="M104 121V97a16 16 0 0 1 32 0v24Z" fill="var(--accent)" />
      <path d="M64 89h7v14h-7zm105 0h7v14h-7zM92 78v35m56-35v35" />
      <path fill="var(--paper)" d="M42 121h156v7H42Z" />
    </>
  );
}

function Interview() {
  return (
    <>
      <rect x="49" y="34" width="142" height="83" rx="8" fill="var(--accent)" />
      <rect x="56" y="41" width="128" height="68" rx="4" fill="var(--paper)" />
      <path fill="var(--soft)" d="M36 117h168l-8 10H44Z" />
      <path d="M103 117v4h34v-4M120 51v47" />
      <circle cx="88" cy="68" r="13" fill="var(--soft)" />
      <path d="M66 108a22 22 0 0 1 44 0Z" fill="var(--accent)" />
      <circle cx="152" cy="68" r="13" fill="var(--plum-tint)" />
      <path d="M130 108a22 22 0 0 1 44 0Z" fill="var(--soft)" />
      <g className={styles.detail}>
        <rect x="148" y="14" width="57" height="36" rx="12" fill="var(--ink)" />
        <path stroke="var(--paper)" d="M160 30v4m8-9v14m8-20v26m8-18v10m8-7v4" />
      </g>
    </>
  );
}
