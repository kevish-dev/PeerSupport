"use client";

import { useEffect, useId, useRef } from "react";
import { ArrowLeft, ArrowRight, Check, Trash2 } from "lucide-react";
import styles from "./Onboarding.module.css";

export const onboardingTrashIcon = <Trash2 size={18} aria-hidden="true" />;

export function OnboardingField({ label, hint, showCount, required = false, as: Control = "input", ...props }) {
  const id = useId();
  const isReadOnly = props.readOnly || props.disabled;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label}{required && <span className={styles.required} aria-hidden="true"> *</span>}
      </label>
      {hint && <p id={id + "-hint"} className={styles.hint}>{hint}</p>}
      <Control id={id} className={styles.control} required={required && !isReadOnly}
        aria-describedby={hint ? id + "-hint" : undefined} {...props} />
      {showCount && <span aria-hidden="true" className={styles.count}>{props.value.trim().length} / {props.maxLength}</span>}
    </div>
  );
}

export function YearField({ firstYear, lastYear, ...props }) {
  return (
    <OnboardingField as="select" required {...props}>
      <option value="">Select year</option>
      {Array.from({ length: lastYear - firstYear + 1 }, (_, index) => (
        <option key={lastYear - index} value={lastYear - index}>{lastYear - index}</option>
      ))}
    </OnboardingField>
  );
}

export function OnboardingGroup({ title, detail, action, children }) {
  return (
    <section className={styles.group}>
      <div className={styles.groupHeader}>
        <h3>{title}</h3>
        {action}
      </div>
      {detail && <p className={styles.hint}>{detail}</p>}
      {children}
    </section>
  );
}

export default function OnboardingFlow({
  title, description, steps, step, onBack, onAdvance, onInvalid, busy, error, submitLabel, children,
}) {
  const heading = useRef(null);
  const previousStep = useRef(step);
  const headingId = useId();
  const current = steps[step - 1];
  const last = step === steps.length;

  useEffect(() => {
    if (previousStep.current !== step) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    }
    previousStep.current = step;
  }, [step]);

  function handleSubmit(event) {
    event.preventDefault();
    if (!busy) onAdvance();
  }

  return (
    <div className={styles.flow}>
      <header className={styles.intro}>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>

      <div className={styles.layout}>
        <nav className={styles.progress} aria-label="Onboarding steps">
          <div className={styles.progressLabel}>
            <span>Step {step} of {steps.length}</span>
            <progress max={steps.length} value={step} aria-label="Current onboarding step" />
          </div>
          <ol style={{ "--step-count": steps.length }}>
            {steps.map(({ title: label }, index) => {
              const number = index + 1;
              const visited = number < step;
              return (
                <li key={label}>
                  <button type="button" disabled={!visited || busy} aria-current={number === step ? "step" : undefined}
                    onClick={() => onBack(number)}>
                    <span className={styles.stepIcon} aria-hidden="true">{number}</span>
                    <span className={styles.stepLabel}>{label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <form className={styles.form} onSubmit={handleSubmit} onInvalid={onInvalid}
          aria-labelledby={headingId} aria-busy={busy}>
          <header className={styles.stepHeader}>
            <h2 id={headingId} ref={heading} tabIndex={-1}>{current.title}</h2>
            <p>{current.detail}</p>
          </header>
          <div className={styles.stepContent} key={step} data-onboarding-section={current.code}>
            {children}
          </div>
          <div className={styles.actions}>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.actionRow}>
              {step > 1 && (
                <button type="button" className={styles.secondary} disabled={busy} onClick={() => onBack(step - 1)}>
                  <ArrowLeft size={17} aria-hidden="true" /> Back
                </button>
              )}
              <button type="submit" className={styles.primary} disabled={busy}>
                {busy ? "Saving…" : last ? submitLabel : "Continue"}
                {!busy && (last ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />)}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
