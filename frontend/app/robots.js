import { absoluteUrl, PRIVATE_PATHS, SITE_INDEXABLE } from "../lib/seo";

export default function robots() {
  if (!SITE_INDEXABLE) return { rules: { userAgent: "*", disallow: "/" } };

  return {
    rules: {
      userAgent: ["*", "OAI-SearchBot", "PerplexityBot"],
      allow: "/",
      disallow: PRIVATE_PATHS.flatMap((path) => [`${path}$`, `${path}/`]),
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
