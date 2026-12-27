"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Edit2, Star, User } from "lucide-react";
import { toast } from "sonner";
import useAuthStore from "../../../store/useAuthStore";
import { mentorProfileApi, resolveUploadUrl } from "../../../lib/api";
import { mentorProfilePath } from "../../../lib/seo";
import FileUpload, { PHOTO_FILE_TYPES } from "../../../components/ui/file-upload";
import CollegeDocumentUpload from "../../../components/mentor/CollegeDocumentUpload";
import ChangePasswordPanel from "../../../components/auth/ChangePasswordPanel";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import formStyles from "../../../components/onboarding/Onboarding.module.css";
import styles from "../../../components/shared/Workspace.module.css";

const EXPERTISE_OPTIONS = [
  "Interview Preparation", "Resume Review", "Career Guidance", "Case Study Practice",
  "GD/WAT Preparation", "College Selection", "Application Strategy", "Mock Interviews",
  "Essay Writing", "Networking Tips",
];

const SCHOOLS = [
  "IIM Ahmedabad", "IIM Bangalore", "IIM Calcutta", "IIM Lucknow", "IIM Kozhikode", "IIM Indore",
  "ISB", "XLRI", "FMS Delhi", "MDI Gurgaon", "SP Jain", "JBIMS", "IMT Ghaziabad",
];

const parseLegacy = (value, fields) => {
  const parts = (value || "").split("|");
  return Object.fromEntries(fields.map((field, index) => [field, parts[index] || ""]));
};

const mobileDigits = (value) => (value || "").replace(/^\+91\s*/, "").replace(/\D/g, "").slice(0, 10);

function profileFields(profile) {
  const mba = profile.education?.mba || parseLegacy(profile.pgProfile, ["college", "specialization", "graduationYear"]);
  const undergraduate = profile.education?.undergraduate || parseLegacy(profile.ugCollegeProfile, ["college", "degree", "specialization", "graduationYear"]);
  const experience = profile.professionalExperience || parseLegacy(profile.workExperience, ["years", "company", "role"]);

  return {
    fullName: profile.name || "",
    contactNumber: mobileDigits(profile.contactNumber),
    mbaCollege: mba.college || "",
    mbaSpecialization: mba.specialization || "",
    mbaYear: mba.graduationYear || "",
    ugCollege: undergraduate.college || "",
    ugDegree: undergraduate.degree || "",
    ugSpecialization: undergraduate.specialization || "",
    ugYear: undergraduate.graduationYear || "",
    workYears: experience.years ?? "",
    workCompany: experience.company || "",
    workRole: experience.role || "",
    workSector: experience.sector || "",
    expertiseTags: profile.expertiseTags || [],
    bio: profile.bio || "",
  };
}

function ProfileSection({ title, children }) {
  return (
    <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

function ProfileValues({ fields }) {
  return (
    <dl className={styles.valuePairs}>
      {fields.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value || "Not added"}</dd></div>
      ))}
    </dl>
  );
}

export default function MentorProfilePage() {
  const { user, setUser } = useAuthStore();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [collegeDocument, setCollegeDocument] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function loadProfile() {
    setLoading(true);
    try {
      const result = await mentorProfileApi.getMine();
      setProfile(result.data.profile);
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadProfile(); }, []);

  useEffect(() => {
    if (!photo) {
      setPhotoPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function closeEditor() {
    setForm(null);
    setPhoto(null);
    setCollegeDocument(null);
    setError("");
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (saving || !form) return;
    const hasExperience = [form.workYears, form.workCompany, form.workRole, form.workSector].some((value) => String(value).trim());
    if (hasExperience && (String(form.workYears).trim() === "" || !form.workCompany.trim() || !form.workRole.trim())) {
      setError("Add the years, company and role for your work experience, or clear the work experience fields.");
      return;
    }
    if (!form.expertiseTags.length) {
      setError("Select at least one area of expertise.");
      return;
    }

    const data = {
      fullName: form.fullName.trim(),
      contactNumber: form.contactNumber,
      bio: form.bio,
      expertiseTags: form.expertiseTags,
      education: {
        mba: { college: form.mbaCollege, specialization: form.mbaSpecialization, graduationYear: Number(form.mbaYear) },
        undergraduate: { college: form.ugCollege, degree: form.ugDegree, specialization: form.ugSpecialization, graduationYear: Number(form.ugYear) },
      },
      professionalExperience: {
        hasExperience,
        ...(hasExperience ? {
          years: Number(form.workYears),
          company: form.workCompany,
          role: form.workRole,
          sector: form.workSector.trim(),
        } : {}),
      },
    };
    let payload = data;
    if (photo || collegeDocument) {
      payload = new FormData();
      for (const [key, value] of Object.entries(data)) {
        payload.append(key, typeof value === "object" ? JSON.stringify(value) : value);
      }
      if (photo) payload.append("profilePhoto", photo);
      if (collegeDocument) payload.append("collegeDocument", collegeDocument);
    }

    setError("");
    setSaving(true);
    try {
      const result = await mentorProfileApi.update(payload);
      setProfile(result.data.profile);
      if (result.data.user) setUser(result.data.user);
      toast.success(profile.approvalStatus === "REJECTED" ? "Profile resubmitted for review." : "Profile saved.");
      closeEditor();
    } catch (err) {
      setError(err.message || "We couldn’t save your profile. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!profile) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Profile Settings" />
        {loading ? <LoadingSkeleton kind="profile" label="Loading your profile" /> : (
          <ProfileSection title="Profile unavailable">
            <p>We couldn’t load your profile.</p>
            <div><button type="button" className={styles.secondary} onClick={() => void loadProfile()}>Try again</button></div>
          </ProfileSection>
        )}
      </div>
    );
  }

  const saved = profileFields(profile);
  const values = form || saved;
  const field = (name) => ({
    name,
    value: form[name],
    onChange: (event) => {
      const value = name === "contactNumber" ? mobileDigits(event.target.value) : event.target.value;
      setForm((current) => ({ ...current, [name]: value }));
      setError("");
    },
  });
  const approved = profile.approvalStatus === "APPROVED";
  const rejected = profile.approvalStatus === "REJECTED";
  const publicHref = approved && profile.searchProfileEnabled && profile.id ? mentorProfilePath(profile.id) : null;
  const displayName = values.fullName || saved.fullName || user?.name || "Mentor";
  const photoSrc = (photo && photoPreview) || resolveUploadUrl(profile.profilePhotoUrl || user?.profilePicture);
  const graduationLimits = { type: "number", min: 1950, max: new Date().getFullYear() + 10, required: true };
  const actions = form ? (
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} onClick={closeEditor} disabled={saving}>Cancel</button>
      <button type="submit" className={styles.primary} disabled={saving}>
        {saving ? "Saving…" : rejected ? "Save and resubmit" : "Save changes"}
      </button>
    </div>
  ) : (
    <button type="button" className={styles.primary} onClick={() => setForm(saved)}>
      <Edit2 size={16} aria-hidden="true" /> Edit profile
    </button>
  );

  const profileForm = (
    <form onSubmit={saveProfile} aria-busy={saving}>
      <WorkspacePageHeader title="Profile Settings" description="Manage what mentees see and keep your account details up to date.">
        {actions}
      </WorkspacePageHeader>

      {!approved && (
        <div className={styles.notice} data-tone={rejected ? "error" : undefined}>
          <strong>{rejected ? "Your application needs changes" : "Your mentor application is under review"}</strong>
          <p>{profile.adminReviewNotes || (rejected ? "Update the requested details and save to resubmit." : "You can configure services and availability once your application is approved.")}</p>
        </div>
      )}
      {error && <div className={styles.notice} data-tone="error" role="alert">{error}</div>}

      <div className={styles.profileGrid}>
        <aside className={`${styles.panel} ${styles.panelPadding} ${styles.stack} ${styles.identity}`}>
          <div className={styles.portrait}>
            {photoSrc ? <img src={photoSrc} alt="" referrerPolicy="no-referrer" /> : <User size={38} aria-hidden="true" />}
          </div>
          <h2>{displayName}</h2>
          {values.mbaCollege && <p>{[values.mbaCollege, values.mbaYear].filter(Boolean).join(" · ")}</p>}
          <p className={`${styles.statsLine} ${styles.muted}`}>
            {Number(profile.averageRating) > 0 ? (
              <span><Star size={16} aria-hidden="true" /> {Number(profile.averageRating).toFixed(1)} / 5</span>
            ) : <span>No ratings yet</span>}
            {typeof profile.totalSessions === "number" && <span>{profile.totalSessions} {profile.totalSessions === 1 ? "session" : "sessions"}</span>}
          </p>
          {form ? (
            <FileUpload
              label={photoSrc ? "Change profile photo" : "Choose profile photo"}
              accept={PHOTO_FILE_TYPES}
              accent="var(--accent)"
              className={formStyles.upload}
              fileName={photo?.name}
              description={photo ? "Uploads when you save changes." : "Supported images under 10 MB."}
              disabled={saving}
              onSelect={setPhoto}
              onRemove={photo ? () => setPhoto(null) : undefined}
            />
          ) : publicHref && (
            <Link className={styles.secondary} href={publicHref}>View public profile <ArrowUpRight size={16} aria-hidden="true" /></Link>
          )}
        </aside>

        <fieldset className={styles.stack} disabled={saving}>
          <ProfileSection title="About and expertise">
            {form ? (
              <>
                <Field label="Public bio" as="textarea" rows={5} required minLength={10} {...field("bio")} />
                <fieldset className={styles.stack}>
                  <legend className="mb-2 text-sm font-bold">Areas of expertise</legend>
                  <div className={styles.tags}>
                    {[...new Set([...EXPERTISE_OPTIONS, ...saved.expertiseTags])].map((tag) => {
                      const selected = form.expertiseTags.includes(tag);
                      return (
                        <button key={tag} type="button" className={styles.tag} aria-pressed={selected}
                          onClick={() => {
                            setForm((current) => ({
                              ...current,
                              expertiseTags: selected ? current.expertiseTags.filter((value) => value !== tag) : [...current.expertiseTags, tag],
                            }));
                            setError("");
                          }}>{tag}</button>
                      );
                    })}
                  </div>
                </fieldset>
              </>
            ) : (
              <>
                <p className={styles.bio}>{saved.bio || "No bio added yet."}</p>
                <div className={styles.tags}>
                  {saved.expertiseTags.map((tag) => <span key={tag} className={styles.tag}>{tag}</span>)}
                </div>
              </>
            )}
          </ProfileSection>

          <ProfileSection title="Education">
            <div className={styles.profileGroup}>
              <h3>MBA or postgraduate studies</h3>
              {form ? (
                <div className={styles.profileFields}>
                  <Field label="B-school" list="profile-schools" minLength={2} maxLength={120} required {...field("mbaCollege")} />
                  <datalist id="profile-schools">{SCHOOLS.map((school) => <option key={school} value={school} />)}</datalist>
                  <Field label="Specialization (optional)" maxLength={120} {...field("mbaSpecialization")} />
                  <Field label="Graduation year" {...graduationLimits} {...field("mbaYear")} />
                </div>
              ) : <ProfileValues fields={[["B-school", saved.mbaCollege], ["Specialization", saved.mbaSpecialization], ["Graduation year", saved.mbaYear]]} />}
            </div>
            <div className={styles.profileGroup}>
              <h3>Undergraduate studies</h3>
              {form ? (
                <div className={styles.profileFields}>
                  <Field label="College or university" minLength={2} maxLength={120} required {...field("ugCollege")} />
                  <Field label="Degree" minLength={2} maxLength={120} required {...field("ugDegree")} />
                  <Field label="Specialization (optional)" maxLength={120} {...field("ugSpecialization")} />
                  <Field label="Graduation year" {...graduationLimits} {...field("ugYear")} />
                </div>
              ) : <ProfileValues fields={[["College or university", saved.ugCollege], ["Degree", saved.ugDegree], ["Specialization", saved.ugSpecialization], ["Graduation year", saved.ugYear]]} />}
            </div>
          </ProfileSection>

          <ProfileSection title="Professional background">
            {form ? (
              <div className={styles.profileFields}>
                <Field label="Years of experience" type="number" min={0} max={60} step="any" {...field("workYears")} />
                <Field label="Company" maxLength={120} {...field("workCompany")} />
                <Field label="Role" maxLength={120} {...field("workRole")} />
                <Field label="Company sector" placeholder="E.g. financial services" maxLength={120} {...field("workSector")} />
              </div>
            ) : <ProfileValues fields={[
              ["Years of experience", saved.workYears === "" ? "" : String(saved.workYears)],
              ["Company", saved.workCompany], ["Role", saved.workRole], ["Company sector", saved.workSector],
            ]} />}
          </ProfileSection>

          <ProfileSection title="Account and verification">
            {form ? (
              <>
                <div className={styles.profileFields}>
                  <Field label="Full name" autoComplete="name" minLength={2} maxLength={100} required {...field("fullName")} />
                  <Field label="Account email" type="email" value={user?.email || profile.email || ""} readOnly />
                  <Field label="Mobile number" hint="Enter the 10 digits after +91." type="tel" inputMode="numeric"
                    autoComplete="tel-national" maxLength={10} pattern="[0-9]{10}" required {...field("contactNumber")} />
                </div>
                <CollegeDocumentUpload file={collegeDocument} hasSavedDocument={Boolean(profile.collegeDocumentUrl)}
                  onChange={setCollegeDocument} disabled={saving} />
              </>
            ) : <ProfileValues fields={[
              ["Account email", user?.email || profile.email],
              ["Mobile number", saved.contactNumber && `+91 ${saved.contactNumber}`],
              ["College verification document", profile.collegeDocumentUrl ? "On file" : "Not uploaded"],
            ]} />}
          </ProfileSection>
          {form && actions}
        </fieldset>
      </div>
    </form>
  );

  return (
    <div className={styles.page}>
      {profileForm}
      <ChangePasswordPanel />
    </div>
  );
}
