import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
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

const gallery = [
  { image: "photo-1523050854058-8df90110c9f1", caption: "The MBA journey" },
  { image: "photo-1455390582262-044cdead277a", caption: "Build a study plan", href: "/resources/cat-study-plan" },
  { image: "photo-1517486808906-6ca8b3f04846", caption: "Find a mentor", href: "/find-mentors" },
  { image: "photo-1521737711867-e3b97375f902", caption: "Practise your interview", href: "/mba-mock-interviews" },
  { image: "photo-1507842217343-583bb7270b66", caption: "Explore the guides", href: "/resources" },
];

function HeroGallery() {
  return (
    <div className={styles.gallery} aria-label="Explore PeerSupport">
      {gallery.map(({ image, caption, href }, index) => {
        const photo = (
          <>
            <img
              src={`https://images.unsplash.com/${image}?auto=format&fit=crop&w=640&q=78`}
              alt=""
              width={640}
              height={800}
              loading={index < 2 ? "eager" : "lazy"}
              fetchPriority={index === 0 ? "high" : undefined}
              referrerPolicy="no-referrer"
            />
            <span className={styles.caption} data-replay-public-copy="">
              {caption}{href && <ArrowUpRight size={14} aria-hidden="true" />}
            </span>
          </>
        );

        return href ? (
          <Link key={image} href={href} className={styles.tile}>{photo}</Link>
        ) : (
          <div key={image} className={styles.tile}>{photo}</div>
        );
      })}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className={styles.home}>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />
      <a href="#main-content" className={styles.skip}>Skip to content</a>

      <header className={styles.header}>
        <Link href="/" className={styles.wordmark} data-replay-public-copy="">
          <span className={styles.mark} aria-hidden="true">P</span>
          PeerSupport
        </Link>
        <nav aria-label="Main navigation" className={styles.nav} data-replay-public-copy="">
          <Link href="/find-mentors">Explore mentors</Link>
          <Link href="#how-it-works">Explore guidance</Link>
          <Link href={mentorSignup}>For mentors</Link>
        </nav>
        <div data-replay-private="">
          <HeaderAuthButton className={styles.account} />
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <section id="about" aria-labelledby="home-heading" className={styles.hero}>
          <div className={styles.copy} data-replay-public-copy="">
            <p className={styles.kicker}>One-to-one CAT and MBA mentorship</p>
            <h1 id="home-heading">
              <span>Get ready</span>{" "}
              <span>for your <em>MBA.</em></span>
            </h1>
            <p className={styles.description}>
              Get one-to-one help with CAT preparation, mock analysis, and MBA interviews from mentors who know the process.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} href="/find-mentors">
                Find a mentor <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link className={styles.secondary} href={mentorSignup}>Become a mentor</Link>
            </div>
          </div>
          <HeroGallery />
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
