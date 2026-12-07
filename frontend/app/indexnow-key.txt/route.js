import { SITE_INDEXABLE } from "../../lib/seo";
import { API_BASE_URL } from "../../lib/api";

export const dynamic = "force-dynamic";
const validKey = (key) => /^[a-zA-Z0-9-]{8,128}$/.test(key || "");

export async function GET() {
  if (!SITE_INDEXABLE) return new Response(null, { status: 404 });

  let key = process.env.INDEXNOW_KEY;
  if (!validKey(key)) {
    try {
      const response = await fetch(`${API_BASE_URL}/indexnow-key.txt`, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) key = await response.text();
    } catch {
      return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  if (!validKey(key)) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

  return new Response(key, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
