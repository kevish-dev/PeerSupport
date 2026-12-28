import Link from "next/link";
import { ArrowUpRight, Check, Star } from "lucide-react";
import { readPublicIndex } from "../../lib/publicContent";
import { testimonialTopics } from "../../lib/testimonialTopics";
import HeadingReveal from "./HeadingReveal";
import TestimonialStoryList from "./TestimonialStoryList";
import styles from "./TestimonialStories.module.css";

export default async function TestimonialStories() {
  // The public feed requires both publication consent and editorial approval.
  const data = await readPublicIndex("/content/testimonials?limit=9", true);
  const stories = (data?.testimonials ?? []).filter(story =>
    story.quote?.trim() && story.authorName?.trim() && Object.hasOwn(testimonialTopics, story.sessionType)
  );
  if (!stories.length) return null;

  const renderStories = (isCopy) => stories.map((story) => {
    const topic = testimonialTopics[story.sessionType];
    const photo = story.authorImageUrl?.startsWith("https://") ? story.authorImageUrl : null;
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
            <Link className={styles.topic} href={topic.href} tabIndex={isCopy ? -1 : undefined} data-replay-public-copy="">{topic.label}</Link>
            {story.verifiedSession && <span className={styles.badge}><Check size={14} aria-hidden="true" /> Verified session</span>}
          </div>
        </figcaption>
      </figure>
    );
  });

  return (
    <section className={styles.section} aria-labelledby="testimonials-heading">
      <header className={styles.header} data-replay-public-copy="">
        <h2 id="testimonials-heading"><HeadingReveal>What Aspirants say</HeadingReveal></h2>
        <Link className={styles.directory} href="/find-mentors">
          Find a mentor <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <TestimonialStoryList copies={renderStories(true)}>
        {renderStories(false)}
      </TestimonialStoryList>
    </section>
  );
}
