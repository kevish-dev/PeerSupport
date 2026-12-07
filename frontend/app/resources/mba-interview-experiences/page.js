import EditorialCollection from "../../../components/public/EditorialCollection";
import { editorialCollections } from "../../../lib/editorialGuides";
import { pageMetadata } from "../../../lib/seo";

const collection = editorialCollections.interviewExperiences;
export const metadata = pageMetadata(collection);
export const dynamic = "force-dynamic";

export default function MbaInterviewExperiencesPage() {
  return <EditorialCollection collection={collection} />;
}
