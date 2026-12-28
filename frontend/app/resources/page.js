import PublicShell from "../../components/public/PublicShell";
import { blogBreadcrumbJsonLd, JsonLd, pageMetadata } from "../../lib/seo";
import { readPublicIndex } from "../../lib/publicContent";
import ResourceDirectory from "./ResourceDirectory";
import TransitionGuide from "./mba-transition-guide/TransitionGuide";

export const metadata = pageMetadata({
  path: "/resources",
  blogFeed: true,
  title: "Preparation Hub | MBA Blogs, CAT Tools and Interview Guides",
  description: "Check IIM cutoffs, plan your CAT preparation and practise MBA interview questions. Explore MBA blogs and create a personalised MBA Transition Guide.",
});

export default async function ResourcesPage() {
  const posts = await readPublicIndex("/content/posts?limit=24");
  return (
    <PublicShell wide>
      <JsonLd data={blogBreadcrumbJsonLd()} />
      <ResourceDirectory initialPosts={posts?.posts} />
      <TransitionGuide />
    </PublicShell>
  );
}
