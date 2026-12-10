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
    quote: "We went through my last two mocks and found I was losing time on questions I could have skipped. I left with a plan for the next mock and knew what to look for when I reviewed it.",
    rating: 5,
  },
  {
    id: "sample-interview",
    sessionType: "MBA_MOCK_INTERVIEW",
    authorName: "Nisha K.",
    authorRole: "MBA applicant",
    quote: "My mentor helped me turn a vague answer about why I wanted an MBA into a story about a project I had actually led.",
    rating: 5,
  },
  {
    id: "sample-bschool",
    sessionType: "BSCHOOL_SELECTION",
    authorName: "Riya M.",
    authorRole: "B-school applicant",
    quote: "Hearing what a normal week on campus looked like helped me compare two schools I had only thought about in terms of rankings.",
    rating: 4,
  },
];

export default async function TestimonialStories() {
  const isPreview = process.env.NODE_ENV === "development";
  const data = isPreview ? null : await readPublicIndex("/content/testimonials?limit=3", true);
  const stories = isPreview
    ? sampleStories
    : (data?.testimonials ?? []).filter(({ sessionType }) => Object.hasOwn(testimonialTopics, sessionType));
  if (!stories.length) return null;

  return (
    <section className={styles.section} aria-labelledby="testimonials-heading">
      <header className={styles.header} data-replay-public-copy="">
        <h2 id="testimonials-heading"><HeadingReveal>What MBA aspirants say</HeadingReveal></h2>
        <Link className={styles.directory} href="/find-mentors">
          Find a mentor <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>

      <TestimonialStoryList>
        {stories.map((story) => {
          const topic = testimonialTopics[story.sessionType];
          return (
            <li className={styles.story} key={story.id}>
              <Link className={styles.topic} href={topic.href} data-replay-public-copy="">
                {topic.label} <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
              <figure className={styles.figure} data-replay-private="">
                <blockquote className={styles.quote}>
                  <p>{story.quote}</p>
                </blockquote>
                <figcaption className={styles.caption}>
                  {story.authorImageUrl?.startsWith("https://") && (
                    <img
                      src={story.authorImageUrl}
                      alt=""
                      width={36}
                      height={36}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div className={styles.author}>
                    <strong>{story.authorName}</strong>
                    {story.authorRole && <span>{story.authorRole}</span>}
                  </div>
                  {(story.verifiedSession || story.rating != null) && (
                    <div className={styles.details}>
                      {story.verifiedSession && <span><Check size={14} aria-hidden="true" /> Verified session</span>}
                      {story.rating != null && (
                        <span><Star size={14} aria-hidden="true" /> {story.rating}<span className="sr-only"> out of 5</span></span>
                      )}
                    </div>
                  )}
                </figcaption>
              </figure>
            </li>
          );
        })}
      </TestimonialStoryList>
    </section>
  );
}
