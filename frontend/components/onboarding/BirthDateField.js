"use client";

import { useLayoutEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { CalendarDays, X } from "lucide-react";
import { OnboardingField } from "./OnboardingFlow";
import styles from "./BirthDateField.module.css";

const months = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const parts = ["Year", "Month", "Day"];
const initialYearOffset = 24;
const twoDigits = (value) => String(value).padStart(2, "0");

function Picker({ value, max, onSelect }) {
  const [savedYear, savedMonth, savedDay] = value.split("-").map(Number);
  const [maxYear, maxMonth, maxDay] = max.split("-").map(Number);
  const [year, setYear] = useState(savedYear || null);
  const [month, setMonth] = useState(savedMonth || null);
  const [step, setStep] = useState(value ? 2 : 0);
  const isCurrentYear = year === maxYear;
  const lastDay = isCurrentYear && month === maxMonth
    ? maxDay
    : new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = year === savedYear && month === savedMonth ? savedDay : null;
  const selected = [year, month, day];
  const labels = [year, months[month - 1], day];
  const firstYear = Math.min(1900, savedYear || 1900);
  const options = [maxYear - firstYear + 1, 12, lastDay][step];
  const grid = useRef(null);

  useLayoutEffect(() => {
    // Start near typical graduation-age years, keeping the full range scrollable.
    const choices = grid.current;
    const selectedOption = choices.querySelector('[aria-pressed="true"]');
    const target = selectedOption || (step === 0 ? choices.children[initialYearOffset] : choices.firstElementChild);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  }, [step]);

  function choose(number) {
    if (step === 0) {
      setYear(number);
      if (number === maxYear && month > maxMonth) setMonth(null);
      setStep(1);
    } else if (step === 1) {
      setMonth(number);
      setStep(2);
    } else {
      onSelect(`${year}-${twoDigits(month)}-${twoDigits(number)}`);
    }
  }

  return (
    <>
      <div className={styles.parts}>
        {parts.map((part, index) => (
          <button type="button" key={part} aria-current={step === index ? "step" : undefined}
            aria-label={`Choose ${part.toLowerCase()}${labels[index] ? ", " + labels[index] : ""}`}
            disabled={index > 0 && !selected[index - 1]}
            onClick={() => setStep(index)}>
            {index === 1 && month ? labels[index].slice(0, 3) : labels[index] || part}
          </button>
        ))}
      </div>
      <div ref={grid} key={step} className={styles.options} data-part={parts[step]}
        role="group" aria-label={`Birth ${parts[step].toLowerCase()}`}>
        {Array.from({ length: options }, (_, i) => {
          const number = step === 0 ? maxYear - i : i + 1;
          const label = step === 1 ? months[i] : number;
          return (
            <button key={number} type="button" aria-pressed={selected[step] === number}
              disabled={step === 1 && isCurrentYear && number > maxMonth}
              onClick={() => choose(number)}>
              {label}
            </button>
          );
        })}
      </div>
    </>
  );
}

function BirthDateButton({ id, className, value, max, onSelect }) {
  const [open, setOpen] = useState(false);
  const [year, month, day] = value.split("-").map(Number);
  const display = value ? `${day} ${months[month - 1]} ${year}` : "Select date of birth";

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" id={id} className={`${className} ${styles.trigger}`}
          aria-label={value ? `Date of birth, ${display}, required` : "Select date of birth, required"}>
          <span>{display}</span>
          <CalendarDays size={19} aria-hidden="true" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.picker} data-replay-private="" aria-describedby={undefined}
          onOpenAutoFocus={(event) => event.preventDefault()}>
          <div className={styles.header}>
            <Dialog.Title>Date of birth</Dialog.Title>
            <Dialog.Close aria-label="Close date picker"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <Picker value={value} max={max} onSelect={(date) => {
            onSelect(date);
            setOpen(false);
          }} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function BirthDateField({ value, max, onSelect }) {
  return (
    <OnboardingField label="Date of birth" as={BirthDateButton} required
      value={value} max={max} onSelect={onSelect} />
  );
}
