"use client";

import Link from "next/link";
import PublicNavbar from "./PublicNavbar";
import { cx } from "../ui/kit";

const FOOTER_LINKS = [
  { href: "/find-mentors", label: "Find Mentors" },
  { href: "/cat-mentorship", label: "CAT Mentorship" },
  { href: "/mba-mock-interviews", label: "Mock Interviews" },
  { href: "/resources", label: "Resources" },
  { href: "/faq", label: "Help" },
];

/**
 * Shared layout for public content pages.
 */
export default function PublicShell({ children, title, description, wide = false }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <PublicNavbar />

      <main className="flex-1">
        {(title || description) && (
          <div data-replay-public-copy="" className="border-b border-gray-100">
            <div
              className={cx(
                "mx-auto px-4 py-10 sm:px-6 sm:py-14",
                wide ? "max-w-6xl" : "max-w-4xl"
              )}
            >
              {title && (
                <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 sm:text-3xl">
                  {title}
                </h1>
              )}
              {description && (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-500">
                  {description}
                </p>
              )}
            </div>
          </div>
        )}

        <div className={cx("mx-auto px-4 py-8 sm:px-6 sm:py-10", wide ? "max-w-6xl" : "max-w-4xl")}>
          {children}
        </div>
      </main>

      <footer data-replay-public-copy="" className="border-t border-gray-100 bg-gray-50/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-gray-500 sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} PeerSupport. All rights reserved.</span>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            {[...FOOTER_LINKS, { href: "/about", label: "About" }].map((link) => (
              <Link key={link.href} href={link.href} className="transition-colors hover:text-gray-900">
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
