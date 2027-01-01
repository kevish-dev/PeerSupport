"use client";

import { Plus } from "lucide-react";
import { OnboardingField as Field, OnboardingGroup as Group } from "../onboarding/OnboardingFlow";
import styles from "../onboarding/Onboarding.module.css";

const blankRole = { company: "", role: "", sector: "", duration: "", durationUnit: "years" };

const hasDetails = ({ company, role, sector, duration }) =>
  Boolean(company.trim() || role.trim() || sector.trim() || String(duration).trim());

export function editableWorkHistory(profile) {
  const entries = profile?.professionalExperience;
  return (entries?.length ? entries : [blankRole]).map((entry, key) => ({
    ...blankRole,
    ...entry,
    key,
  }));
}

export function getWorkHistoryError(entries) {
  for (const [index, entry] of entries.entries()) {
    if (!hasDetails(entry)) continue;

    if (!entry.company.trim() || !entry.role.trim() || String(entry.duration).trim() === "") {
      return `Enter the company, role, and duration for work experience ${index + 1}, or remove the entry.`;
    }

    const duration = Number(entry.duration);
    const isValid = Number.isFinite(duration) && duration >= 0 && (
      entry.durationUnit === "months" ? Number.isInteger(duration) && duration <= 720 : duration <= 60
    );
    if (!isValid) {
      return `Enter up to 60 years or 720 whole months for work experience ${index + 1}.`;
    }
  }

  return "";
}

export function appendWorkHistory(body, entries) {
  body.append("professionalExperience", JSON.stringify(entries.filter(hasDetails)
    .map(({ company, role, sector, duration, durationUnit }) => ({
      company: company.trim(),
      role: role.trim(),
      sector: sector.trim(),
      duration: Number(duration),
      durationUnit,
    }))));
}

export function WorkHistoryList({ entries }) {
  return (
    <ul className={styles.workHistoryList}>
      {entries.map(({ company, role, sector, duration, durationUnit }, index) => {
        const unit = duration === 1 ? durationUnit.slice(0, -1) : durationUnit;
        return (
          <li key={index}>
            <strong>{role} at {company}</strong>
            <span>{[sector, `${duration} ${unit}`].filter(Boolean).join(" · ")}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function MenteeWorkHistory({ entries, onChange, removeIcon }) {
  function addRole() {
    onChange((current) => [...current, { ...blankRole, key: (current.at(-1)?.key ?? -1) + 1 }]);
  }

  return (
    <Group title="Work experience" action={(
      <button type="button" className={styles.secondary} onClick={addRole}>
        <Plus size={16} aria-hidden="true" /> Add role
      </button>
    )}>
      {entries.map((entry, index) => {
        function field(name) {
          return {
            value: entry[name],
            onChange: (event) => {
              const value = event.target.value;
              onChange((current) => current.map((row) => row.key === entry.key ? { ...row, [name]: value } : row));
            },
          };
        }

        const months = entry.durationUnit === "months";

        return (
          <fieldset className={styles.entryFields} key={entry.key}>
            <legend>Role {index + 1}</legend>
            {(entries.length > 1 || hasDetails(entry)) && (
              <button type="button" className={styles.textButton} aria-label={`Remove role ${index + 1}`}
                title={removeIcon ? "Remove role" : undefined}
                onClick={() => onChange((current) => current.length > 1
                  ? current.filter((row) => row.key !== entry.key)
                  : [{ ...blankRole, key: entry.key }])}>
                {removeIcon ?? "Remove"}
              </button>
            )}
            <div className={`${styles.fields} ${styles.columns}`}>
              <Field label="Company name" maxLength={120} {...field("company")} />
              <Field label="Job title" maxLength={120} {...field("role")} />
              <Field label="Company sector" placeholder="E.g. financial services" maxLength={120} {...field("sector")} />
              <Field label="Time in role" type="number" min={0} max={months ? 720 : 60} step={months ? 1 : "any"}
                {...field("duration")} />
              <Field label="Duration unit" as="select" {...field("durationUnit")}>
                <option value="years">Years</option>
                <option value="months">Months</option>
              </Field>
            </div>
          </fieldset>
        );
      })}
    </Group>
  );
}
