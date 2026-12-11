"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { LockKeyhole, LogOut, Menu, X } from "lucide-react";
import SiteWordmark from "../public/SiteWordmark";
import brand from "../../app/landingTheme.module.css";
import useAuthStore from "../../store/useAuthStore";

export default function WorkspaceNavigation({ role, items, activePath, homeHref }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggle = useRef(null);
  const closeButton = useRef(null);
  const logout = useAuthStore((state) => state.logout);

  useEffect(() => {
    if (open) closeButton.current?.focus();
  }, [open]);

  function closeMenu() {
    setOpen(false);
    toggle.current?.focus();
  }

  return (
    <>
      <header className={`${brand.theme} flex min-h-[var(--nav-height)] shrink-0 items-center justify-between border-b border-[var(--rule)] bg-[var(--paper)] px-4 text-[var(--ink)] md:hidden`}>
        <SiteWordmark href={homeHref} />
        <button
          ref={toggle}
          type="button"
          aria-label={`Open ${role.toLowerCase()} navigation`}
          aria-controls={menuId}
          aria-expanded={open}
          className="grid size-11 place-items-center border border-[var(--rule)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          onClick={() => setOpen(true)}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      </header>

      <aside
        id={menuId}
        className={`${brand.theme} fixed inset-y-0 left-0 z-50 flex w-64 max-w-[90vw] shrink-0 flex-col border-r border-[var(--rule)] bg-[var(--paper)] text-[var(--ink)] motion-safe:transition-transform md:visible md:static md:translate-x-0 ${open ? "visible translate-x-0" : "invisible -translate-x-full"}`}
        onKeyDown={(event) => {
          if (open && event.key === "Escape") closeMenu();
        }}
      >
        <div className="flex min-h-[var(--nav-height)] shrink-0 items-center justify-between border-b border-[var(--rule)] px-4">
          <SiteWordmark href={homeHref} onClick={() => setOpen(false)} />
          <button
            ref={closeButton}
            type="button"
            aria-label="Close navigation"
            className="grid size-11 place-items-center text-[var(--accent)] focus-visible:outline-2 md:hidden"
            onClick={closeMenu}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label={`${role} navigation`} className="grid flex-1 content-start gap-1 overflow-y-auto px-3 py-4">
          {items.map(({ href, label, icon: Icon, locked }) => {
            const current = activePath === href;
            const active = current || activePath?.startsWith(href + "/");
            const itemClass = "flex min-h-11 items-center gap-3 border-s-2 px-3 py-2 text-sm font-bold";
            return locked ? (
              <div key={href} className={`${itemClass} border-transparent text-[var(--accent)]`}>
                <Icon size={18} aria-hidden="true" />
                {label}
                <LockKeyhole size={14} aria-label="Locked" className="ms-auto shrink-0" />
              </div>
            ) : (
              <Link key={href} href={href} aria-current={current ? "page" : undefined} onClick={() => setOpen(false)}
                className={`${itemClass} motion-safe:transition-colors ${active ? "border-[var(--soft)] bg-[var(--ink)] text-[var(--paper)]" : "border-transparent hover:border-[var(--soft)] hover:bg-[color-mix(in_srgb,var(--soft)_22%,transparent)]"}`}>
                <Icon size={18} aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-[var(--rule)] p-3">
          <button type="button" onClick={() => void logout().catch(() => {})}
            className="flex min-h-11 w-full items-center gap-3 border border-[var(--rule)] px-3 text-sm font-bold hover:border-[var(--accent)] hover:text-[var(--accent)]">
            <LogOut size={18} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {open && <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/45 md:hidden" onClick={closeMenu} />}
    </>
  );
}
