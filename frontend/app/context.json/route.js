import { publicDiscoveryPages } from "../../lib/publicDiscovery";
import { absoluteUrl, SITE_DESCRIPTION, SITE_INDEXABLE, SITE_NAME, SITE_URL } from "../../lib/seo";

export function GET() {
  if (!SITE_INDEXABLE) return new Response(null, { status: 404 });

  return Response.json({
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    audience: "CAT and MBA applicants in India",
    language: "en-IN",
    sitemap: absoluteUrl("/sitemap.xml"),
    llms: absoluteUrl("/llms.txt"),
    pages: publicDiscoveryPages.map(({ title, path, description }) => ({
      title,
      description,
      url: absoluteUrl(path),
    })),
  });
}
