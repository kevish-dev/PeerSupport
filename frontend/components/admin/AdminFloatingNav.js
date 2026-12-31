"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { adminNavItems, normalizeAdminPath } from "./adminNavigation";
import { GooeyNav } from "./devclub/gooey-nav";
import useAuthStore from "../../store/useAuthStore";
import useAdminTheme from "../../store/useAdminTheme";

export default function AdminFloatingNav() {
  const pathname = normalizeAdminPath(usePathname());
  const { logout, user } = useAuthStore();
  const dark = useAdminTheme((state) => state.theme === "dark");
  const items = adminNavItems(user?.role);
  const active = items.findIndex(({ href }) => pathname === href || pathname.startsWith(`${href}/`));

  return (
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-zinc-200 bg-white/95 p-1.5 shadow-md shadow-zinc-950/5 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
      <Link href="/" aria-label="PeerSupport home" className="grid size-9 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-500">
        <img src={dark ? "/brand/tile-light.svg" : "/brand/tile-dark.svg"} width={32} height={32} alt="" />
      </Link>
      <GooeyNav
        aria-label="Staff navigation"
        size="sm"
        color="monochrome"
        activeColor="var(--admin-accent)"
        radius={8}
        activeLabelColor="#ffffff"
        separation={8}
        value={active}
        items={items.map(({ key, label, href, icon: Icon }) => ({
          id: `staff-navigation-${key}`,
          label,
          href,
          icon: <Icon strokeWidth={1.8} aria-hidden="true" />,
        }))}
      />
      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
        onClick={() => void logout().catch(() => {})}
      >
        <LogOut size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
