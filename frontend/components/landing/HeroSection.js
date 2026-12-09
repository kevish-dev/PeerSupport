"use client";

import { useState } from "react";
import Link from "next/link";
import HeaderAuthButton from "../auth/HeaderAuthButton";
import BecomeMentorHeroButton from "./BecomeMentorHeroButton";
import HighlightPill from "../ui/HighlightPill";
import PillButton from "../ui/PillButton";

import { ArrowRight, Sparkles, Menu, X } from "lucide-react";

const navItems = [
  { label: "Find Mentors", href: "/find-mentors" },
  { label: "Services", href: "#services" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "About", href: "/about" },
];

const BRAND_BG = "#FDF5F3";

function BrandMark() {
  return (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] border-[3px] border-[#1a1a1a] bg-[#2563eb]"
      aria-hidden="true"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M6 6L18 18M18 6L6 18"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

function MentorCardIllustration() {
  return (
    <div className="relative flex items-center justify-center py-10 lg:py-4">
      <div className="relative h-69.5 w-52.5">
        {/* Blue card — furthest back */}
        <div
          className="absolute left-27.5 top-2.5 h-69.5 w-52.5 rotate-14 rounded-[26px] border-[3px] border-[#1a1a1a] bg-[#2563eb]"
          style={{ zIndex: 1 }}
        />

        {/* Red card */}
        <div
          className="absolute left-17.5 top-1.5 h-69.5 w-52.5 rotate-[7deg] rounded-[26px] border-[3px] border-[#1a1a1a] bg-[#ef4444]"
          style={{ zIndex: 2 }}
        />

        {/* Peach / tan card */}
        <div
          className="absolute left-8 top-1 h-69.5 w-52.5 rotate-3 rounded-[26px] border-[3px] border-[#1a1a1a] bg-[#f5c6aa]"
          style={{ zIndex: 3 }}
        />

        {/* White front card */}
        <div
          className="absolute left-0 top-0 flex h-69.5 w-52.5 flex-col rounded-[26px] border-[3px] border-[#1a1a1a] bg-white p-5 shadow-[3px_3px_0_0_#1a1a1a]"
          style={{ zIndex: 4 }}
        >
          {/* Avatar circle */}
          <div className="h-14 w-14 shrink-0 rounded-full border-[2.5px] border-[#1a1a1a] bg-[#F9C41A]" />

          {/* Placeholder lines */}
          <div className="mt-5 space-y-2.5">
            <div className="h-2.5 rounded-full bg-gray-200" />
            <div className="h-2.5 w-[82%] rounded-full bg-gray-200" />
            <div className="h-2.5 w-[65%] rounded-full bg-gray-200" />
            <div className="mt-1 h-2 w-[45%] rounded-full bg-gray-100" />
          </div>

          {/* Action pills at bottom */}
          <div className="mt-auto flex gap-2.5">
            <div className="h-8 flex-1 rounded-full border border-gray-200 bg-gray-100" />
            <div className="h-8 flex-1 rounded-full border border-gray-200 bg-gray-100" />
          </div>
        </div>

      </div>
    </div>
  );
}

export default function HeroSection() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <section
      className="flex min-h-screen flex-col"
      style={{ backgroundColor: BRAND_BG }}
    >
      {/* ── HEADER ───────────────────────────────────────── */}
      <header data-replay-public-copy=""
        className="relative z-50 w-full border-b border-black px-4 py-3.5 sm:px-6 lg:px-10"
        style={{ backgroundColor: BRAND_BG }}
      >
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between">
          <Link
            href="/"
            aria-label="PeerSupport home, CAT and MBA mentorship"
            className="flex min-w-0 items-center gap-3 transition-opacity hover:opacity-80"
            onClick={() => setMobileMenuOpen(false)}
          >
            <BrandMark />
            <div className="flex flex-col text-[1.35rem] font-bold leading-[0.95] tracking-[-0.04em] text-[#0d0d0f] sm:text-[1.5rem]">
              <span>PeerSupport</span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            className="hidden items-center justify-center gap-x-6 lg:gap-x-8 text-[0.9rem] font-semibold text-black md:flex"
            aria-label="Primary"
          >
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="transition-opacity hover:opacity-60"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Desktop Auth */}
          <div data-replay-private="" className="hidden md:flex shrink-0 items-center justify-end gap-3">
            <HeaderAuthButton />
          </div>

          {/* Mobile Hamburger Button */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-black bg-white text-black shadow-[3px_3px_0px_0px_#1a1a1a] transition-all hover:bg-neutral-50 active:translate-x-px active:translate-y-px active:shadow-none cursor-pointer"
            >
              {mobileMenuOpen ? <X size={18} strokeWidth={2.5} /> : <Menu size={18} strokeWidth={2.5} />}
            </button>
          </div>
        </div>

        {/* ── COMPACT MOBILE DROPDOWN ─────────────────────── */}
        {mobileMenuOpen && (
          <div className="absolute left-0 top-full w-full border-b-2 border-black bg-[#FDF5F3] px-5 py-4 shadow-lg md:hidden animate-in fade-in slide-in-from-top-2 duration-150">
            <nav className="flex flex-col gap-1 pb-3 border-b border-black/10">
              {navItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-bold text-gray-900 transition-colors hover:bg-black/5"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div data-replay-private="" className="pt-3" onClick={() => setMobileMenuOpen(false)}>
              <HeaderAuthButton />
            </div>
          </div>
        )}
      </header>

      {/* ── HERO BODY ─────────────────────────────────────── */}
      <div className="mx-auto flex w-full flex-1 items-center px-4 py-10 sm:px-6 sm:py-14 lg:px-30">
        <div className="grid w-full items-center gap-10 lg:grid-cols-2 lg:gap-6">
          {/* Left — copy */}
          <div data-replay-public-copy="" className="flex flex-col items-start">
            {/* Badge */}
            <HighlightPill
              text="MBA Mentorship Platform"
              variant="primary"
              icon={<Sparkles size={18} />}
            />

            {/* Heading */}
            <h1 className="mt-5 text-[2.8rem] font-extrabold leading-[1.1] tracking-[-0.03em] text-[#0d0d0f] sm:text-[3.4rem] lg:text-[3.8rem]">
              One-to-one CAT Mentorship and MBA Mock Interviews
            </h1>

            {/* Subtitle */}
            <p className="mt-6 max-w-120 text-base leading-[1.75] text-[#5c5f69] sm:text-[1.05rem]">
              Find a mentor to review your CAT preparation, practise an MBA personal interview, or plan your next step after the exam.
            </p>

            {/* CTA */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PillButton href="/find-mentors" variant="yellow">
                Find Your Mentor
                <ArrowRight size={16} className="ml-2" />
              </PillButton>
              <BecomeMentorHeroButton />
            </div>
          </div>

          {/* Right — illustration */}
          <div className="hidden md:flex items-center justify-center lg:justify-end lg:pr-4">
            <MentorCardIllustration />
          </div>
        </div>
      </div>

    </section>
  );
}
