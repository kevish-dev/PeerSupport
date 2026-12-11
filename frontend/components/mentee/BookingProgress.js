"use client";

import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import styles from "../shared/Workspace.module.css";

const STEPS = ["Session details", "Your information", "Payment"];

export default function BookingProgress({ step }) {
  const current = useRef(null);
  const previous = useRef(step);

  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    current.current?.focus({ preventScroll: true });
    current.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  return (
    <ol className={styles.bookingProgress} aria-label="Booking progress">
      {STEPS.map((label, index) => (
        <li key={label} aria-current={step === index + 1 ? "step" : undefined} data-completed={step > index + 1 || undefined}
          ref={step === index + 1 ? current : null} tabIndex={step === index + 1 ? -1 : undefined}>
          <span aria-hidden="true">{step > index + 1 ? <Check size={15} /> : index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}
