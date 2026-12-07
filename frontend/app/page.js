import { Suspense } from "react";
import HeroSection from "../components/landing/HeroSection";
import FeaturedMentorSection from "../components/landing/FeaturedMentorSection";
import CuratedServicesSection from "../components/landing/CuratedServicesSection";
import ProblemsSolutionsSection from "../components/landing/ProblemsSolutionsSection";
import CommunitySection from "../components/landing/CommunitySection";
import TestimonialsSection from "../components/landing/TestimonialsSection";
import FooterSection from "../components/landing/FooterSection";
import { JsonLd, organizationJsonLd, pageMetadata, SITE_DESCRIPTION, websiteJsonLd } from "../lib/seo";

export const metadata = pageMetadata({
  path: "/",
  title: "1-on-1 CAT Mentorship and MBA Mock Interviews",
  description: SITE_DESCRIPTION,
});
export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main id="about" className="min-h-screen scroll-mt-24 bg-[#FFFFFF]  text-[#0d0d0f]">
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />
      <HeroSection />
      <Suspense fallback={null}><FeaturedMentorSection /></Suspense>
      <CuratedServicesSection />
      <CommunitySection />
      <TestimonialsSection />
      <ProblemsSolutionsSection />
      <FooterSection />
    </main>
  );
}
