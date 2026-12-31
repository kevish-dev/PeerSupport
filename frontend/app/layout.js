import "@fontsource-variable/space-grotesk";
import "./globals.css";
import { API_BASE_URL } from "../lib/apiBaseUrl";
import AppToaster from "../components/ui/AppToaster";
import MaintenanceBanner from "../components/ui/MaintenanceBanner";
import UserExperienceTelemetry from "../components/observability/UserExperienceTelemetry";
import { SITE_NAME, SITE_URL, SITE_DESCRIPTION, SITE_INDEXABLE } from "../lib/seo";

const apiOrigin = /^https?:\/\//.test(API_BASE_URL) ? new URL(API_BASE_URL).origin : null;

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | CAT Mentorship and MBA Mock Interviews`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48 64x64" },
      { url: "/brand/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: { url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
    other: { rel: "mask-icon", url: "/brand/mask-icon.svg", color: "#421f46" },
  },
  robots: SITE_INDEXABLE
    ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } }
    : { index: false, follow: false },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF5F0",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {apiOrigin && <link rel="preconnect" href={apiOrigin} crossOrigin="use-credentials" />}
      </head>
      <body>
        <UserExperienceTelemetry />
        <MaintenanceBanner />
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
