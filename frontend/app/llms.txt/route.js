import { publicDiscoveryPages } from "../../lib/publicDiscovery";
import { absoluteUrl, SITE_DESCRIPTION, SITE_INDEXABLE, SITE_NAME } from "../../lib/seo";

export function GET() {
  if (!SITE_INDEXABLE) return new Response(null, { status: 404 });

  const sections = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "## Mentorship and preparation",
    "",
    ...publicDiscoveryPages.map(({ title, path, description }) =>
      `- [${title}](${absoluteUrl(path)}): ${description}`),
    "",
  ];

  return new Response(sections.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
