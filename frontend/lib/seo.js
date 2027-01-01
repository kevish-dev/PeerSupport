import { editorialGuides } from "./editorialGuides";

export const SITE_NAME = "PeerSupport";
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://peersupport.space").origin;
export const SITE_DESCRIPTION = "Prepare for CAT and MBA admissions with one-to-one mentorship, mock interviews, CAT mock analysis and IIM interview preparation guides.";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "hello@peersupport.in";
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;
export const SITE_INDEXABLE = process.env.NEXT_PUBLIC_SITE_INDEXABLE !== "false" &&
  process.env.VERCEL_ENV !== "preview";

export const PUBLIC_ROUTES = [
  "/",
  "/about",
  "/services",
  "/cat-mentorship",
  "/mba-mock-interviews",
  "/find-mentors",
  "/resources",
  "/notice-board",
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
export const mentorCardPath = ({ id, hasSearchProfile }) =>
  hasSearchProfile ? mentorProfilePath(id) : `/mentee/find-mentors/${encodeURIComponent(id)}`;
export const resourcePath = (slug) => `/resources/${encodeURIComponent(slug)}`;
export const ORGANIZATION_ID = absoluteUrl("/#organization");
export const BLOG_FEED_URL = absoluteUrl("/feed.xml");

const socialTitle = (title) => `${title} | ${SITE_NAME}`;

export function pageMetadata({ path, title, description, image, type = "website", robots, blogFeed = false, ...details }) {
  const displayTitle = path === "/" ? `${SITE_NAME} | ${title}` : socialTitle(title);
  return {
    title: path === "/" ? { absolute: displayTitle } : title,
    description,
    ...(robots && { robots }),
    alternates: {
      canonical: path,
      ...(SITE_INDEXABLE && (blogFeed || path === "/") && { types: { "application/rss+xml": BLOG_FEED_URL } }),
    },
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: "en_IN",
      title: displayTitle,
      description,
      url: absoluteUrl(path),
      ...(image && { images: [image] }),
      ...details,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: displayTitle,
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
  "@type": "EducationalOrganization",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl("/brand/peersupport-light-400.png"),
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

export function blogBreadcrumbJsonLd(article) {
  const items = [
    { label: "Home", path: "/" },
    { label: "Blogs", path: "/resources" },
  ];
  if (article) items.push(article);
  return breadcrumbJsonLd(items);
}

export function JsonLd({ data }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
