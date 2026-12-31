import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import PublicNavbar from "../components/public/PublicNavbar";
import CollegeStrip from "../components/home/CollegeStrip";
import HeadingReveal from "../components/home/HeadingReveal";
import HomeFooter, { mentorSignup } from "../components/home/HomeFooter";
import JourneyCards from "../components/home/JourneyCards";
import PreparationHub from "../components/home/PreparationHub";
import MentorShowcase from "../components/home/MentorShowcase";
import TestimonialStories from "../components/home/TestimonialStories";
import { JsonLd, mentorProfilePath, organizationJsonLd, pageMetadata, SITE_DESCRIPTION, SITE_NAME, websiteJsonLd } from "../lib/seo";
import { readPublicIndex } from "../lib/publicContent";
import { publicMentorList } from "../lib/publicMentors";
import { resolveUploadUrl } from "../lib/api";
import styles from "./home.module.css";
import brand from "./landingTheme.module.css";

export const metadata = pageMetadata({
  path: "/",
  title: "1-on-1 CAT Mentorship and MBA Mock Interviews",
  description: SITE_DESCRIPTION,
  image: { url: "/brand/peersupport-dark-1200x630.png", width: 1200, height: 630, alt: SITE_NAME },
});

export const dynamic = "force-dynamic";

async function FeaturedMentors() {
  const directory = publicMentorList(await readPublicIndex("/mentors?sort=rating&limit=20", true));
  const mentors = (directory?.mentors || [])
    .filter(mentor => mentor.hasSearchProfile && mentor.name?.trim() && mentor.profilePicture
      && mentor.bio && mentor.startingPrice != null)
    .slice(0, 4)
    .map(mentor => ({
      id: mentor.id,
      href: mentorProfilePath(mentor.id),
      name: mentor.name,
      portrait: resolveUploadUrl(mentor.profilePicture),
      college: mentor.pgCollege || mentor.ugCollege,
      specialties: mentor.expertiseTags || [],
      bio: mentor.bio,
      rating: mentor.totalReviews > 0 && mentor.rating > 0 ? Number(mentor.rating).toFixed(1) : null,
      totalSessions: mentor.totalSessions ?? 0,
      startingPrice: mentor.startingPrice,
    }));
  return mentors.length ? <MentorShowcase mentors={mentors} /> : null;
}

export default function HomePage() {
  return (
    <div id="top" tabIndex={-1} className={`${brand.theme} ${styles.home}`}>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />
      <a href="#main-content" className={styles.skip}>Skip to content</a>

      <PublicNavbar />

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <section id="about" aria-labelledby="home-heading" className={styles.hero}>
          <div className={styles.copy} data-replay-public-copy="">
            <h1 id="home-heading">
              <span><HeadingReveal immediate>Turn your call into a convert.</HeadingReveal></span>{" "}
              <span className={styles.headingSubtitle}>1:1 mentorship from students who&apos;ve been there</span>
            </h1>
            <div className={styles.intro}>
              <p className={styles.description}>
                From choosing the right college to facing the interview panel, get personal guidance and honest feedback at every step.
              </p>
            </div>
          </div>
          <div className={styles.visual} data-replay-public-copy="">
            <figure className={styles.illustration} aria-label="An example one-to-one mentoring video call">
              <figcaption className={styles.callout}>One-to-one MBA mentorship</figcaption>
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
        </section>

        <JourneyCards />

        <PreparationHub />

        <Suspense fallback={null}>
          <FeaturedMentors />
        </Suspense>

        <CollegeStrip />

        <Suspense fallback={null}>
          <TestimonialStories />
        </Suspense>
      </main>

      <HomeFooter />
    </div>
  );
}
