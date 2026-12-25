import PublicShell from "../../components/public/PublicShell";
import { pageMetadata } from "../../lib/seo";
import { readPublicIndex } from "../../lib/publicContent";
import ResourceDirectory from "./ResourceDirectory";
import TransitionGuide from "./mba-transition-guide/TransitionGuide";

export const metadata = pageMetadata({
  path: "/resources",
  title: "Preparation Hub | MBA Blogs and Transition Guide",
  description: "Read blogs on CAT preparation, MBA applications and interviews. Create a personalised MBA Transition Guide and save it as a PDF.",
});

export default async function ResourcesPage() {
  const posts = await readPublicIndex("/content/posts?limit=24");
  return (
    <PublicShell wide>
      <ResourceDirectory initialPosts={posts?.posts} />
      <TransitionGuide />
    </PublicShell>
  );
}
