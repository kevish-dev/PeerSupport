import { absoluteUrl, PRIVATE_PATHS, SITE_INDEXABLE, SITE_URL } from "../../lib/seo";

const userAgents = [
  "*",
  "OAI-SearchBot",
  "GPTBot",
  "ChatGPT-User",
  "Google-Extended",
  "Claude-Web",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "anthropic-ai",
  "CCBot",
  "Omgili",
  "Omgilibot",
];

export function GET() {
  const lines = SITE_INDEXABLE ? [
    "# https://www.robotstxt.org/robotstxt.html",
    ...userAgents.map((agent) => `User-agent: ${agent}`),
    ...PRIVATE_PATHS.flatMap((path) => [
      `Disallow: ${path}$`,
      `Disallow: ${path}/`,
      `Disallow: ${path}?`,
    ]),
    "Allow: /",
    "",
    "# Sitemap",
    `Sitemap: ${absoluteUrl("/sitemap.xml")}`,
    "",
    "# Machine-readable site information",
    `Host: ${SITE_URL}`,
    `# Site context: ${absoluteUrl("/context.json")}`,
    `# LLM overview: ${absoluteUrl("/llms.txt")}`,
  ] : ["User-agent: *", "Disallow: /"];

  return new Response(`${lines.join("\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
