import Link from "next/link";
import PublicShell from "../../components/public/PublicShell";
import { pageMetadata } from "../../lib/seo";
import { interviewGuide, readPublicIndex } from "../../lib/publicContent";
import ResourceDirectory from "./ResourceDirectory";

export const metadata = pageMetadata({
  path: "/resources",
  title: "CAT Preparation and MBA Interview Resources",
  description: "Find CAT study guidance, a seven-day IIM personal interview plan, and practical resources for MBA applicants.",
});

export default async function ResourcesPage() {
  const [posts, tags] = await Promise.all([
    readPublicIndex("/content/posts?limit=24"),
    readPublicIndex("/content/posts/tags"),
  ]);
  return (
    <PublicShell wide title="CAT and MBA Preparation Resources"
      description="Study guidance, interview practice and admissions resources for MBA applicants.">
      <aside className="mb-8 rounded-xl border border-indigo-100 bg-indigo-50 p-5">
        <h2 className="font-bold text-gray-900">
          <Link href="/resources/iim-interview-preparation" className="text-[#5061E4] hover:underline">{interviewGuide.title}</Link>
        </h2>
        <p className="mt-2 text-sm leading-6 text-gray-600">{interviewGuide.excerpt}</p>
      </aside>
      <ResourceDirectory initialPosts={posts?.posts} initialTags={tags?.tags} />
    </PublicShell>
  );
}
