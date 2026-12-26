"use client";

// Adapted from DevClub UI Project Reveal for mentor records.
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ChevronRight, X } from "lucide-react";
import { cn } from "./classNames";

gsap.registerPlugin(useGSAP);

function createSpring(stiffness, damping, mass) {
  const frequency = Math.sqrt(stiffness / mass);
  const decay = damping / (2 * mass);
  const omega = Math.sqrt(frequency * frequency - decay * decay);
  const duration = 8 / decay;
  const response = (time) => 1 - Math.exp(-decay * time) *
    (Math.cos(omega * time) + (decay / omega) * Math.sin(omega * time));

  return { duration, ease: (progress) => response(progress * duration) / response(duration) };
}

const spring = createSpring(340, 34, 1);

function Portrait({ item, className }) {
  const [failed, setFailed] = useState(false);
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center overflow-hidden rounded-lg bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300", className)}>
      {item.image && !failed
        ? <img src={item.image} alt="" draggable={false} className="size-full object-cover" onError={() => setFailed(true)} />
        : item.title.charAt(0).toUpperCase()}
    </span>
  );
}

export function ProjectReveal({ items, renderDetails }) {
  const [selection, setSelection] = useState(null);
  const listRef = useRef(null);
  const highlightRef = useRef(null);
  const panelRef = useRef(null);
  const overlayRef = useRef(null);
  const closeRef = useRef(null);
  const lastTrigger = useRef(null);
  const [portalContainer, setPortalContainer] = useState(null);
  const item = selection ? items.find(({ id }) => id === selection.id) : null;

  useEffect(() => {
    if (selection && !item) setSelection(null);
  }, [selection, item]);

  function highlight(row) {
    const target = highlightRef.current;
    if (!target) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!row) {
      gsap.to(target, { autoAlpha: 0, duration: reduced ? 0 : 0.12, overwrite: true });
      return;
    }

    const { left, top } = listRef.current.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    const geometry = { x: bounds.left - left, y: bounds.top - top, width: bounds.width, height: bounds.height };
    if (!Number(gsap.getProperty(target, "opacity"))) gsap.set(target, geometry);
    gsap.to(target, { ...geometry, autoAlpha: 1, duration: reduced ? 0 : 0.23, ease: spring.ease, overwrite: true });
  }

  useGSAP(() => {
    const panel = panelRef.current;
    if (!selection || !panel || !overlayRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const origin = selection.bounds;
    const destination = panel.getBoundingClientRect();
    const translateX = origin.left + origin.width / 2 - (destination.left + destination.width / 2);
    const translateY = origin.top + origin.height / 2 - (destination.top + destination.height / 2);

    gsap.fromTo(panel, {
      x: translateX, y: translateY, scale: 0.9, opacity: 0.3,
    }, {
      x: 0, y: 0, scale: 1, opacity: 1, ...spring, clearProps: "transform,opacity",
    });
    gsap.fromTo(overlayRef.current, { opacity: 0 }, { opacity: 1, duration: 0.22 });
  }, { dependencies: [selection], revertOnUpdate: true });

  return (
    <Dialog.Root open={Boolean(item)} onOpenChange={(open) => { if (!open) setSelection(null); }}>
      {items.length > 0 && <ul
        ref={listRef}
        aria-label="Mentors"
        onPointerLeave={() => highlight(null)}
        className="relative isolate overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
      >
        <li ref={highlightRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-0 bg-zinc-100 dark:bg-white/5" style={{ opacity: 0, visibility: "hidden" }} />
        {items.map((mentor) => (
          <li key={mentor.id} className="relative border-b border-zinc-100 last:border-b-0 dark:border-zinc-800">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={item?.id === mentor.id}
              className="group flex min-h-[4.5rem] w-full items-center gap-3 px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 sm:gap-4 sm:px-5"
              onPointerEnter={(event) => { if (event.pointerType !== "touch") highlight(event.currentTarget); }}
              onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) highlight(event.currentTarget); }}
              onBlur={() => highlight(null)}
              onClick={(event) => {
                lastTrigger.current = event.currentTarget;
                setPortalContainer(event.currentTarget.closest(".admin-shell") ?? document.body);
                setSelection({ id: mentor.id, bounds: event.currentTarget.getBoundingClientRect() });
                highlight(null);
              }}
            >
              <Portrait key={mentor.image} item={mentor} className="size-10 text-sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{mentor.title}</span>
                <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">{mentor.subtitle}</span>
              </span>
              {mentor.status}
              <ChevronRight size={16} className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>}
      {item && (
        <Dialog.Portal container={portalContainer}>
          <Dialog.Overlay ref={overlayRef} className="fixed inset-0 z-[60] bg-zinc-950/50" />
          <div className="pointer-events-none fixed inset-0 z-[61] grid place-items-center p-2.5 sm:p-6">
            <Dialog.Content
              ref={panelRef}
              onOpenAutoFocus={(event) => { event.preventDefault(); closeRef.current?.focus({ preventScroll: true }); }}
              onCloseAutoFocus={(event) => {
                const trigger = lastTrigger.current;
                if (!trigger?.isConnected) return;
                event.preventDefault();
                trigger.focus({ preventScroll: true });
              }}
              className="pointer-events-auto flex max-h-[calc(100dvh-1.25rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 sm:max-h-[calc(100dvh-3rem)]"
            >
              <header className="flex shrink-0 items-start gap-3 border-b border-zinc-200 px-4 py-4 dark:border-zinc-800 sm:gap-4 sm:px-6">
                <Portrait key={item.image} item={item} className="size-11 text-base" />
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="truncate text-lg font-semibold tracking-tight">{item.title}</Dialog.Title>
                  <Dialog.Description className="break-all text-xs text-zinc-500 dark:text-zinc-400">{item.subtitle}</Dialog.Description>
                </div>
                <Dialog.Close asChild>
                  <button ref={closeRef} type="button" aria-label="Close mentor details" className="grid size-8 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-zinc-800">
                    <X size={17} aria-hidden="true" />
                  </button>
                </Dialog.Close>
              </header>
              <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
                {renderDetails(item)}
              </div>
            </Dialog.Content>
          </div>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}
