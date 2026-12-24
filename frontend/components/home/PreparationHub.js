import Link from "next/link";
import { ArrowRight, Compass, MessageSquareText, Users } from "lucide-react";
import HeadingReveal from "./HeadingReveal";
import styles from "./PreparationHub.module.css";

const features = [
  {
    title: "Daily Practice",
    description: "Sharpen your interview answers with 1–2 new questions a day.",
    tag: "Daily",
    icon: MessageSquareText,
  },
  {
    title: "Personalised Prep Guide",
    description: "Get a plan built around your profile, goals and target schools.",
    tag: "Made for you",
    icon: Compass,
  },
  {
    title: "GD Sessions",
    description: "Practise group discussions with fellow aspirants and speak with confidence.",
    tag: "Weekly",
    icon: Users,
  },
];

export default function PreparationHub() {
  return (
    <section className={styles.hub} aria-labelledby="preparation-hub-heading" data-replay-public-copy="">
      <header>
        <h2 id="preparation-hub-heading"><HeadingReveal>Preparation Hub</HeadingReveal></h2>
        <p>Small steps every day, a stronger you on interview day.</p>
      </header>
      <ul className={styles.features}>
        {features.map(({ title, description, tag, icon: Icon }) => (
          <li key={title}>
            <div className={styles.meta}>
              <Icon size={30} strokeWidth={1.65} aria-hidden="true" />
              <span>{tag}</span>
            </div>
            <h3>{title}</h3>
            <p>{description}</p>
          </li>
        ))}
      </ul>
      <Link href="/resources" className={styles.start}>
        Start preparing <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
