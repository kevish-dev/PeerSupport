"use client";

import { useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";
import workspace from "../../../components/shared/Workspace.module.css";
import data from "./guideContent.json";
import GuideResult from "./GuideResult";
import styles from "./TransitionGuide.module.css";

const { PROFILE: profile } = data;
const defaults = {
  stage: "awaiting", background: "engineering", gradstatus: "mid", acad: "steady",
  workex: "none", industry: "other", role: "other", lead: "none", empl: "employed", career: "unsure",
  band: "unknown",
};
const sample = {
  ...defaults,
  name: "Aarav Sharma", stage: "calls", acad: "mixed", workex: "junior",
  industry: "it", role: "tech", lead: "informal", career: "change", band: "high",
  exams: ["cat", "xat"], flags: ["gap", "cert"], interests: ["finance", "consulting"],
};

function Select({ name, label, options }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <select name={name} defaultValue={defaults[name]}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
}

function Choices({ name, label, options }) {
  return (
    <fieldset className={styles.choices}>
      <legend>{label} <span className={workspace.muted}>(optional)</span></legend>
      <div>{options.map(([value, text]) => (
        <label key={value}>
          <input type="checkbox" name={name} value={value} /> {text}
        </label>
      ))}</div>
    </fieldset>
  );
}

function labels(items) {
  return Object.entries(items).map(([key, entry]) => [key, entry.label ?? entry[0]]);
}

export default function TransitionGuide() {
  const [result, setResult] = useState(null);
  const [hasWork, setHasWork] = useState(false);
  const viewHeading = useRef(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    viewHeading.current?.focus({ preventScroll: true });
    document.getElementById("mba-transition-guide")?.scrollIntoView({ block: "start" });
  }, [result]);

  function generate(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get("name").trim().replace(/\s+/g, " ");
    const nameField = event.currentTarget.elements.namedItem("name");
    if (!name) {
      nameField.setCustomValidity("Enter your name to personalise the guide.");
      nameField.reportValidity();
      return;
    }

    moved.current = true;
    setResult({
      answers: {
        ...defaults, ...Object.fromEntries(form), name,
        exams: form.getAll("exams"), interests: form.getAll("interests"), flags: form.getAll("flags"),
      },
      isSample: false,
    });
  }

  return (
    <section id="mba-transition-guide" tabIndex={-1} aria-label="MBA Transition Guide" className={styles.guide} data-replay-private="">
      <div hidden={Boolean(result)}>
        <h2 ref={result ? null : viewHeading} tabIndex={-1} className={workspace.title}>MBA Transition Guide</h2>
        <p className={`${workspace.muted} mt-3 max-w-2xl`}>
          Get a personalised plan from shortlisting colleges to your first month at B-school.
          Your answers stay in this browser tab.
        </p>
        <form className={`${workspace.stack} mt-5`} onSubmit={generate}>
          <fieldset className={styles.group}>
            <legend>About you</legend>
            <div className={styles.fields}>
              <label className={styles.field}>
                <span>Your name</span>
                <input name="name" autoComplete="given-name" maxLength={60} required
                  onInput={(event) => event.currentTarget.setCustomValidity("")} />
              </label>
              <Select name="stage" label="Where are you in the MBA journey?" options={data.STAGES.map(({ key, label }) => [key, label])} />
            </div>
          </fieldset>

          <fieldset className={styles.group}>
            <legend>Education</legend>
            <div className={styles.fields}>
              <Select name="background" label="Undergraduate stream" options={labels(data.BACKGROUND)} />
              <Select name="gradstatus" label="Graduation status" options={Object.entries(profile.GRAD)} />
              <Select name="acad" label="Academic record" options={labels(profile.ACAD)} />
            </div>
            <Choices name="flags" label="What else is part of your profile?" options={labels(profile.FLAGS)} />
          </fieldset>

          <fieldset className={styles.group} onChange={(event) => {
            if (event.target.name === "workex") setHasWork(event.target.value !== "none");
          }}>
            <legend>Work experience</legend>
            <Select name="workex" label="Full-time work experience" options={labels(data.WORKEX)} />
            <fieldset disabled={!hasWork} hidden={!hasWork} className="mt-4" aria-label="Work details">
              <div className={styles.fields}>
                <Select name="industry" label="Industry or sector" options={labels(profile.IND)} />
                <Select name="role" label="Type of role" options={labels(profile.ROLE)} />
                <Select name="lead" label="Leadership experience" options={Object.entries(profile.LEAD)} />
                <Select name="empl" label="Current work situation" options={Object.entries(profile.EMPL)} />
                <Select name="career" label="Career plans after the MBA" options={Object.entries(profile.SWITCH)} />
              </div>
            </fieldset>
          </fieldset>

          <fieldset className={styles.group}>
            <legend>Exams and career interests</legend>
            <Choices name="exams" label="Exams you have taken or plan to take" options={data.EXAM_ORDER.map((key) => [key, data.EXAMS[key].name])} />
            <Select name="band" label="Your best result so far" options={labels(data.SCORE_BANDS)} />
            <Choices name="interests" label="Career interests" options={labels(data.INTERESTS)} />
          </fieldset>

          <div className={workspace.actions}>
            <button type="submit" className={workspace.primary}>Create my guide</button>
            <button type="button" className={workspace.secondary} onClick={() => {
              moved.current = true;
              setResult({ answers: sample, isSample: true });
            }}>View a sample</button>
          </div>
        </form>
      </div>

      {result && (
        <>
          <div className={`${styles.toolbar} ${workspace.stack}`}>
            <h2 ref={viewHeading} tabIndex={-1} className={workspace.sectionTitle}>
              {result.isSample ? "Sample guide" : "Your guide is ready"}
            </h2>
            <div className={workspace.actions}>
              <button type="button" className={workspace.primary} aria-describedby="guide-print-help" onClick={() => window.print()}>
                <Printer size={17} aria-hidden="true" /> Save as PDF
              </button>
              <button type="button" className={workspace.secondary} onClick={() => setResult(null)}>
                {result.isSample ? "Back to questionnaire" : "Edit answers"}
              </button>
            </div>
            <p id="guide-print-help" className={workspace.muted}>Choose Save as PDF in your browser’s print dialog.</p>
          </div>
          <GuideResult answers={result.answers} isSample={result.isSample} />
        </>
      )}
    </section>
  );
}
