import { permanentRedirect } from "next/navigation";

export default function ExploreMentorPage({ searchParams }) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(searchParams || {})) {
    for (const item of Array.isArray(value) ? value : [value]) query.append(name, item);
  }
  permanentRedirect(`/find-mentors${query.size ? `?${query}` : ""}`);
}
