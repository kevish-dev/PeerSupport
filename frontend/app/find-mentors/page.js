import { SPECIALIZATIONS } from "./specializations";
import MentorDirectory from "./MentorDirectory";
import { readPublicIndex } from "../../lib/publicContent";
import { publicMentorList } from "../../lib/publicMentors";

export default async function FindMentorsPage({ searchParams }) {
  const initialSearch = typeof searchParams?.search === "string" ? searchParams.search.slice(0, 100) : "";
  const initialSpecialization = SPECIALIZATIONS.includes(searchParams?.specialization)
    ? searchParams.specialization : "All Specializations";
  const query = new URLSearchParams({ sort: "rating", limit: "20" });
  if (initialSearch.trim()) query.set("search", initialSearch.trim());
  if (initialSpecialization !== "All Specializations") query.set("specialization", initialSpecialization);
  const initialResults = await readPublicIndex(`/mentors?${query}`);
  return <MentorDirectory key={query.toString()} initialResults={publicMentorList(initialResults)}
    initialSearch={initialSearch} initialSpecialization={initialSpecialization} />;
}
