import EditorialCollection from "../../components/public/EditorialCollection";
import { editorialCollections } from "../../lib/editorialGuides";
import { pageMetadata } from "../../lib/seo";

const collection = editorialCollections.studentStories;
export const metadata = pageMetadata(collection);
export const dynamic = "force-dynamic";

export default function StudentStoriesPage() {
  return <EditorialCollection collection={collection} />;
}
