import { Suspense } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Menu } from "lucide-react";
import HeaderAuthButton from "../components/auth/HeaderAuthButton";
import CollegeStrip from "../components/home/CollegeStrip";
import HeadingReveal from "../components/home/HeadingReveal";
import JourneyCards from "../components/home/JourneyCards";
import MentorShowcase from "../components/home/MentorShowcase";
import TestimonialStories from "../components/home/TestimonialStories";
import { JsonLd, organizationJsonLd, pageMetadata, SITE_DESCRIPTION, websiteJsonLd } from "../lib/seo";
import styles from "./home.module.css";
import brand from "./landingTheme.module.css";

export const metadata = pageMetadata({
  path: "/",
  title: "1-on-1 CAT Mentorship and MBA Mock Interviews",
  description: SITE_DESCRIPTION,
});

export const dynamic = "force-dynamic";

const topics = [
  { label: "CAT preparation", href: "/cat-mentorship" },
  { label: "Mock interviews", href: "/mba-mock-interviews" },
  { label: "Mock analysis", href: "/cat-mock-analysis" },
  { label: "MBA resources", href: "/resources" },
];

const mentorSignup = "/auth?mode=register&role=MENTOR";

const navigation = [
  { label: "Find a mentor", href: "/find-mentors" },
  { label: "CAT mentorship", href: "/cat-mentorship" },
  { label: "Mock interviews", href: "/mba-mock-interviews" },
  { label: "Resources", href: "/resources" },
  { label: "Become a mentor", href: mentorSignup },
];

function NavigationLinks() {
  return navigation.map(({ label, href }) => <Link key={href} href={href}>{label}</Link>);
}

export default function HomePage() {
  return (
    <div className={`${brand.theme} ${styles.home}`}>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />
      <a href="#main-content" className={styles.skip}>Skip to content</a>

      <header className={styles.header}>
        <Link href="/" className={brand.wordmark} data-replay-public-copy="">
          <span className={brand.brandMark} aria-hidden="true">PS</span>
          PeerSupport
        </Link>
        <nav className={styles.desktopNav} aria-label="Main navigation" data-replay-public-copy="">
          <NavigationLinks />
        </nav>
        <details className={styles.menu} data-replay-public-copy="">
          <summary className={styles.menuToggle} aria-label="Menu">
            <Menu size={20} aria-hidden="true" />
          </summary>
          <nav className={styles.mobileNav} aria-label="Main navigation">
            <NavigationLinks />
          </nav>
        </details>
        <div className={styles.account} data-replay-private="">
          <HeaderAuthButton className={styles.control} />
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <section id="about" aria-labelledby="home-heading" className={styles.hero}>
          <div className={styles.copy} data-replay-public-copy="">
            <h1 id="home-heading">
              <span><HeadingReveal immediate>Informed MBA Decisions</HeadingReveal></span>{" "}
              <span className={styles.headingSubtitle}>Through First-hand B-School Experience</span>
            </h1>
            <div className={styles.intro}>
              <p className={styles.callout}>One-to-one CAT and MBA mentorship</p>
              <p className={styles.description}>
                Get guidance on CAT preparation, mock analysis, and MBA interviews from mentors who know the process.
              </p>
            </div>
          </div>
          <div className={styles.visual} data-replay-public-copy="">
            <figure className={styles.illustration} aria-label="An example one-to-one mentoring video call">
              <div className={styles.speech}>
                <div>
                  <p className={styles.speaker}>Aspirant preparing for IIM B</p>
                  <p className={styles.bubble}>Can you guide me on how to prepare for IIM B?</p>
                </div>
                <div>
                  <p className={styles.speaker}>Second-year IIM B student</p>
                  <p className={styles.bubble}>Yes, sure. I can help you with that!</p>
                </div>
              </div>
              <img src="/illustrations/mentoring-video-call.svg" alt="" width={760} height={335} />
            </figure>
            <div className={styles.heroActions}>
              <Link className={styles.primary} href="/find-mentors">
                Find a mentor <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link className={styles.secondary} href={mentorSignup}>
                Become a mentor <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <a href="#how-it-works" className={styles.scroll} data-replay-public-copy="">
            Explore <ArrowDown size={16} aria-hidden="true" />
          </a>
        </section>

        <JourneyCards />

        <section className={styles.mentorSelection} aria-labelledby="mentor-selection-heading" data-replay-public-copy="">
          <header className={styles.mentorSelectionHeader}>
            <h2 id="mentor-selection-heading">
              <span><HeadingReveal>Mentors chosen for</HeadingReveal></span>{" "}
              <span><HeadingReveal delay={90}>Real MBA guidance</HeadingReveal></span>
            </h2>
            <p className={styles.mentorSelectionSubtitle}>For the decisions that shape your MBA journey</p>
          </header>
          <div className={styles.mentorSelectionDetails}>
            <blockquote className={styles.mentorSelectionQuote}>
              <span aria-hidden="true">“</span>
              <p>PeerSupport connects you with mentors who have already navigated the choices you are making - from selecting the right B-School and preparing for exams to applications, interviews and campus life.</p>
            </blockquote>
            <div className={styles.mentorSelectionCriteria}>
              <div>
                <h3><span>Relevant B-School</span>{" "}<span>Experience</span></h3>
                <p>Every mentor brings first-hand perspective from their own MBA journey. Their profile should make their B-School context, expertise and the guidance they can offer clear before a student books a session.</p>
              </div>
              <div>
                <h3><span>Practical MBA</span>{" "}<span>Knowledge</span></h3>
                <p>Mentors are selected for useful, stage-specific guidance: college shortlisting, CAT and other MBA exams, profile building, SOP and resume reviews, mock interviews, and understanding B-School life.</p>
              </div>
            </div>
          </div>
        </section>

        <MentorShowcase />

        <CollegeStrip />

        <Suspense fallback={null}>
          <TestimonialStories />
        </Suspense>

        <nav className={styles.rail} aria-label="Mentorship and resources" data-replay-public-copy="">
          <ul id="services">
            {topics.map(({ label, href }) => (
              <li key={href}>
                <Link href={href}>
                  {label} <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>

      <footer className={styles.footer} data-replay-public-copy="">
        <Link href="/about">About PeerSupport</Link>
        <nav aria-label="Help and policies">
          <Link href="/faq">Help</Link>
          <Link href="/refund-policy">Refunds</Link>
          <Link href="/privacy-policy">Privacy</Link>
          <Link href="/terms-of-service">Terms</Link>
          <Link href="/cookie-policy">Cookies</Link>
        </nav>
      </footer>
    </div>
  );
}
