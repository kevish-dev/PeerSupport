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
  const data = isPreview ? null : await readPublicIndex("/content/testimonials?limit=3", true);
  const publishedStories = (data?.testimonials ?? []).filter(({ sessionType }) => Object.hasOwn(testimonialTopics, sessionType));
  const showingSamples = publishedStories.length === 0;
  const stories = showingSamples ? sampleStories : publishedStories;

  return (
    <section className={styles.section} aria-labelledby="testimonials-heading"
      aria-describedby={showingSamples ? "testimonials-sample-note" : undefined}
      data-nosnippet={showingSamples ? "" : undefined}>
      <TestimonialStoryList
        header={(
          <header className={styles.header} data-replay-public-copy="">
            <div>
              <h2 id="testimonials-heading"><HeadingReveal>What MBA aspirants say</HeadingReveal></h2>
              {showingSamples && <p id="testimonials-sample-note" className={styles.sampleNote}>Sample testimonials for preview. The stories and ratings are fictional.</p>}
            </div>
            <Link className={styles.directory} href="/find-mentors">
              Find a mentor <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </header>
        )}
        tabs={stories.map(({ authorName, sessionType }) => ({
          authorName,
          topic: testimonialTopics[sessionType].label,
        }))}
      >
        {stories.map((story) => {
          const topic = testimonialTopics[story.sessionType];
          const photo = showingSamples || story.authorImageUrl?.startsWith("https://") ? story.authorImageUrl : null;
          return (
            <figure className={styles.ticket} key={story.id}>
              <div className={styles.ticketBody} data-replay-private="">
                <span className={styles.quoteMark} aria-hidden="true">“</span>
                <blockquote className={styles.quote}>
                  <p>{story.quote}</p>
                </blockquote>
              </div>
              <figcaption className={styles.stub}>
                <span className={styles.tear} aria-hidden="true" />
                {photo && (
                  <div className={styles.stubPhoto} aria-hidden="true" data-replay-private="">
                    <img src={photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                  </div>
                )}
                <Link className={styles.topic} href={topic.href} data-replay-public-copy="">
                  {topic.label} <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
                <div className={styles.attribution} data-replay-private="">
                  <div className={styles.author}>
                    <strong>{story.authorName}</strong>
                    {story.authorRole && <span>{story.authorRole}</span>}
                  </div>
                  {(showingSamples || story.verifiedSession || story.rating != null) && (
                    <div className={styles.details}>
                      {showingSamples && <span>Sample testimonial</span>}
                      {story.verifiedSession && <span><Check size={14} aria-hidden="true" /> Verified session</span>}
                      {story.rating != null && (
                        <span><Star size={14} aria-hidden="true" /> {story.rating}<span className="sr-only"> out of 5</span></span>
                      )}
                    </div>
                  )}
                </div>
              </figcaption>
            </figure>
          );
        })}
      </TestimonialStoryList>
    </section>
  );
}
