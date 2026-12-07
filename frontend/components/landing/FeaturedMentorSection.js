import Link from "next/link";
import { GraduationCap, UserRound } from "lucide-react";
import { mentorProfilePath } from "../../lib/seo";
import { resolveUploadUrl } from "../../lib/api";
import { readPublicIndex } from "../../lib/publicContent";
import PillButton from "../ui/PillButton";

const accents = ["#5763E6", "#FFB705", "#EF4444"];

function MentorCard({ mentor, index }) {
  const imageUrl = resolveUploadUrl(mentor.image);
  const college = mentor.mbaCollege || mentor.undergraduateCollege;
  const year = mentor.mbaCollege ? mentor.mbaGraduationYear : mentor.undergraduateGraduationYear;

  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-[22px] border-2 border-black bg-white shadow-[3px_3px_0_0_#1a1a1a] sm:border-4">
      <div className="mx-3 mt-3 flex aspect-4/3 items-center justify-center overflow-hidden rounded-xl border-t-8 bg-gray-100"
        style={{ borderColor: accents[index % accents.length] }}>
        {imageUrl ? (
          <img src={imageUrl} alt="" className="h-full w-full object-cover object-top" loading="lazy" />
        ) : <UserRound size={40} className="text-gray-400" aria-hidden="true" />}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl font-extrabold tracking-tight text-[#0d0d0f]">{mentor.name}</h3>
        {college && (
          <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
            <GraduationCap size={16} className="shrink-0 text-[#5763E6]" aria-hidden="true" />
            <span>{college}{year && ` · ${year}`}</span>
          </p>
        )}
        {mentor.bio && <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#5c5f69]">{mentor.bio}</p>}
        <Link href={mentorProfilePath(mentor.id)}
          className="mt-4 w-fit font-bold text-indigo-700 hover:underline">View {mentor.name}’s profile</Link>
      </div>
    </li>
  );
}

export default async function FeaturedMentorSection() {
  // The homepage must respect search profile opt-outs as soon as they take effect.
  const data = await readPublicIndex("/mentors/search-profiles/featured", true);
  if (!data?.profiles?.length) return null;

  return (
    <section aria-labelledby="featured-mentors" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
      <h2 id="featured-mentors" className="text-center text-3xl font-extrabold tracking-tight text-[#0d0d0f] sm:text-4xl">
        Meet PeerSupport mentors
      </h2>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {data.profiles.map((mentor, index) => <MentorCard key={mentor.id} mentor={mentor} index={index} />)}
      </ul>
      <div className="mt-8 flex justify-center">
        <PillButton href="/find-mentors" variant="accent">Explore all mentors</PillButton>
      </div>
    </section>
  );
}
