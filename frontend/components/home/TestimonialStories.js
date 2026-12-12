import Link from "next/link";
import { ArrowUpRight, Check, Star } from "lucide-react";
import { readPublicIndex } from "../../lib/publicContent";
import { testimonialTopics } from "../../lib/testimonialTopics";
import HeadingReveal from "./HeadingReveal";
import TestimonialStoryList from "./TestimonialStoryList";
import styles from "./TestimonialStories.module.css";

const sampleStories = [
  {
    id: "sample-cat",
    sessionType: "CAT_MOCK_ANALYSIS",
    authorName: "Aarav S.",
    authorRole: "CAT aspirant",
    authorImageUrl: "/testimonial-samples/aarav.webp",
    quote: "We went through my last two mocks and found I was losing time on questions I could have skipped. I left with a plan for the next mock and knew what to look for when I reviewed it.",
    rating: 5,
  },
  {
    id: "sample-interview",
    sessionType: "MBA_MOCK_INTERVIEW",
    authorName: "Nisha K.",
    authorRole: "MBA applicant",
    authorImageUrl: "/testimonial-samples/nisha.webp",
    quote: "My mentor helped me turn a vague answer about why I wanted an MBA into a story about a project I had actually led.",
    rating: 5,
  },
  {
    id: "sample-bschool",
    sessionType: "BSCHOOL_SELECTION",
    authorName: "Riya M.",
    authorRole: "B-school applicant",
    authorImageUrl: "/testimonial-samples/riya.webp",
    quote: "Hearing what a normal week on campus looked like helped me compare two schools I had only thought about in terms of rankings.",
    rating: 4,
  },
];

export default async function TestimonialStories() {
  const isPreview = process.env.NODE_ENV === "development";
  const data = isPreview ? null : await readPublicIndex("/content/testimonials?limit=9", true);
  const publishedStories = (data?.testimonials ?? []).filter(({ sessionType }) => Object.hasOwn(testimonialTopics, sessionType));
  const showingSamples = publishedStories.length === 0;
  const stories = showingSamples ? sampleStories : publishedStories;

  return (
    <section className={styles.section} aria-labelledby="testimonials-heading"
      aria-describedby={showingSamples ? "testimonials-sample-note" : undefined}
      data-nosnippet={showingSamples ? "" : undefined}>
      <header className={styles.header} data-replay-public-copy="">
        <div>
          <h2 id="testimonials-heading"><HeadingReveal>What Aspirants say</HeadingReveal></h2>
          {showingSamples && <p id="testimonials-sample-note" className={styles.sampleNote}>Sample testimonials for preview. The stories and ratings are fictional.</p>}
        </div>
        <Link className={styles.directory} href="/find-mentors">
          Find a mentor <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <TestimonialStoryList>
        {stories.map((story) => {
          const topic = testimonialTopics[story.sessionType];
          const photo = showingSamples || story.authorImageUrl?.startsWith("https://") ? story.authorImageUrl : null;
          return (
            <figure className={styles.card} key={story.id}>
              {story.rating != null && (
                <div className={styles.rating} data-replay-private="">
                  <span className="sr-only">{story.rating} out of 5 stars</span>
                  {Array.from({ length: 5 }, (_, index) => (
                    <Star key={index} size={15} aria-hidden="true"
                      fill={index < Math.round(story.rating) ? "currentColor" : "none"} />
                  ))}
                </div>
              )}
              <blockquote className={styles.quote} data-replay-private="">
                <p>“{story.quote}”</p>
              </blockquote>
              <figcaption className={styles.attribution}>
                <span className={styles.avatar} aria-hidden="true" data-replay-private="">
                  {photo ? <img src={photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                    : story.authorName?.charAt(0)}
                </span>
                <div className={styles.person}>
                  <strong data-replay-private="">{story.authorName}</strong>
                  {story.authorRole && <span className={styles.role} data-replay-private="">{story.authorRole}</span>}
                  <Link className={styles.topic} href={topic.href} data-replay-public-copy="">{topic.label}</Link>
                  {showingSamples && <span className={styles.badge}>Sample testimonial</span>}
                  {story.verifiedSession && <span className={styles.badge}><Check size={14} aria-hidden="true" /> Verified session</span>}
                </div>
              </figcaption>
            </figure>
          );
        })}
      </TestimonialStoryList>
    </section>
  );
}
