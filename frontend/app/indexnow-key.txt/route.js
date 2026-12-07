import { SITE_INDEXABLE } from "../../lib/seo";

export const dynamic = "force-dynamic";

export function GET() {
  const key = process.env.INDEXNOW_KEY;
  if (!SITE_INDEXABLE || !/^[a-zA-Z0-9-]{8,128}$/.test(key || "")) {
    return new Response(null, { status: 404 });
  }
  return new Response(key, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}
