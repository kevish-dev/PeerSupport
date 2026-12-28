import { retiredBlogs } from "./lib/blogRedirects.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  // Keep `next dev` isolated from `next build`. Running a production build
  // while the dev server is open must not replace its active compiler cache.
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  async redirects() {
    const blogRedirects = Array.from(retiredBlogs, ([oldSlug, currentSlug]) => ({
      source: `/resources/${oldSlug}`,
      destination: `/resources/${currentSlug}`,
      permanent: true,
    }));
    if (process.env.VERCEL_ENV === "preview" || process.env.NEXT_PUBLIC_SITE_INDEXABLE === "false") return blogRedirects;
    const canonical = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://peersupport.space");
    const aliases = (process.env.SEO_REDIRECT_HOSTS || "").split(",").map((host) => host.trim().toLowerCase());
    const hostRedirects = [...new Set(aliases)].filter((host) => host !== canonical.hostname && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host))
      .map((host) => ({
        source: "/:path*",
        has: [{ type: "host", value: host.replaceAll(".", "\\.") }],
        destination: `${canonical.origin}/:path*`,
        permanent: true,
      }));
    return [...hostRedirects, ...blogRedirects];
  },
  async headers() {
    const privateRoutes = ["/auth", "/admin", "/mentee", "/mentees", "/mentor", "/meeting", "/onboarding"];
    return privateRoutes.map((path) => ({
      source: `${path}/:rest*`,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }));
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
};

export default nextConfig;
