"use client";

// Animated folder from DevClub UI File Upload (https://ui.devclubxnst.com).
import * as React from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { clsx as cn } from "clsx";
gsap.registerPlugin(useGSAP);
export function UploadIcon({ open, compact = false, accent, }) {
    const iconRef = React.useRef(null);
    const flapRef = React.useRef(null);
    const mouthRef = React.useRef(null);
    const shadowRef = React.useRef(null);
    useGSAP(() => {
        const flap = flapRef.current;
        const mouth = mouthRef.current;
        const shadow = shadowRef.current;
        if (!flap || !mouth || !shadow)
            return;
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const duration = reduceMotion ? 0 : open ? 0.34 : 0.3;
        gsap.to(flap, {
            y: open ? 18 : 0,
            scaleY: open ? 0.58 : 1,
            transformOrigin: "50% 100%",
            duration,
            ease: open ? "back.out(1.7)" : "power3.inOut",
            overwrite: "auto",
        });
        gsap.to(mouth, {
            opacity: open ? 1 : 0,
            y: open ? 0 : 5,
            duration: reduceMotion ? 0 : open ? 0.18 : 0.26,
            ease: "power2.inOut",
            overwrite: "auto",
        });
        gsap.to(shadow, {
            x: open ? 1 : 0,
            y: open ? 2 : 0,
            duration,
            ease: "power3.inOut",
            overwrite: "auto",
        });
    }, { scope: iconRef, dependencies: [open] });
    return (<svg ref={iconRef} viewBox="0 0 128 104" aria-hidden="true" className={cn(compact ? "h-6 w-8" : "h-10 w-14", "overflow-visible")} fill="none">
      <g ref={shadowRef} transform="translate(4 5)" fill="#737373" opacity="0.72">
        <path d="M18 26h34l10 11h48v50H18z"/>
        <path d="M14 43h100l-7 46H21z"/>
      </g>
      <path d="M18 26h34l10 11h48v50H18z" fill="#050505" stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
      <path ref={mouthRef} d="M22 45h84l-6 12H28z" fill={accent} stroke="white" strokeWidth="1.25" opacity="0" style={{ filter: `drop-shadow(0 0 8px ${accent})` }}/>
      <path ref={flapRef} d="M14 43h100l-7 46H21z" fill="#050505" stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
    </svg>);
}
