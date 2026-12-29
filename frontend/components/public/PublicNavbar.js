"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import HeaderAuthButton from "../auth/HeaderAuthButton";
import SiteWordmark from "./SiteWordmark";
import brand from "../../app/landingTheme.module.css";
import styles from "./PublicNavbar.module.css";

const navigation = [
  { label: "Find Your Mentor", href: "/find-mentors", relatedPath: "/mentors" },
  { label: "Our Services", href: "/services" },
  { label: "Preparation Hub", href: "/resources", relatedPath: "/student-stories" },
  { label: "Notice Board", href: "/notice-board" },
];

export default function PublicNavbar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const toggle = useRef(null);
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  function handleKeyDown(event) {
    if (event.key !== "Escape" || !menuOpen) return;
    closeMenu();
    toggle.current?.focus();
  }

  return (
    <header className={`${brand.theme} ${styles.header}`} onKeyDown={handleKeyDown}>
      <SiteWordmark onClick={closeMenu} />
      <button
        ref={toggle}
        type="button"
        className={styles.menuToggle}
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        aria-controls={menuId}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
      </button>
      <nav id={menuId} aria-label="Main navigation" className={styles.nav} data-open={menuOpen} data-replay-public-copy="">
        {navigation.map(({ label, href, relatedPath }) => {
          const current = pathname === href;
          const active = current || pathname?.startsWith(href + "/")
            || (relatedPath && (pathname === relatedPath || pathname?.startsWith(relatedPath + "/")));
          return (
            <Link key={href} href={href} aria-current={current ? "page" : undefined}
              data-active={active ? "" : undefined} onClick={closeMenu}>
              <span>{label}</span>
              <span className={styles.boldWidth} aria-hidden="true">{label}</span>
            </Link>
          );
        })}
        <Link href="/cookie-policy#replay-preference" scroll={pathname === "/cookie-policy"} className={styles.mobileCookies} onClick={closeMenu}>
          Cookie settings
        </Link>
      </nav>
      <div className={styles.account} data-replay-private="">
        <HeaderAuthButton className={styles.control} checkSession={pathname !== "/auth" && pathname !== "/onboarding"} onClick={closeMenu} />
      </div>
    </header>
  );
}
