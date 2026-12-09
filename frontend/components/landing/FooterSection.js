import Link from "next/link";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "../../lib/seo";
import {
  ArrowRight,
  ExternalLink,
  Heart,
  Mail,
} from "lucide-react";

const contactInfo = [
  { Icon: Mail, text: SUPPORT_EMAIL, href: SUPPORT_MAILTO },
];

const footerLinks = [
  {
    title: "Product",
    links: [
      { label: "Find Mentors", href: "/find-mentors" },
      { label: "Become a Mentor", href: "/auth?mode=register" },
      { label: "Mock Interviews", href: "/mba-mock-interviews" },
      { label: "CAT Mentorship", href: "/cat-mentorship" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Resources", href: "/resources" },
      { label: "IIM Interview Guide", href: "/resources/iim-interview-preparation" },
      { label: "CAT Mock Analysis", href: "/cat-mock-analysis" },
      { label: "FAQs", href: "/faq" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Us", href: "/about" },
      { label: "Contact Us", href: SUPPORT_MAILTO },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy-policy" },
      { label: "Terms of Service", href: "/terms-of-service" },
      { label: "Refund Policy", href: "/refund-policy" },
      { label: "Cookie Policy", href: "/cookie-policy" },
    ],
  },
];

function BrandMark() {
  return (
    <div
      className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-lg border-2 border-black/80 bg-[#F9C41A] shadow-[3px_3px_0px_0px_rgba(255,255,255,0.2)]"
      aria-hidden="true"
    >
      <span className="text-[0.95rem] font-extrabold leading-none tracking-tight text-[#0d0d0f]">PS</span>
    </div>
  );
}

export default function FooterSection() {
  return (
    <>
      <div
        className="h-1.5 w-full bg-linear-to-r from-[#F59E0B] via-[#FFB800] to-[#5061E4]"
        aria-hidden
      />
      <footer data-replay-public-copy="" className="bg-[#2d2d2d] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 sm:pt-16 pb-10 sm:pb-12 lg:px-10">
          <div className="grid gap-10 sm:gap-12 lg:grid-cols-2 lg:gap-16 xl:gap-24">
            <div>
              <Link href="/" className="inline-flex items-center gap-3">
                <BrandMark />
                <div className="flex flex-col">
                  <span className="text-xl sm:text-[1.35rem] font-bold leading-tight tracking-[-0.03em] text-white">
                    PeerSupport
                  </span>
                  <span className="text-xs sm:text-sm font-medium text-gray-400">CAT and MBA mentorship</span>
                </div>
              </Link>

              <p className="mt-4 sm:mt-6 max-w-md text-xs sm:text-sm leading-relaxed text-gray-400">
                Browse individual CAT mentorship and MBA mock interview sessions, and compare mentor profiles before booking.
              </p>

              <div className="mt-6 sm:mt-8 flex flex-col gap-3">
                {contactInfo.map((item) => {
                  const ContactIcon = item.Icon;
                  return (
                    <div key={item.text} className="flex items-center gap-3 text-xs sm:text-sm text-gray-300 min-w-0">
                      <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg border border-gray-600/80 bg-[#2d2d2d] text-gray-400">
                        <ContactIcon size={16} strokeWidth={2} aria-hidden />
                      </span>
                      {item.href ? (
                        <a href={item.href} className="transition-colors hover:text-white truncate">
                          {item.text}
                        </a>
                      ) : (
                        <span className="truncate">{item.text}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">Review your next CAT mock</h3>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-gray-400">
                Use the free worksheet to review VARC, DILR, and QA and decide what to change before the next test.
              </p>
              <Link href="/cat-mock-analysis"
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-white bg-[#F9C41A] px-5 py-2.5 text-sm font-bold text-[#0d0d0f] transition-colors hover:bg-[#FFCA33]"
              >
                View mock-analysis guide <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
          <hr className="border-gray-700/80" />
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-12 lg:px-10">
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 sm:gap-8">
            {footerLinks.map((section) => (
              <div key={section.title} className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold text-[#F9C41A] truncate">{section.title}</h4>
                <ul className="mt-3 sm:mt-4 flex flex-col gap-2.5">
                  {section.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-xs sm:text-sm text-gray-400 transition-colors hover:text-white break-words"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
          <hr className="border-gray-700/80" />
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 lg:px-10">
          <div className="flex flex-col items-center justify-between gap-4 text-xs text-gray-500 sm:flex-row sm:gap-6">
            <p className="text-center sm:text-left">© 2026 PeerSupport. All rights reserved.</p>
            <p className="inline-flex items-center justify-center gap-1 text-center">
              Made with{" "}
              <Heart className="inline-block h-3.5 w-3.5 fill-red-400 text-red-400" strokeWidth={2} aria-hidden />
              {" "}
              in India
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5 sm:justify-end">
              <a href="/sitemap.xml" className="inline-flex items-center gap-1 transition-colors hover:text-white">
                Sitemap
                <ExternalLink size={12} strokeWidth={2} className="shrink-0" aria-hidden />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
