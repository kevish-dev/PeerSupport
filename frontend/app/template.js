"use client";

import { usePathname } from "next/navigation";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

export default function PageTemplate({ children }) {
  const pathname = usePathname();

  useGSAP(() => {
    // The landing page has its own scroll timelines.
    if (pathname === "/") return;
    const media = gsap.matchMedia();
    media.add("screen and (prefers-reduced-motion: no-preference)", context => {
      context.add("enter", () => {
        const main = document.querySelector("main");
        if (!main) return;
        const workspace = main.id === "mentor-content" || main.id === "mentee-content" || main.closest(".admin-shell");
        // PublicMain already animates public headings, article covers and card grids.
        const targets = main.querySelectorAll(workspace
          ? ":scope > div > :is(header, section, nav, div)"
          : ":scope > div > [data-replay-public-copy] > section, :scope > section, :scope > div > header"
        );
        const visible = Array.from(targets).filter(node => {
          if (node.matches("[data-motion-grid], [data-replay-private], [data-skeleton]")) return false;
          const rect = node.getBoundingClientRect();
          return rect.height && rect.bottom > 0 && rect.top < window.innerHeight;
        }).slice(0, 6);
        if (visible.length) gsap.from(visible, {
          opacity: 0.55, ...(workspace && { y: 6 }), duration: 0.34,
          ease: "power2.out", stagger: 0.04, clearProps: workspace ? "opacity,transform" : "opacity",
        });
      });

      // A session guard can render before <main> exists. Observe only the initial
      // handoff, so later filtering and form edits never replay the page entrance.
      if (!document.querySelector("[data-skeleton]")) {
        context.enter();
        return;
      }
      const pending = new MutationObserver(() => {
        if (document.querySelector("[data-skeleton]")) return;
        pending.disconnect();
        context.enter();
      });
      pending.observe(document.body, { childList: true, subtree: true });
      return () => pending.disconnect();
    });
    return () => media.revert();
  }, { dependencies: [pathname], revertOnUpdate: true });

  return children;
}
