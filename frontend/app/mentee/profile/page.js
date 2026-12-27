"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, Edit2, UserRound } from "lucide-react";
import { toast } from "sonner";
import useAuthStore from "../../../store/useAuthStore";
import { menteeProfileApi, resolveUploadUrl } from "../../../lib/api";
import DocumentManager from "../../../components/mentee/DocumentManager";
import ChangePasswordPanel from "../../../components/auth/ChangePasswordPanel";
import MenteeExamFields, { CAT_PERCENTILES, appendMenteeExamFields, getMenteeExamError, getMenteeExamFields } from "../../../components/mentee/MenteeExamFields";
import MenteeWorkHistory, { WorkHistoryList, appendWorkHistory, editableWorkHistory, getWorkHistoryError } from "../../../components/mentee/MenteeWorkHistory";
import FileUpload, { PHOTO_FILE_TYPES, RESUME_FILE_TYPES } from "../../../components/ui/file-upload";
import BirthDateField from "../../../components/onboarding/BirthDateField";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import formStyles from "../../../components/onboarding/Onboarding.module.css";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

const EDUCATION_TYPES = ["10th", "12th", "Graduation", "Post Graduation"];
const todayFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dateFormatter = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
const mobileDigits = (value) => (value || "").replace(/^\+91\s*/, "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
const isFilled = (value) => value !== "" && value != null;

function editableProfile(profile, user) {
  return {
    name: profile.name || user?.name || "",
    dateOfBirth: profile.dateOfBirth?.split("T")[0] || "",
    contactNumber: mobileDigits(profile.contactNumber),
    education: (profile.education || []).map((item, key) => ({
      key, type: item.type || "Graduation", institutionName: item.institutionName || "",
      fromYear: item.fromYear ?? "", toYear: item.toYear ?? "", score: item.score ?? "",
    })),
    workExperience: profile.workExperience || "",
    professionalExperience: editableWorkHistory(profile),
    certifications: profile.certifications || "",
    ...getMenteeExamFields(profile),
  };
}

function Section({ title, action, children }) {
  return (
    <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={styles.sectionTitle}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Values({ items }) {
  return (
    <dl className={styles.valuePairs}>
      {items.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{isFilled(value) ? value : "Not added"}</dd></div>
      ))}
    </dl>
  );
}

export default function MenteeProfileSettingsPage() {
  const { user, setUser } = useAuthStore();
  const [profile, setProfile] = useState(null);
  const [loadStatus, setLoadStatus] = useState("loading");
  const [form, setForm] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [resume, setResume] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const nextEducationKey = useRef(0);
  const saveError = useRef(null);

  const loadProfile = useCallback(async (isActive = () => true) => {
    setLoadStatus("loading");
    try {
      const { data } = await menteeProfileApi.getMine();
      if (!isActive()) return;
      setProfile(data.profile);
      setLoadStatus(data.profile ? "ready" : "missing");
    } catch (err) {
      if (isActive()) setLoadStatus(err.status === 404 ? "missing" : "failed");
    }
  }, []);

  useEffect(() => {
    let active = true;
    void loadProfile(() => active);
    return () => { active = false; };
  }, [loadProfile, user?.id]);

  useEffect(() => {
    if (!photo) {
      setPhotoPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (error) saveError.current?.focus();
  }, [error]);

  function startEditing() {
    const fields = editableProfile(profile, user);
    nextEducationKey.current = fields.education.length;
    setForm(fields);
  }

  function cancelEditing() {
    setForm(null);
    setPhoto(null);
    setResume(null);
    setError("");
  }

  function change(update) {
    setForm(update);
    setError("");
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!form || saving) return;
    const name = form.name.trim();
    if (!name) return setError("Enter your full name.");
    if (!form.dateOfBirth || form.dateOfBirth > today) return setError("Select a valid date of birth that isn’t in the future.");
    const examError = getMenteeExamError(form);
    if (examError) return setError(examError);
    const workHistoryError = getWorkHistoryError(form.professionalExperience);
    if (workHistoryError) return setError(workHistoryError);
    const invalidEducation = form.education.findIndex((item) => !item.institutionName.trim() || Number(item.fromYear) > Number(item.toYear));
    if (invalidEducation !== -1) {
      return setError(`Check the institution and year range for qualification ${invalidEducation + 1}.`);
    }

    const body = new FormData();
    body.append("name", name);
    body.append("dateOfBirth", new Date(form.dateOfBirth).toISOString());
    body.append("contactNumber", `+91 ${form.contactNumber}`);
    body.append("education", JSON.stringify(form.education.map(({ type, institutionName, fromYear, toYear, score }) => ({
      type, institutionName: institutionName.trim(), fromYear: Number(fromYear), toYear: Number(toYear), score: Number(score),
    }))));
    if (profile.workExperience) body.append("workExperience", form.workExperience.trim());
    appendWorkHistory(body, form.professionalExperience);
    body.append("certifications", form.certifications.trim());
    appendMenteeExamFields(body, form);
    if (photo) body.append("profilePhoto", photo);
    if (resume) body.append("resume", resume);

    setError("");
    setSaving(true);
    try {
      const { data } = await menteeProfileApi.update(body);
      setProfile(data.profile);
      if (data.user) setUser(data.user);
      toast.success("Profile saved.");
      cancelEditing();
    } catch (err) {
      setError(err.message || "We couldn’t save your profile. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loadStatus !== "ready" || !profile) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Profile Settings" />
        {loadStatus === "loading" ? <LoadingSkeleton kind="profile" label="Loading your profile" /> : (
          <Section title={loadStatus === "missing" ? "Finish setting up your profile" : "Profile unavailable"}>
            {loadStatus === "missing" ? (
              <div><Link className={styles.primary} href="/onboarding">Continue onboarding</Link></div>
            ) : (
              <>
                <p role="alert">We couldn’t load your profile.</p>
                <div><button type="button" className={styles.secondary} onClick={() => void loadProfile()}>Try again</button></div>
              </>
            )}
          </Section>
        )}
      </div>
    );
  }

  const field = (name, normalise = (value) => value) => ({
    name, value: form[name],
    onChange: (event) => {
      const value = normalise(event.target.value);
      change((current) => ({ ...current, [name]: value }));
    },
  });
  const educationField = (item, name) => ({
    value: item[name],
    onChange: (event) => {
      const value = event.target.value;
      change((current) => ({ ...current, education: current.education.map((qualification) =>
        qualification.key === item.key ? { ...qualification, [name]: value } : qualification
      ) }));
    },
  });
  const otherExams = profile.otherMbaTests ?? (profile.otherMbaTest ? [profile.otherMbaTest] : []);

  const today = todayFormatter.format(new Date());
  const year = Number(today.slice(0, 4));
  const displayName = form?.name || profile.name || user?.name || "Mentee";
  const email = profile.email || user?.email || "";
  const photoSource = (photo && photoPreview) || resolveUploadUrl(profile.profilePhotoUrl || user?.profilePicture);
  const actions = form ? (
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} disabled={saving} onClick={cancelEditing}>Cancel</button>
      <button type="submit" className={styles.primary} disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
    </div>
  ) : (
    <button type="button" className={styles.primary} onClick={startEditing}><Edit2 size={16} aria-hidden="true" /> Edit profile</button>
  );

  return (
    <div className={styles.page}>
      <form onSubmit={saveProfile} aria-busy={saving}>
        <WorkspacePageHeader title="Profile Settings" description="Keep your account details, education, and exam scores up to date.">
          {actions}
        </WorkspacePageHeader>
        {error && <p className={styles.notice} data-tone="error" role="alert" tabIndex={-1} ref={saveError}>{error}</p>}

        <div className={styles.profileGrid}>
          <aside className={`${styles.panel} ${styles.panelPadding} ${styles.identity} ${styles.stack}`}>
            <div className={styles.portrait}>
              {photoSource ? <img src={photoSource} alt="" referrerPolicy="no-referrer" /> : <UserRound size={37} aria-hidden="true" />}
            </div>
            <h2>{displayName}</h2>
            <p className={styles.muted}>{email}</p>
            {form && <FileUpload className={formStyles.upload} accent="var(--accent)" accept={PHOTO_FILE_TYPES}
              label={photoSource ? "Change profile photo" : "Choose a profile photo"} disabled={saving}
              fileName={photo?.name} description={photo ? "Uploads when you save changes." : "Supported images under 10 MB."}
              onSelect={setPhoto} onRemove={photo ? () => setPhoto(null) : undefined} />}
          </aside>

          <fieldset className={styles.stack} disabled={saving}>
            <Section title="Personal information">
              {form ? (
                <div className={styles.profileFields}>
                  <Field label="Full name" required autoComplete="name" {...field("name")} />
                  <BirthDateField value={form.dateOfBirth} max={today}
                    onSelect={(date) => change((current) => ({ ...current, dateOfBirth: date }))} />
                  <Field label="Mobile number" hint="Enter the 10 digits after +91." type="tel" inputMode="numeric"
                    autoComplete="tel-national" maxLength={10} pattern="[0-9]{10}" required {...field("contactNumber", mobileDigits)} />
                  <Field label="Account email" type="email" value={email} readOnly />
                </div>
              ) : <Values items={[
                ["Full name", displayName],
                ["Date of birth", profile.dateOfBirth && dateFormatter.format(new Date(profile.dateOfBirth))],
                ["Mobile number", profile.contactNumber],
                ["Account email", email],
              ]} />}
            </Section>

            <Section title="Education" action={form && (
              <button type="button" className={styles.secondary} onClick={() => {
                const row = { key: nextEducationKey.current++, type: "Graduation", institutionName: "", fromYear: "", toYear: "", score: "" };
                change((current) => ({ ...current, education: [...current.education, row] }));
              }}>Add qualification</button>
            )}>
              {form ? (
                form.education.map((item, index) => (
                  <div className={styles.profileGroup} key={item.key}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3>Qualification {index + 1}</h3>
                      <button type="button" className={styles.secondary} aria-label={`Remove qualification ${index + 1}`}
                        onClick={() => change((current) => ({ ...current, education: current.education.filter((row) => row.key !== item.key) }))}>
                        Remove
                      </button>
                    </div>
                    <div className={styles.profileFields}>
                      <Field label="Qualification type" as="select" required {...educationField(item, "type")}>
                        {EDUCATION_TYPES.map((type) => <option key={type}>{type}</option>)}
                      </Field>
                      <Field label="School or university" required {...educationField(item, "institutionName")} />
                      <Field label="Start year" type="number" min={1900} max={year} required {...educationField(item, "fromYear")} />
                      <Field label="End or expected year" type="number" min={1900} max={year + 10} required {...educationField(item, "toYear")} />
                      <Field label="Score" hint="Enter a percentage or CGPA." type="number" min={0} max={100} step="0.01"
                        required {...educationField(item, "score")} />
                    </div>
                  </div>
                ))
              ) : (profile.education || []).map((item, index) => (
                <div className={styles.profileGroup} key={index}>
                  <h3>{item.type}</h3>
                  <Values items={[["School or university", item.institutionName], ["Start year", item.fromYear], ["End year", item.toYear], ["Score", item.score]]} />
                </div>
              ))}
              {!(form?.education || profile.education)?.length && <p className={styles.muted}>No qualifications added yet.</p>}
            </Section>

            <Section title="Professional background">
              {form ? (
                <>
                  <MenteeWorkHistory entries={form.professionalExperience} onChange={(update) => {
                    change((current) => ({ ...current, professionalExperience: update(current.professionalExperience) }));
                  }} />
                  <div className={styles.profileFields}>
                    {profile.workExperience && (
                      <Field label="Previous work experience notes" as="textarea" rows={3} {...field("workExperience")} />
                    )}
                    <Field label="Certifications" as="textarea" rows={3} {...field("certifications")} />
                  </div>
                </>
              ) : (
                <div className={styles.profileFields}>
                  <div>
                    <h3 className="text-sm font-bold">Work experience</h3>
                    {profile.professionalExperience?.length > 0 && <WorkHistoryList entries={profile.professionalExperience} />}
                    {profile.workExperience && <p className={styles.bio}>{profile.workExperience}</p>}
                    {!profile.professionalExperience?.length && !profile.workExperience && <p className={styles.muted}>Not added</p>}
                  </div>
                  <div><h3 className="text-sm font-bold">Certifications</h3><p className={styles.bio}>{profile.certifications || "Not added"}</p></div>
                </div>
              )}
            </Section>

            <Section title="Exam scores">
              {form ? <MenteeExamFields form={form} onChange={change} /> : (
                <>
                  <div className={styles.profileGroup}>
                    <h3>CAT percentiles</h3>
                    <Values items={CAT_PERCENTILES.map(([key, label]) => [label, profile.catHistory?.[key]])} />
                  </div>
                  <div className={styles.profileGroup}>
                    <h3>Other MBA exams</h3>
                    {otherExams.length ? otherExams.map((exam, index) => (
                      <Values key={`${exam.testName}-${index}`} items={[
                        ["Exam name", exam.testName], ["Score", exam.score], ["Overall percentile", exam.percentile],
                      ]} />
                    )) : <p className={styles.muted}>No other exams added.</p>}
                  </div>
                </>
              )}
            </Section>

            <Section title="Profile resume">
              {form ? (
                <FileUpload className={formStyles.upload} accent="var(--accent)" accept={RESUME_FILE_TYPES}
                  label={profile.resumeUrl || resume ? "Replace resume" : "Choose resume"}
                  fileName={resume?.name || (profile.resumeUrl ? "Resume on file" : undefined)}
                  description={resume ? "Uploads when you save changes." : "PDF, DOC or DOCX under 10 MB."}
                  disabled={saving} onSelect={setResume} onRemove={resume ? () => setResume(null) : undefined} />
              ) : profile.resumeUrl ? (
                <div><a className={styles.secondary} href={resolveUploadUrl(profile.resumeUrl)} target="_blank" rel="noopener noreferrer">
                  <Download size={16} aria-hidden="true" /> Download resume
                </a></div>
              ) : <p className={styles.muted}>No resume on file.</p>}
            </Section>
            {form && actions}
          </fieldset>
        </div>
      </form>
      <ChangePasswordPanel />
      <div className="mt-4"><DocumentManager /></div>
    </div>
  );
}
