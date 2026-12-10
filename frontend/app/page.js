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

const portraitColumns = [
  [
    { image: "photo-1500648767791-00dcc994a43e", caption: "CAT preparation", href: "/cat-mentorship" },
    { image: "photo-1534528741775-53994a69da69", caption: "Study plans", href: "/resources/cat-study-plan" },
  ],
  [
    { image: "photo-1506794778202-cbf6066831db", caption: "Mock interviews", href: "/mba-mock-interviews" },
    { image: "photo-1531123897727-8f129e1688ce", caption: "MBA resources", href: "/resources" },
  ],
  [
    { image: "photo-1507003211169-0a1dd7228f2d", caption: "Mock analysis", href: "/cat-mock-analysis" },
    { image: "photo-1524504388940-b1c1722653e1", caption: "Explore mentors", href: "/find-mentors" },
  ],
];

function HeroGallery() {
  return (
    <div className={styles.gallery} aria-label="Explore PeerSupport">
      {portraitColumns.map((portraits, columnIndex) => (
        <div className={styles.galleryColumn} key={portraits[0].image}>
          <div className={styles.portraitTrack}>
            {["original", "loop"].map((cycle) => {
              const isLoop = cycle === "loop";
              return (
                <div className={styles.portraitPair} aria-hidden={isLoop || undefined} key={cycle}>
                  {portraits.map(({ image, caption, href }, index) => (
                    <Link key={image} href={href} className={styles.tile} tabIndex={isLoop ? -1 : undefined}>
                      <img
                        src={`https://images.unsplash.com/${image}?auto=format&fit=crop&w=640&q=78`}
                        alt=""
                        width={640}
                        height={800}
                        loading={isLoop || index > 0 ? "lazy" : "eager"}
                        fetchPriority={!isLoop && columnIndex === 1 && index === 0 ? "high" : undefined}
                        referrerPolicy="no-referrer"
                      />
                      <span className={styles.caption} data-replay-public-copy="">
                        {caption}<ArrowUpRight size={13} aria-hidden="true" />
                      </span>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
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
          <label className={styles.carouselControl} data-replay-public-copy="">
            <input type="checkbox" /> Pause portraits
          </label>
          <HeroGallery />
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
