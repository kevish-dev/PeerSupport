import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import HeaderAuthButton from "../components/auth/HeaderAuthButton";
import { JsonLd, organizationJsonLd, pageMetadata, SITE_DESCRIPTION, websiteJsonLd } from "../lib/seo";
import styles from "./home.module.css";

export const metadata = pageMetadata({
  path: "/",
  title: "1-on-1 CAT Mentorship and MBA Mock Interviews",
  description: SITE_DESCRIPTION,
});

const topics = [
  { label: "CAT preparation", href: "/cat-mentorship" },
  { label: "Mock interviews", href: "/mba-mock-interviews" },
  { label: "Mock analysis", href: "/cat-mock-analysis" },
  { label: "MBA resources", href: "/resources" },
];

const mentorSignup = "/auth?mode=register&role=MENTOR";

function MentorshipConversation() {
  return (
    <figure className={styles.conversation} data-replay-public-copy="">
      <figcaption>Example mentorship conversation</figcaption>
      <ol className={styles.exchange}>
        <li className={styles.question}>
          <div className={styles.portrait} aria-hidden="true">
            <span className={styles.shoulders} />
            <span className={styles.face} />
          </div>
          <div className={styles.bubble}>
            <p className={styles.speaker}>IIM Calcutta aspirant</p>
            <p>What’s Joka culture like? How did you find your people in the first few weeks?</p>
          </div>
        </li>
        <li className={styles.answer}>
          <div className={styles.portrait} aria-hidden="true">
            <span className={styles.shoulders} />
            <span className={styles.face} />
          </div>
          <div className={styles.bubble}>
            <p className={styles.speaker}>IIM Calcutta · Second-year student</p>
            <p>I got to know people through my study group and by trying a club I was curious about. Give yourself a few weeks to settle in. You don’t have to join everything at once.</p>
          </div>
        </li>
      </ol>
    </figure>
  );
}

export default function HomePage() {
  return (
    <div className={styles.home}>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />
      <a href="#main-content" className={styles.skip}>Skip to content</a>

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <section id="about" aria-labelledby="home-heading" className={styles.hero}>
          <header className={styles.header}>
            <div className={styles.brand} data-replay-public-copy="">
              <Link href="/" className={styles.wordmark} aria-label="PeerSupport home">PS</Link>
              <details className={styles.menu}>
                <summary className={styles.control}>Menu</summary>
                <nav className={styles.nav} aria-label="Main navigation">
                  <Link href="/find-mentors">Explore mentors</Link>
                  <Link href="/cat-mentorship">CAT mentorship</Link>
                  <Link href="/resources">MBA resources</Link>
                  <Link href={mentorSignup}>Become a mentor</Link>
                </nav>
              </details>
            </div>
            <div data-replay-private="">
              <HeaderAuthButton className={styles.control} />
            </div>
          </header>
          <div className={styles.heroContent}>
            <div className={styles.copy} data-replay-public-copy="">
              <h1 id="home-heading">
                <span>Informed MBA Decisions</span>{" "}
                <span className={styles.headingSubtitle}>Through First-hand B-School Experience</span>
              </h1>
              <div className={styles.intro}>
                <p className={styles.callout}>One-to-one CAT and MBA mentorship</p>
                <div>
                  <p className={styles.description}>
                    Get guidance on CAT preparation, mock analysis, and MBA interviews from mentors who know the process.
                  </p>
                  <Link className={styles.primary} href="/find-mentors">
                    Find a mentor <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
            <MentorshipConversation />
          </div>
          <a href="#how-it-works" className={styles.scroll} data-replay-public-copy="">
            Explore <ArrowDown size={16} aria-hidden="true" />
          </a>
        </section>

        <nav id="how-it-works" className={styles.rail} aria-label="Mentorship and resources" data-replay-public-copy="">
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
