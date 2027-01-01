"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { menteeProfileApi } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import FileUpload, { RESUME_FILE_TYPES } from "../ui/file-upload";
import MenteeExamFields, { appendMenteeExamFields, getMenteeExamError, getMenteeExamFields } from "./MenteeExamFields";
import MenteeWorkHistory, { appendWorkHistory, editableWorkHistory, getWorkHistoryError } from "./MenteeWorkHistory";
import BirthDateField from "../onboarding/BirthDateField";
import AccountFields, { mobileDigits } from "../onboarding/AccountFields";
import OnboardingFlow, { OnboardingField as Field, OnboardingGroup as Group, YearField, onboardingTrashIcon } from "../onboarding/OnboardingFlow";
import styles from "../onboarding/Onboarding.module.css";

const STEPS = [
  { code: "basic_info", title: "Your details", detail: "Add your date of birth and mobile number to complete your account details." },
  { code: "education", title: "Education", detail: "Start with your most recent qualification. Add another if it helps explain your background." },
  { code: "exam_scores", title: "Exam scores", detail: "Add any scores you’d like to keep on your profile. You can skip this step if you haven’t taken an exam yet." },
  { title: "Review and finish", detail: "Check the details below and add any optional background or documents before saving." },
];

const QUALIFICATIONS = ["10th", "12th", "Graduation", "Post Graduation"];
const emptyEducation = { type: "Graduation", institutionName: "", fromYear: "", toYear: "", score: "" };
const isFilled = (value) => value != null && String(value).trim() !== "";
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

export default function MenteeOnboardingWizard({ existingProfile, onComplete }) {
  const { user, setUser } = useAuthStore();
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);
  const backgroundSection = useRef(null);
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
    professionalExperience: editableWorkHistory(existingProfile),
    certifications: existingProfile?.certifications || "",
    ...getMenteeExamFields(existingProfile),
  }));
  const nextRowKey = useRef(form.education.length);
  const today = dateFormat.format(new Date());
  const currentYear = Number(today.slice(0, 4));

  function change(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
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
      if (!form.dateOfBirth) return "Select your date of birth.";
      if (form.dateOfBirth > today) return "Enter a date of birth that isn’t in the future.";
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

    if (number === 3) return getMenteeExamError(form);
    if (number === 4) return getWorkHistoryError(form.professionalExperience);

    return "";
  }

  async function handleAdvance() {
    for (const number of step === STEPS.length ? [1, 2, 3, 4] : [step]) {
      const message = getStepError(number);
      if (message) {
        const code = STEPS[number - 1].code;
        if (code) track("validation_failed", code);
        if (number === STEPS.length && backgroundSection.current) backgroundSection.current.open = true;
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

      if (existingProfile?.workExperience) payload.append("workExperience", form.workExperience.trim());
      appendWorkHistory(payload, form.professionalExperience);
      if (form.certifications.trim()) payload.append("certifications", form.certifications.trim());
      appendMenteeExamFields(payload, form);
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
      title={<>Set up your <span>mentee profile</span></>}
      description="Put your background and preparation details in one place before you book a mentoring session."
      steps={STEPS}
      step={step}
      onBack={goToStep}
      onAdvance={handleAdvance}
      onInvalid={() => {
        const code = STEPS[step - 1].code;
        if (code) track("validation_failed", code);
        if (backgroundSection.current) backgroundSection.current.open = true;
      }}
      busy={isSubmitting}
      error={error}
      submitLabel="Save profile"
    >
      {step === 1 && (
        <AccountFields nameField={field("name")} email={email} mobile={form.contactNumber}
          onMobileChange={(digits) => change("contactNumber", digits)}>
          <BirthDateField value={form.dateOfBirth} max={today} onSelect={(date) => change("dateOfBirth", date)} />
        </AccountFields>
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
                  title="Remove qualification"
                  onClick={() => change("education", form.education.filter((item) => item.rowKey !== row.rowKey))}>
                  {onboardingTrashIcon}
                </button>
              )}>
                <div className={`${styles.fields} ${styles.columns}`}>
                  <Field label="Qualification type" as="select" required {...educationField("type")}>
                    <option value="">Select a qualification</option>
                    {QUALIFICATIONS.map((type) => <option key={type}>{type}</option>)}
                  </Field>
                  <Field label="School or university" required {...educationField("institutionName")} />
                  <YearField label="Start year" firstYear={1900} lastYear={currentYear} {...educationField("fromYear")} />
                  <YearField label="End or expected year" firstYear={1900} lastYear={currentYear + 10} {...educationField("toYear")} />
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
        <MenteeExamFields form={form} showPercentileUnit removeIcon={onboardingTrashIcon} onChange={(update) => { setForm(update); setError(""); }} />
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

          <details ref={backgroundSection} className={`${styles.group} ${styles.details}`} open>
            <summary>
              <span>Work experience and certifications (optional)</span>
              <ChevronDown className={styles.detailsChevron} size={18} aria-hidden="true" />
            </summary>
            <div className={styles.fields}>
              <MenteeWorkHistory entries={form.professionalExperience} removeIcon={onboardingTrashIcon} onChange={(update) => {
                setForm((current) => ({ ...current, professionalExperience: update(current.professionalExperience) }));
                setError("");
              }} />
              {existingProfile?.workExperience && (
                <Field label="Previous work experience notes" as="textarea" rows={3} {...field("workExperience")} />
              )}
              <Field label="Certifications" as="textarea" rows={3} {...field("certifications")} />
            </div>
          </details>

          <Group title="Resume (optional)">
            <FileUpload
              className={styles.upload} accent="var(--accent)"
              label={resumeFile || existingProfile?.resumeUrl ? "Replace resume" : "Choose resume"}
              accept={RESUME_FILE_TYPES} maxMB={5}
              fileName={resumeFile?.name || (existingProfile?.resumeUrl ? "Resume on file" : undefined)}
              description={resumeFile ? "Uploads when you save your profile." : "PDF, DOC or DOCX · Under 5 MB"}
              disabled={isSubmitting}
              onSelect={setResumeFile}
              onRemove={resumeFile ? () => setResumeFile(null) : undefined}
              removeLabel="Remove selected resume" removeIcon={onboardingTrashIcon}
            />
          </Group>
        </>
      )}
    </OnboardingFlow>
  );
}
