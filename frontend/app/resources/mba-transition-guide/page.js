import Link from "next/link";
import PublicShell from "../../../components/public/PublicShell";
import { pageMetadata } from "../../../lib/seo";
import TransitionGuide from "./TransitionGuide";

const title = "MBA Transition Guide";
const description = "Create a personalised plan for the time between your entrance exams and your first month at B-school.";

export const metadata = pageMetadata({ path: "/resources/mba-transition-guide", title, description });

export default function TransitionGuidePage() {
  return (
    <PublicShell title={title} description={description}>
      <Link href="/resources" className="mb-5 inline-block text-sm font-semibold text-[var(--accent)] hover:underline">
        ← Preparation Hub
      </Link>
      <TransitionGuide />
    </PublicShell>
  );
}
