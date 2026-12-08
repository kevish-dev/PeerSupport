// Adapted from DevClub UI access-request (https://ui.devclubxnst.com).
"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Check, LoaderCircle, X } from "lucide-react";
import { cn } from "./classNames";
gsap.registerPlugin(useGSAP);
const actionClass = "relative flex min-h-7 w-16 min-w-16 cursor-pointer items-center justify-center gap-1 rounded-full border px-2 text-[11px] leading-4 font-medium outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-wait disabled:opacity-50 pointer-coarse:min-h-10 dark:focus-visible:ring-offset-[#171717]";
export function AccessRequestRow({ entry, expanded, disabled, reduced, onDecision, onExit, }) {
    const rowRef = useRef(null);
    const rejectButtonRef = useRef(null);
    const reasonRef = useRef(null);
    const callbacksRef = useRef(onExit);
    const reasonId = useId();
    const [showReason, setShowReason] = useState(false);
    const [reason, setReason] = useState("");
    const { person, phase, decision, error } = entry;
    const leaving = phase === "decided" || phase === "removing";
    const busy = phase === "pending";
    useEffect(() => {
        if (showReason) reasonRef.current?.focus();
    }, [showReason]);
    useGSAP(() => {
        callbacksRef.current = onExit;
    }, { dependencies: [onExit] });
    useGSAP(() => {
        const face = rowRef.current?.querySelector("[data-request-face]");
        if (!face)
            return;
        const duration = reduced ? 0 : 0.18;
        if (leaving) {
            const timeline = gsap.timeline({
                onComplete: () => callbacksRef.current(),
            });
            timeline.to(face, {
                x: reduced ? 0 : decision === "approved" ? 10 : -10,
                autoAlpha: 0,
                scale: reduced ? 1 : 0.98,
                duration: expanded ? duration : 0,
                ease: "power2.in",
            }, expanded && phase === "decided" && !reduced ? 0.25 : 0);
            return;
        }
        gsap.to(face, {
            x: 0,
            autoAlpha: 1,
            scale: 1,
            duration,
            overwrite: "auto",
        });
        if (busy && expanded && !reduced)
            gsap.to("[data-request-spinner]", {
                rotation: 360,
                duration: 0.8,
                repeat: -1,
                ease: "none",
            });
    }, {
        dependencies: [phase, decision, expanded, reduced],
        scope: rowRef,
        revertOnUpdate: true,
    });
    return (<li ref={rowRef} data-request-row={person.id} data-phase={phase} data-decision={decision} className="relative min-w-0 list-none" aria-busy={busy}>
      <div data-request-face className="grid min-h-14 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-2.5 px-4 py-2">
        <span data-request-anchor className="size-8" aria-hidden="true"/>
        <div className="min-w-0">
          <p className="truncate text-[12px] leading-5 font-medium" title={person.name}>
            {person.href ? <Link className="hover:underline" href={person.href}>{person.name}</Link> : person.name}
          </p>
          {person.description && (<p className="truncate text-[10px] leading-4 text-zinc-500 dark:text-zinc-400" title={person.description}>
              {person.description}
            </p>)}
        </div>
        {phase === "decided" ? (<span className={cn("flex items-center gap-1.5 text-[11px] font-medium", decision === "approved"
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-zinc-500 dark:text-zinc-400")}>
            {decision === "approved" ? (<Check size={13} aria-hidden="true"/>) : (<X size={13} aria-hidden="true"/>)}
            {decision === "approved" ? "Approved" : "Rejected"}
          </span>) : (<div className="flex items-center gap-1.5">
            <button type="button" disabled={busy || disabled || leaving} aria-label={`Approve ${person.name}`} onClick={() => onDecision("approved")} className={cn(actionClass, "border-transparent bg-zinc-100 hover:bg-zinc-200 dark:bg-white/10 dark:hover:bg-white/15")}>
              {busy && decision === "approved" ? <LoaderCircle data-request-spinner size={12} aria-hidden="true" /> : "Approve"}
            </button>
            <button ref={rejectButtonRef} type="button" disabled={busy || disabled || leaving} aria-label={`Reject ${person.name}`} aria-expanded={showReason} aria-controls={showReason ? `${reasonId}-form` : undefined} onClick={() => {
                if (showReason) reasonRef.current?.focus();
                else setShowReason(true);
            }} className={cn(actionClass, "border-zinc-200 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100")}>
              Reject
            </button>
          </div>)}
        {showReason && !leaving && (
          <form id={`${reasonId}-form`} className="col-span-full space-y-2 pt-2" onSubmit={(event) => {
              event.preventDefault();
              if (reason.trim() && !busy && !disabled) onDecision("declined", reason.trim());
          }}>
            <label htmlFor={reasonId} className="block text-xs font-semibold">Rejection reason (required)</label>
            <textarea ref={reasonRef} id={reasonId} rows={2} required maxLength={2000} disabled={busy || disabled} value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby={`${reasonId}-hint`} className="block w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-950" />
            <p id={`${reasonId}-hint`} className="text-[11px] text-zinc-500 dark:text-zinc-400">This reason will be emailed to {person.name}.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => {
                  setShowReason(false);
                  setReason("");
                  rejectButtonRef.current?.focus();
              }} className="rounded-lg px-2.5 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">Cancel</button>
              <button type="submit" disabled={busy || disabled || !reason.trim()} className="rounded-lg bg-rose-700 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50">
                {busy && decision === "declined" ? "Rejecting…" : "Confirm rejection"}
              </button>
            </div>
          </form>
        )}
        {error && (<p role="alert" className="col-start-2 col-end-4 pt-1.5 text-[11px] leading-4 text-red-600 dark:text-red-400">
            {error}
          </p>)}
      </div>
    </li>);
}
