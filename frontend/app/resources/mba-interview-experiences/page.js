import EditorialCollection from "../../../components/public/EditorialCollection";
import { editorialCollections } from "../../../lib/editorialGuides";
import { pageMetadata } from "../../../lib/seo";

const collection = editorialCollections.interviewExperiences;
export const dynamic = "force-dynamic";

export function generateMetadata({ searchParams }) {
  return pageMetadata({
    ...collection,
    ...(searchParams?.q !== undefined && { robots: { index: false, follow: true } }),
  });
}

export default function MbaInterviewExperiencesPage({ searchParams }) {
  const search = typeof searchParams?.q === "string" ? searchParams.q.trim().slice(0, 100) : "";
  return <EditorialCollection collection={collection} search={search} />;
}
