import { readPublicIndex } from "../../lib/publicContent";
import { latestArticles } from "../../lib/resourceCatalog";
import { absoluteUrl, BLOG_FEED_URL, resourcePath, SITE_INDEXABLE, SITE_NAME } from "../../lib/seo";

export const revalidate = 300;

// RSS text can contain CMS punctuation, markup and invalid XML control characters.
function xml(value) {
  return String(value)
    .replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function item(post) {
  const url = xml(absoluteUrl(resourcePath(post.slug)));
  return `    <item>
      <title>${xml(post.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>
      ${post.authorName ? `<dc:creator>${xml(post.authorName)}</dc:creator>` : ""}
      ${post.excerpt ? `<description>${xml(post.excerpt)}</description>` : ""}
    </item>`;
}

export async function GET() {
  if (!SITE_INDEXABLE) return new Response(null, { status: 404 });

  const data = await readPublicIndex("/content/posts?limit=30");
  const published = (data?.posts || []).filter(post =>
    post.status === "PUBLISHED" && post.publishedAt && Date.parse(post.publishedAt) <= Date.now()
  );
  const articles = latestArticles(published, 30);
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${xml(SITE_NAME)} MBA articles</title>
    <link>${xml(absoluteUrl("/resources"))}</link>
    <atom:link href="${BLOG_FEED_URL}" rel="self" type="application/rss+xml" />
    <description>Practical guidance on CAT preparation, business school applications and MBA interviews.</description>
    <language>en-IN</language>
${articles.map(item).join("\n")}
  </channel>
</rss>`;

  return new Response(rss, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
