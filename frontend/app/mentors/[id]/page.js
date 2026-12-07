import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "../../../components/public/Breadcrumbs";
import PublicShell from "../../../components/public/PublicShell";
import { resolveUploadUrl } from "../../../lib/api";
import { getPublicContent } from "../../../lib/publicContent";
import { absoluteUrl, JsonLd, mentorProfilePath, pageMetadata, summarize } from "../../../lib/seo";

export const dynamic = "force-dynamic";

async function getMentor(id) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
  const data = await getPublicContent(`/mentors/search-profiles/${encodeURIComponent(id)}`, true);
  if (!data?.profile) notFound();
  return data.profile;
}

export async function generateMetadata({ params }) {
  const mentor = await getMentor(params.id);
  return pageMetadata({
    path: mentorProfilePath(mentor.id),
    title: `${mentor.name} — MBA Mentor`,
    description: summarize(mentor.bio) || `See ${mentor.name}'s expertise and mentoring sessions on PeerSupport.`,
    image: resolveUploadUrl(mentor.image) || undefined,
    type: "profile",
  });
}

const formatInr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export default async function PublicMentorProfile({ params }) {
  const mentor = await getMentor(params.id);
  const path = mentorProfilePath(mentor.id);
  const photo = resolveUploadUrl(mentor.image);
  const bookingPath = `/mentee/book/${encodeURIComponent(mentor.id)}`;
  const expertise = [...new Set(mentor.expertise || [])];
  const breadcrumbs = [
    { label: "Home", path: "/" },
    { label: "Find mentors", path: "/find-mentors" },
    { label: mentor.name, path },
  ];
  return (
    <PublicShell>
      <Breadcrumbs items={breadcrumbs} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        url: absoluteUrl(path),
        dateCreated: mentor.createdAt,
        dateModified: mentor.updatedAt,
        mainEntity: {
          "@type": "Person",
          name: mentor.name,
          description: mentor.bio,
          url: absoluteUrl(path),
          ...(photo && { image: photo }),
          ...(expertise.length > 0 && { knowsAbout: expertise }),
        },
      }} />
      <article className="space-y-8">
        <header className="flex flex-wrap items-center gap-5 border-b border-gray-100 pb-6">
          {photo && <img src={photo} alt={`Portrait of ${mentor.name}`} width={88} height={88}
            className="h-[88px] w-[88px] rounded-full border border-gray-200 object-cover" decoding="async" />}
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900">{mentor.name}</h1>
            <p className="mt-1 text-gray-600">PeerSupport mentor{mentor.mbaCollege && ` · ${mentor.mbaCollege}`}</p>
          </div>
        </header>
        {mentor.bio && (
          <section>
            <h2 className="text-xl font-bold text-gray-900">About {mentor.name.split(" ")[0]}</h2>
            <p className="mt-3 whitespace-pre-line leading-7 text-gray-700">{mentor.bio}</p>
          </section>
        )}
        {expertise.length > 0 && (
          <section>
            <h2 className="text-xl font-bold text-gray-900">Mentoring topics</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {expertise.map((topic) => <li key={topic} className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-800">{topic}</li>)}
            </ul>
          </section>
        )}
        {(mentor.mbaCollege || mentor.undergraduateCollege) && (
          <section>
            <h2 className="text-xl font-bold text-gray-900">Education</h2>
            <ul className="mt-3 space-y-1 text-gray-700">
              {mentor.mbaCollege && <li>MBA or postgraduate studies · {mentor.mbaCollege}{mentor.mbaGraduationYear && ` · ${mentor.mbaGraduationYear}`}</li>}
              {mentor.undergraduateCollege && <li>Undergraduate studies · {mentor.undergraduateCollege}{mentor.undergraduateGraduationYear && ` · ${mentor.undergraduateGraduationYear}`}</li>}
            </ul>
          </section>
        )}
        <section>
          <h2 className="text-xl font-bold text-gray-900">Sessions and prices</h2>
          {mentor.services.length ? (
            <>
              <ul className="mt-4 space-y-3">
                {mentor.services.map((service) => (
                  <li key={service.id} className="rounded-lg border border-gray-200 p-4">
                    <h3 className="font-semibold text-gray-900">{service.title || "Mentoring session"}</h3>
                    <p className="mt-1 text-sm text-gray-600">{service.durationMinutes} minutes · {formatInr.format(service.price)}</p>
                    {service.description && <p className="mt-2 text-sm leading-6 text-gray-700">{service.description}</p>}
                  </li>
                ))}
              </ul>
              <Link href={bookingPath} className="mt-5 inline-flex rounded-lg bg-[#5061E4] px-5 py-2.5 font-semibold text-white hover:bg-[#4453cc]">
                View slots and book
              </Link>
              <p className="mt-2 text-sm text-gray-600">Sign in to choose a slot.</p>
            </>
          ) : <p className="mt-3 text-gray-600">This mentor has no sessions listed. <Link href="/find-mentors" className="font-semibold text-indigo-700 hover:underline">Browse other mentors.</Link></p>}
        </section>
      </article>
    </PublicShell>
  );
}
