"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { menteeProfileApi } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import FileUpload, { RESUME_FILE_TYPES } from "../ui/file-upload";
import OnboardingFlow, { OnboardingField as Field, OnboardingGroup as Group } from "../onboarding/OnboardingFlow";
import styles from "../onboarding/Onboarding.module.css";

const STEPS = [
  { code: "basic_info", title: "Your details", detail: "Add your date of birth and mobile number to complete your account details." },
  { code: "education", title: "Education", detail: "Start with your most recent qualification. Add another if it helps explain your background." },
  { code: "exam_scores", title: "Exam scores", detail: "Add any scores you’d like to keep on your profile. You can skip this step if you haven’t taken an exam yet." },
  { title: "Review and finish", detail: "Check the details below and add any optional background or documents before saving." },
];

const QUALIFICATIONS = ["10th", "12th", "Graduation", "Post Graduation"];
const CAT_SECTIONS = [
  ["VARC", "VARC percentile"],
  ["LRDI", "LRDI percentile"],
  ["Quants", "Quant percentile"],
];
const emptyEducation = { type: "Graduation", institutionName: "", fromYear: "", toYear: "", score: "" };
const mobileDigits = (value) => (value || "").replace(/^\+91\s*/, "").replace(/\D/g, "").slice(0, 10);
const isFilled = (value) => value != null && String(value).trim() !== "";
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

export default function MenteeOnboardingWizard({ existingProfile, onComplete }) {
  const { user, setUser } = useAuthStore();
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);
  const [backgroundOpen, setBackgroundOpen] = useState(Boolean(existingProfile?.workExperience || existingProfile?.certifications));
  const lastSignal = useRef(new Map());

  const track = useCallback((event, section) => {
    if (existingProfile) return;
    const now = Date.now();
    const key = `${event}:${section || ""}`;
    if (now - (lastSignal.current.get(key) ?? -Infinity) < 60_000) return;
    lastSignal.current.set(key, now);
    void menteeProfileApi.trackOnboarding(event, section).catch(() => {});
  }, [existingProfile]);

  useEffect(() => {
    if (user?.role === "MENTEE") track("started");
  }, [track, user?.role]);

  const [form, setForm] = useState(() => ({
    name: existingProfile?.name || user?.name || "",
    dateOfBirth: existingProfile?.dateOfBirth?.split("T")[0] || "",
    contactNumber: mobileDigits(existingProfile?.contactNumber),
    education: (existingProfile?.education?.length ? existingProfile.education : [emptyEducation])
      .map((qualification, rowKey) => ({ ...qualification, rowKey })),
    workExperience: existingProfile?.workExperience || "",
    certifications: existingProfile?.certifications || "",
    catHistory: { LRDI: "", VARC: "", Quants: "", ...existingProfile?.catHistory },
    otherMbaTest: {
      testName: existingProfile?.otherMbaTest?.testName || "",
      score: existingProfile?.otherMbaTest?.score ?? "",
    },
  }));
  const nextRowKey = useRef(form.education.length);
  const today = dateFormat.format(new Date());
  const currentYear = Number(today.slice(0, 4));

  function change(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setError("");
  }

  function changeNested(group, field, value) {
    setForm((previous) => ({ ...previous, [group]: { ...previous[group], [field]: value } }));
    setError("");
  }

  function changeEducation(rowKey, field, value) {
    setForm((previous) => ({
      ...previous,
      education: previous.education.map((row) => row.rowKey === rowKey ? { ...row, [field]: value } : row),
    }));
    setError("");
  }

  function addEducation() {
    const row = { ...emptyEducation, rowKey: nextRowKey.current++ };
    setForm((previous) => ({ ...previous, education: [...previous.education, row] }));
  }

  function goToStep(next) {
    setError("");
    setStep(next);
  }

  function getStepError(number) {
    if (number === 1) {
      if (!form.name.trim()) return "Enter your full name.";
      if (!form.dateOfBirth || form.dateOfBirth > today) return "Enter a date of birth that isn’t in the future.";
      if (!/^\d{10}$/.test(form.contactNumber)) return "Enter a 10-digit mobile number.";
    }

    if (number === 2) {
      for (const [index, row] of form.education.entries()) {
        const label = `qualification ${index + 1}`;
        if (!row.institutionName?.trim()) return `Enter a school or university for ${label}.`;
        if (!QUALIFICATIONS.includes(row.type)) return `Choose a type for ${label}.`;
        if (!isFilled(row.fromYear) || !isFilled(row.toYear) || !isFilled(row.score)) {
          return `Enter the start year, end year, and score for ${label}.`;
        }
        if (Number(row.fromYear) > Number(row.toYear)) return `The end year must be on or after the start year for ${label}.`;
      }
    }

    if (number === 3 && Boolean(form.otherMbaTest.testName.trim()) !== isFilled(form.otherMbaTest.score)) {
      return "Enter both the test name and score, or leave both blank.";
    }

    return "";
  }

  async function handleAdvance() {
    for (const number of step === STEPS.length ? [1, 2, 3] : [step]) {
      const message = getStepError(number);
      if (message) {
        track("validation_failed", STEPS[number - 1].code);
        setStep(number);
        setError(message);
        return;
      }
    }

    if (step < STEPS.length) {
      goToStep(step + 1);
      return;
    }

    setError("");
    setIsSubmitting(true);
    try {
      const payload = new FormData();
      payload.append("name", form.name.trim());
      payload.append("dateOfBirth", new Date(form.dateOfBirth).toISOString());
      payload.append("contactNumber", `+91 ${form.contactNumber}`);
      payload.append("education", JSON.stringify(form.education.map(({ type, institutionName, fromYear, toYear, score }) => ({
        type: type || "Graduation", institutionName: institutionName.trim(), fromYear: Number(fromYear), toYear: Number(toYear), score: Number(score),
      }))));

      if (form.workExperience.trim()) payload.append("workExperience", form.workExperience.trim());
      if (form.certifications.trim()) payload.append("certifications", form.certifications.trim());
      const catScores = Object.fromEntries(
        Object.entries(form.catHistory).filter(([, value]) => isFilled(value)).map(([key, value]) => [key, Number(value)])
      );
      if (Object.keys(catScores).length) payload.append("catHistory", JSON.stringify(catScores));
      if (form.otherMbaTest.testName.trim() && isFilled(form.otherMbaTest.score)) {
        payload.append("otherMbaTest", JSON.stringify({
          testName: form.otherMbaTest.testName.trim(), score: Number(form.otherMbaTest.score),
        }));
      }
      if (resumeFile) payload.append("resume", resumeFile);

      const result = existingProfile ? await menteeProfileApi.update(payload) : await menteeProfileApi.create(payload);
      if (result?.data?.user) setUser(result.data.user);
      toast.success("Profile saved successfully.");
      onComplete?.();
    } catch (err) {
      track("submission_failed");
      setError(err?.message || "We couldn’t save your profile. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const email = user?.email || existingProfile?.email || "";
  const field = (name) => ({ name, value: form[name], onChange: (event) => change(name, event.target.value) });

  return (
    <OnboardingFlow
      title="Set up your mentee profile"
      description="Put your background and preparation details in one place before you book a mentoring session."
      steps={STEPS}
      step={step}
      onBack={goToStep}
      onAdvance={handleAdvance}
      onInvalid={() => {
        const code = STEPS[step - 1].code;
        if (code) track("validation_failed", code);
      }}
      busy={isSubmitting}
      error={error}
      submitLabel="Save mentee profile"
    >
      {step === 1 && (
        <div className={`${styles.fields} ${styles.columns}`}>
          <Field label="Full name" autoComplete="name" required {...field("name")} />
          <Field label="Account email" type="email" value={email} readOnly />
          <Field label="Date of birth" type="date" autoComplete="bday" max={today} required {...field("dateOfBirth")} />
          <Field label="Mobile number" hint="Enter the 10 digits after +91." type="tel" inputMode="numeric"
            autoComplete="tel-national" pattern="[0-9]{10}" maxLength={10} required name="contactNumber"
            value={form.contactNumber} onChange={(event) => change("contactNumber", mobileDigits(event.target.value))} />
        </div>
      )}

      {step === 2 && (
        <>
          {form.education.map((row, index) => {
            const educationField = (name) => ({
              value: row[name] ?? "", onChange: (event) => changeEducation(row.rowKey, name, event.target.value),
            });
            return (
              <Group title={`Qualification ${index + 1}`} key={row.rowKey} action={form.education.length > 1 && (
                <button type="button" className={styles.textButton} aria-label={`Remove qualification ${index + 1}`}
                  onClick={() => change("education", form.education.filter((item) => item.rowKey !== row.rowKey))}>
                  Remove
                </button>
              )}>
                <div className={`${styles.fields} ${styles.columns}`}>
                  <Field label="Qualification type" as="select" required {...educationField("type")}>
                    <option value="">Select a qualification</option>
                    {QUALIFICATIONS.map((type) => <option key={type}>{type}</option>)}
                  </Field>
                  <Field label="School or university" required {...educationField("institutionName")} />
                  <Field label="Start year" type="number" min={1900} max={currentYear} required {...educationField("fromYear")} />
                  <Field label="End or expected year" type="number" min={1900} max={currentYear + 10} required {...educationField("toYear")} />
                  <Field label="Score" hint="Enter a percentage or CGPA, for example 85.5 or 8.5." type="number"
                    min={0} max={100} step="0.01" required {...educationField("score")} />
                </div>
              </Group>
            );
          })}
          <div><button type="button" className={styles.secondary} onClick={addEducation}>Add qualification</button></div>
        </>
      )}

      {step === 3 && (
        <>
          <Group title="CAT section percentiles" detail="Enter any section percentiles you have, from 0 to 100.">
            <div className={`${styles.fields} ${styles.columns}`}>
              {CAT_SECTIONS.map(([key, label]) => (
                <Field key={key} label={label} type="number" min={0} max={100} step="0.01"
                  value={form.catHistory[key] ?? ""} onChange={(event) => changeNested("catHistory", key, event.target.value)} />
              ))}
            </div>
          </Group>
          <Group title="Other MBA exam (optional)">
            <div className={`${styles.fields} ${styles.columns}`}>
              <Field label="Test name" placeholder="E.g. GMAT or XAT" value={form.otherMbaTest.testName}
                onChange={(event) => changeNested("otherMbaTest", "testName", event.target.value)} />
              <Field label="Score" type="number" min={0} step="0.01" value={form.otherMbaTest.score ?? ""}
                onChange={(event) => changeNested("otherMbaTest", "score", event.target.value)} />
            </div>
          </Group>
        </>
      )}

      {step === 4 && (
        <>
          <Group title="Profile summary">
            <dl className={styles.review}>
              <div><dt>Name</dt><dd>{form.name}</dd></div>
              <div><dt>Email</dt><dd>{email}</dd></div>
              <div><dt>Education</dt><dd>{form.education.map((row) => row.institutionName).join(", ")}</dd></div>
            </dl>
          </Group>

          <details className={`${styles.group} ${styles.details}`} open={backgroundOpen}
            onToggle={(event) => setBackgroundOpen(event.currentTarget.open)}>
            <summary>Work experience and certifications (optional)</summary>
            <div className={styles.fields}>
              <Field label="Work experience" as="textarea" rows={3} {...field("workExperience")} />
              <Field label="Certifications" as="textarea" rows={3} {...field("certifications")} />
            </div>
          </details>

          <Group title="Résumé (optional)">
            <FileUpload
              className={styles.upload} accent="var(--accent)"
              label={resumeFile || existingProfile?.resumeUrl ? "Replace résumé" : "Choose résumé"}
              accept={RESUME_FILE_TYPES} maxMB={5}
              fileName={resumeFile?.name || (existingProfile?.resumeUrl ? "Résumé on file" : undefined)}
              description={resumeFile ? "Uploads when you save your profile." : "PDF, DOC or DOCX · Under 5 MB"}
              disabled={isSubmitting}
              onSelect={setResumeFile}
              onRemove={resumeFile ? () => setResumeFile(null) : undefined}
              removeLabel="Remove selected résumé"
            />
          </Group>
        </>
      )}
    </OnboardingFlow>
  );
}
