import { editorialGuides } from "./editorialGuides";

export const SITE_NAME = "PeerSupport";
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://peersupport.space").origin;
export const SITE_DESCRIPTION = "PeerSupport offers one-to-one CAT mentorship, MBA mock interviews and preparation resources for applicants in India.";
export const SITE_INDEXABLE = process.env.NEXT_PUBLIC_SITE_INDEXABLE !== "false" &&
  process.env.VERCEL_ENV !== "preview";

export const PUBLIC_ROUTES = [
  "/",
  "/about",
  "/cat-mentorship",
  "/mba-mock-interviews",
  "/find-mentors",
  "/resources",
  ...Object.values(editorialGuides).map(({ path }) => path),
  "/faq",
  "/privacy-policy",
  "/terms-of-service",
  "/refund-policy",
  "/cookie-policy",
];

export const PRIVATE_PATHS = ["/admin", "/mentee", "/mentees", "/mentor", "/meeting", "/onboarding", "/api"];

export const absoluteUrl = (path) => new URL(path, SITE_URL).href;
export const mentorProfilePath = (id) => `/mentors/${encodeURIComponent(id)}`;
export const resourcePath = (slug) => `/resources/${encodeURIComponent(slug)}`;
export const ORGANIZATION_ID = absoluteUrl("/#organization");

const socialTitle = (title) => `${title} | ${SITE_NAME}`;

export function pageMetadata({ path, title, description, image, type = "website", ...details }) {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: "en_IN",
      title: socialTitle(title),
      description,
      url: absoluteUrl(path),
      ...(image && { images: [image] }),
      ...details,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: socialTitle(title),
      description,
      ...(image && { images: [image] }),
    },
  };
}

export function summarize(text, max = 155) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const boundary = clean.lastIndexOf(" ", max - 1);
  return clean.slice(0, boundary > max / 2 ? boundary : max - 1).trimEnd() + "…";
}

export const organizationJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  areaServed: { "@type": "Country", name: "India" },
});

export const websiteJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": absoluteUrl("/#website"),
  name: SITE_NAME,
  url: SITE_URL,
  inLanguage: "en-IN",
  publisher: { "@id": ORGANIZATION_ID },
});

export function breadcrumbJsonLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(({ label, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: label,
      item: absoluteUrl(path),
    })),
  };
}

export function JsonLd({ data }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
