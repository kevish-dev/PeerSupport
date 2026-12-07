import "./globals.css";
import AppToaster from "../components/ui/AppToaster";
import MaintenanceBanner from "../components/ui/MaintenanceBanner";
import UserExperienceTelemetry from "../components/observability/UserExperienceTelemetry";
import { SITE_NAME, SITE_URL, SITE_DESCRIPTION, SITE_INDEXABLE } from "../lib/seo";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | CAT Mentorship and MBA Mock Interviews`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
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
  themeColor: "#5061E4",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <UserExperienceTelemetry />
        <MaintenanceBanner />
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
