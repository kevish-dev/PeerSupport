import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ClipboardCheck, MessagesSquare, TrendingUp } from "lucide-react";
import BlogCard from "../../app/resources/BlogCard";
import { editorialGuides as guides } from "../../lib/editorialGuides";
import { readPublicIndex } from "../../lib/publicContent";
import { latestArticles } from "../../lib/resourceCatalog";
import workspace from "../shared/Workspace.module.css";
import HeadingReveal from "./HeadingReveal";
import styles from "./PreparationHub.module.css";

const groups = [
  {
    title: "Trending CAT resources",
    icon: TrendingUp,
    links: [
      ["/resources/shortlisting-business-schools", "How IIMs shortlist after CAT"],
      [guides.studyPlan.path, "CAT study plan for working professionals"],
      [guides.mockAnalysis.path, "CAT mock analysis worksheet"],
    ],
  },
  {
    title: "Free admission tools",
    icon: ClipboardCheck,
    links: [
      [guides.percentileChecker.path, "CAT percentile and IIM cutoff checker"],
      [guides.profileChecklist.path, "MBA profile evaluation checklist"],
      ["/resources#mba-transition-guide", "Personalised MBA Transition Guide"],
    ],
  },
  {
    title: "Interview preparation guides",
    icon: MessagesSquare,
    links: [
      [guides.interviewPreparation.path, "Seven-day IIM interview preparation plan"],
      [guides.interviewQuestions.path, "MBA PI questions and follow-ups"],
      [guides.gdpiWat.path, "GDPI and WAT preparation"],
    ],
  },
];

function ArticleCards({ posts }) {
  return latestArticles(posts).map(post => <BlogCard key={post.slug} post={post} heading="h4" />);
}

async function LatestArticles() {
  const data = await readPublicIndex("/content/posts?limit=24");
  return <ArticleCards posts={data?.posts} />;
}

export default function PreparationHub() {
  return (
    <section className={`${styles.hub} ${workspace.palette}`} aria-labelledby="preparation-hub-heading" data-replay-public-copy="">
      <header>
        <h2 id="preparation-hub-heading"><HeadingReveal>Preparation Hub</HeadingReveal></h2>
      </header>
      <div className={styles.latest}>
        <h3>Latest MBA articles</h3>
        <ul className={styles.features}>
          <Suspense fallback={<ArticleCards />}>
            <LatestArticles />
          </Suspense>
        </ul>
      </div>
      <div className={styles.features}>
        {groups.map(({ title, icon: Icon, links }) => (
          <div key={title} className={styles.group}>
            <h3><Icon size={21} aria-hidden="true" />{title}</h3>
            <ul>
              {links.map(([href, label]) => (
                <li key={href}><Link href={href} scroll={!href.includes("#")}>{label} <ArrowRight size={16} aria-hidden="true" /></Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Link href="/resources" className={styles.start}>
        Explore all resources <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
