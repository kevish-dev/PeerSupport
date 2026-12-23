"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { UserRound } from "lucide-react";
import useAuthStore from "../../store/useAuthStore";
import { mentorProfileApi, resolveUploadUrl } from "../../lib/api";
import CollegeDocumentUpload from "./CollegeDocumentUpload";
import FileUpload, { PHOTO_FILE_TYPES } from "../ui/file-upload";
import OnboardingFlow, { OnboardingField as Field, OnboardingGroup as Group } from "../onboarding/OnboardingFlow";
import styles from "../onboarding/Onboarding.module.css";

const STEPS = [
  { code: "basic_info", title: "Your details", detail: "Add a profile photo and the contact details for your account." },
  { code: "education", title: "Education", detail: "Add your MBA and undergraduate education so aspirants can find relevant experience." },
  { code: "professional_background", title: "Work background", detail: "Tell us about your work experience, if you have any. LinkedIn is optional." },
  { code: "expertise", title: "Mentor profile", detail: "Choose the topics you can help with and write a short introduction for mentees." },
  { code: "expertise", title: "Mentoring insights", detail: "Answer five questions about your B-school experience for the PeerSupport team to review." },
];

const MBA_COLLEGES = [
  "IIM Ahmedabad", "IIM Bangalore", "IIM Calcutta", "IIM Lucknow", "IIM Kozhikode",
  "FMS Delhi", "XLRI Jamshedpur", "SPJIMR Mumbai", "ISB Hyderabad",
];

const MENTORING_QUESTIONS = [
  ["mentoringQ1", "What did your institute’s selection process involve?", "Describe the rounds you went through, such as a written test, group discussion, or personal interview."],
  ["mentoringQ2", "How did the process differ for fresh graduates and applicants with work experience?", "Share patterns you observed in the questions or how candidates were evaluated."],
  ["mentoringQ3", "What should aspirants know before choosing your B-school?", "Share what sets the school apart from other options they might consider."],
  ["mentoringQ4", "What were the highlights and challenges of campus life?", "Think about academics, clubs, workload, or the campus community."],
  ["mentoringQ5", "What three things help a candidate do well in the interview?", "Give practical advice based on what you saw or experienced."],
];

const trackOnboarding = (event, stepNumber) => {
  const step = STEPS[stepNumber - 1]?.code;
  void mentorProfileApi.trackOnboarding(event, step).catch(() => {});
};

const EXPERTISE_OPTIONS = [
  "Interview Preparation",
  "Resume Review",
  "Career Guidance",
  "Case Study Practice",
  "GD/WAT Preparation",
  "College Selection",
  "Application Strategy",
  "Mock Interviews",
  "Essay Writing",
  "Networking Tips",
];

const parseLegacyProfile = (value, keys) =>
  Object.fromEntries(
    keys.map((key, index) => [key, (value || "").split("|")[index] || ""])
  );

const getEducationData = (profile) =>
  profile?.education || {
    mba: parseLegacyProfile(profile?.pgProfile, [
      "college",
      "specialization",
      "graduationYear",
    ]),
    undergraduate: parseLegacyProfile(profile?.ugCollegeProfile, [
      "college",
      "degree",
      "specialization",
      "graduationYear",
    ]),
  };

const getExperienceData = (profile) =>
  profile?.professionalExperience ||
  (() => {
    const legacy = parseLegacyProfile(profile?.workExperience, [
      "years",
      "company",
      "role",
    ]);
    return {
      hasExperience: Boolean(legacy.years || legacy.company || legacy.role),
      ...legacy,
    };
  })();

const compressImage = async (file, maxWidth = 800, maxHeight = 800, quality = 0.85) => {
  if (!file || !file.type.startsWith("image/")) return file;
  if (typeof window === "undefined" || !window.FileReader) return file;

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(file);

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              resolve(file);
            } else {
              const compressedFile = new File(
                [blob],
                file.name.replace(/\.[^/.]+$/, ".webp"),
                {
                  type: "image/webp",
                  lastModified: Date.now(),
                }
              );
              resolve(compressedFile);
            }
          },
          "image/webp",
          quality
        );
      };
      img.onerror = () => resolve(file);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
};

const firstGraduationYear = 1950;
const lastGraduationYear = () => new Date().getFullYear() + 10;

function GraduationYear(props) {
  const lastYear = lastGraduationYear();
  return (
    <Field label="Graduation year" as="select" required {...props}>
      <option value="">Select year</option>
      {Array.from({ length: lastYear - firstGraduationYear + 1 }, (_, index) => (
        <option key={lastYear - index} value={lastYear - index}>{lastYear - index}</option>
      ))}
    </Field>
  );
}

export default function MentorOnboardingWizard({
  existingProfile,
  onComplete,
}) {
  const { user, setUser } = useAuthStore();

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [loadedDraftKey, setLoadedDraftKey] = useState(null);
  const draftKey = user?.id ? `mentor-onboarding-draft:${user.id}` : null;
  useEffect(() => {
    if (draftKey) trackOnboarding("started");
  }, [draftKey]);

  const initialEducation = getEducationData(existingProfile);
  const initialExperience = getExperienceData(existingProfile);

  const [hasWorkExperience, setHasWorkExperience] = useState(
    existingProfile?.professionalExperience?.hasExperience !== undefined
      ? Boolean(existingProfile.professionalExperience.hasExperience)
      : Boolean(existingProfile?.workExperience)
  );

  const [formData, setFormData] = useState({
    profilePhotoUrl:
      existingProfile?.profilePhotoUrl || user?.profilePicture || "",
    fullName: user?.name || "",
    email: user?.email || "",
    contactNumber: (existingProfile?.contactNumber || "").replace(/^\+91\s*/, "").replace(/\D/g, "").slice(0, 10),

    mbaCollege: initialEducation.mba?.college || "",
    mbaSpecialization: initialEducation.mba?.specialization || "",
    mbaYear: initialEducation.mba?.graduationYear
      ? String(initialEducation.mba.graduationYear)
      : "",

    ugCollege: initialEducation.undergraduate?.college || "",
    ugDegree: initialEducation.undergraduate?.degree || "",
    ugSpecialization: initialEducation.undergraduate?.specialization || "",
    ugYear: initialEducation.undergraduate?.graduationYear
      ? String(initialEducation.undergraduate.graduationYear)
      : "",

    linkedInUrl: existingProfile?.linkedInUrl || "",
    workExperienceYears:
      initialExperience.years !== undefined && initialExperience.years !== null
        ? String(initialExperience.years)
        : "",
    company: initialExperience.company || "",
    role: initialExperience.role || "",
    sector: initialExperience.sector || "",

    expertiseTags: existingProfile?.expertiseTags || [],
    bio: existingProfile?.bio || "",

    mentoringQ1: existingProfile?.mentoringQA?.q1 || "",
    mentoringQ2: existingProfile?.mentoringQA?.q2 || "",
    mentoringQ3: existingProfile?.mentoringQA?.q3 || "",
    mentoringQ4: existingProfile?.mentoringQA?.q4 || "",
    mentoringQ5: existingProfile?.mentoringQA?.q5 || "",
  });

  const [files, setFiles] = useState({
    profilePhoto: null,
    collegeDocument: null,
  });

  const [photoPreviewUrl, setPhotoPreviewUrl] = useState("");

  useEffect(() => {
    if (!files.profilePhoto) {
      setPhotoPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(files.profilePhoto);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [files.profilePhoto]);

  useEffect(() => {
    if (!draftKey || existingProfile) return;
    try {
      const draft = window.localStorage.getItem(draftKey);
      if (draft) {
        const parsed = JSON.parse(draft);
        if (parsed.formData) {
          setFormData((current) => ({
            ...current,
            ...parsed.formData,
            profilePhotoUrl: parsed.formData.profilePhotoUrl || current.profilePhotoUrl || "",
          }));
        }
        if (typeof parsed.hasWorkExperience === "boolean") setHasWorkExperience(parsed.hasWorkExperience);
        if (Number.isInteger(parsed.currentStep)) {
          setCurrentStep(Math.min(STEPS.length, Math.max(1, parsed.currentStep)));
        }
      }
    } catch {
      // Continue with the default values when the saved draft cannot be read.
    } finally {
      setLoadedDraftKey(draftKey);
    }
  }, [draftKey, existingProfile]);

  useEffect(() => {
    if (!draftKey || existingProfile || loadedDraftKey !== draftKey) return;
    try {
      window.localStorage.setItem(draftKey, JSON.stringify({ formData, hasWorkExperience, currentStep }));
    } catch {
      // The form remains usable when browser storage is unavailable.
    }
  }, [draftKey, existingProfile, loadedDraftKey, formData, hasWorkExperience, currentStep]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "contactNumber") {
      const cleaned = value.replace(/\D/g, "").slice(0, 10);
      setFormData((prev) => ({ ...prev, [name]: cleaned }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleExpertiseToggle = (tag) => {
    setFormData((prev) => {
      const isSelected = prev.expertiseTags.includes(tag);
      return {
        ...prev,
        expertiseTags: isSelected
          ? prev.expertiseTags.filter((t) => t !== tag)
          : [...prev.expertiseTags, tag],
      };
    });
  };

  const handlePhotoChange = async (file, { signal }) => {
    setFiles((prev) => ({ ...prev, profilePhoto: file }));
    const compressed = await compressImage(file, 800, 800, 0.85);
    if (!signal.aborted) {
      setFiles((prev) => prev.profilePhoto === file ? { ...prev, profilePhoto: compressed } : prev);
    }
  };

  function getStepError(step) {
    if (step === 1) {
      if (!files.profilePhoto && !formData.profilePhotoUrl) return "Choose a profile photo to continue.";
      if (formData.fullName.trim().length < 2) return "Enter a full name with at least two characters.";
      if (!/^\d{10}$/.test(formData.contactNumber)) return "Enter a 10-digit mobile number.";
    }

    if (step === 2) {
      const education = [formData.mbaCollege, formData.ugCollege, formData.ugDegree];
      if (education.some((value) => value.trim().length < 2)) return "Complete your MBA and undergraduate education details.";
      const lastYear = lastGraduationYear();
      const years = [Number(formData.mbaYear), Number(formData.ugYear)];
      if (years.some((year) => !Number.isInteger(year) || year < firstGraduationYear || year > lastYear)) {
        return "Enter valid graduation years for both qualifications.";
      }
    }

    if (step === 3) {
      const linkedIn = formData.linkedInUrl.trim();
      if (linkedIn) {
        try {
          const url = new URL(linkedIn);
          const isLinkedIn = url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com");
          if (!isLinkedIn || !["http:", "https:"].includes(url.protocol)) return "Enter a valid LinkedIn profile URL.";
        } catch {
          return "Enter a valid LinkedIn profile URL starting with https://.";
        }
      }
      const years = Number(formData.workExperienceYears);
      if (hasWorkExperience && (
        !formData.workExperienceYears.trim() || !Number.isFinite(years) || years < 0 || years > 60
        || !formData.company.trim() || !formData.role.trim()
      )) {
        return "Enter your company, role, and years of work experience.";
      }
    }

    if (step === 4) {
      if (!formData.expertiseTags.length) return "Choose at least one area of expertise.";
      if (formData.bio.trim().length < 10) return "Write a bio with at least 10 characters.";
    }

    if (step === 5) {
      const incomplete = MENTORING_QUESTIONS.findIndex(([name]) => formData[name].trim().length < 30);
      if (incomplete !== -1) return `Write at least 30 characters for question ${incomplete + 1}.`;
    }

    return "";
  }

  function validateStep(step) {
    const message = getStepError(step);
    if (!message) return true;
    trackOnboarding("validation_failed", step);
    setError(message);
    return false;
  }

  function goToStep(step) {
    setError("");
    setCurrentStep(step);
  }

  const buildPayload = () => {
    const payload = new FormData();

    payload.append("fullName", formData.fullName.trim());
    payload.append("contactNumber", formData.contactNumber.trim());
    payload.append("bio", formData.bio);
    payload.append("expertiseTags", JSON.stringify(formData.expertiseTags));
    payload.append("linkedInUrl", formData.linkedInUrl.trim());
    payload.append(
      "education",
      JSON.stringify({
        mba: {
          college: formData.mbaCollege,
          specialization: formData.mbaSpecialization,
          graduationYear: Number(formData.mbaYear),
        },
        undergraduate: {
          college: formData.ugCollege,
          degree: formData.ugDegree,
          specialization: formData.ugSpecialization,
          graduationYear: Number(formData.ugYear),
        },
      })
    );
    payload.append(
      "professionalExperience",
      JSON.stringify({
        hasExperience: hasWorkExperience,
        ...(hasWorkExperience
          ? {
              years: Number(formData.workExperienceYears),
              company: formData.company,
              role: formData.role,
              sector: formData.sector.trim(),
            }
          : {}),
      })
    );
    payload.append(
      "mentoringQA",
      JSON.stringify({
        q1: formData.mentoringQ1,
        q2: formData.mentoringQ2,
        q3: formData.mentoringQ3,
        q4: formData.mentoringQ4,
        q5: formData.mentoringQ5,
      })
    );

    if (files.profilePhoto) {
      payload.append("profilePhoto", files.profilePhoto);
    } else if (formData.profilePhotoUrl) {
      payload.append("profilePhotoUrl", formData.profilePhotoUrl);
    }
    if (files.collegeDocument)
      payload.append("collegeDocument", files.collegeDocument);

    return payload;
  };

  const submitProfile = async (payload) => {
    const result = existingProfile
      ? await mentorProfileApi.update(payload)
      : await mentorProfileApi.create(payload);

    if (result?.data?.user) {
      setUser(result.data.user);
    }
    if (draftKey) {
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // Profile submission has already succeeded.
      }
    }
    toast.success(result?.message || "Mentor profile saved");
    onComplete?.();
  };

  async function handleAdvance() {
    setError("");
    if (!validateStep(currentStep)) return;

    if (currentStep < STEPS.length) {
      if (currentStep <= 3) trackOnboarding("step_completed", currentStep);
      goToStep(currentStep + 1);
      return;
    }

    // A restored draft can be missing a required file, even on the last step.
    for (let step = 1; step < currentStep; step += 1) {
      if (!validateStep(step)) {
        setCurrentStep(step);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      await submitProfile(buildPayload());
    } catch (err) {
      trackOnboarding("submission_failed", 5);
      setError(err?.message || "We couldn’t save your profile. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const photo = photoPreviewUrl || resolveUploadUrl(formData.profilePhotoUrl);
  const field = (name) => ({ name, value: formData[name], onChange: handleChange });

  return (
    <OnboardingFlow
      title={<>Set up your <span>mentor profile</span></>}
      description="Show aspirants what you can help with and share the experience behind your advice."
      steps={STEPS}
      step={currentStep}
      onBack={goToStep}
      onAdvance={handleAdvance}
      onInvalid={() => trackOnboarding("validation_failed", currentStep)}
      busy={isSubmitting}
      error={error}
      submitLabel="Submit mentor profile"
    >
      {currentStep === 1 && (
        <>
          <Group title="Profile photo" detail="Choose a clear photo mentees can recognize. It will appear on your mentor profile.">
            <div className={styles.photo}>
              <div className={styles.photoPreview}>
                {photo ? <img src={photo} alt="Your profile photo" referrerPolicy="no-referrer" /> : <UserRound size={28} aria-hidden="true" />}
              </div>
              <FileUpload
                className={styles.upload}
                accent="var(--accent)"
                label={photo ? "Change profile photo" : "Choose a profile photo"}
                accept={PHOTO_FILE_TYPES}
                fileName={files.profilePhoto?.name}
                description="Required · JPG, PNG, WEBP, HEIC or HEIF · Under 10 MB"
                onSelect={handlePhotoChange}
                onRemove={files.profilePhoto ? () => setFiles((prev) => ({ ...prev, profilePhoto: null })) : undefined}
                busyLabel="Preparing photo…"
              />
            </div>
          </Group>
          <div className={`${styles.fields} ${styles.columns}`}>
            <Field label="Full name" autoComplete="name" minLength={2} maxLength={100} required {...field("fullName")} />
            <Field label="Account email" type="email" value={formData.email} readOnly />
            <Field label="Mobile number" hint="Enter the 10 digits after +91." type="tel" inputMode="numeric"
              autoComplete="tel-national" pattern="[0-9]{10}" maxLength={10} required {...field("contactNumber")} />
          </div>
        </>
      )}

      {currentStep === 2 && (
        <>
          <Group title="MBA or postgraduate studies">
            <Field label="B-school" list="onboarding-mba-colleges" minLength={2} maxLength={120} required {...field("mbaCollege")} />
            <datalist id="onboarding-mba-colleges">
              {MBA_COLLEGES.map((college) => <option key={college} value={college} />)}
            </datalist>
            <div className={`${styles.fields} ${styles.yearColumns}`}>
              <Field label="Specialization (optional)" maxLength={120} {...field("mbaSpecialization")} />
              <GraduationYear {...field("mbaYear")} />
            </div>
          </Group>

          <Group title="Undergraduate studies">
            <Field label="College or university" minLength={2} maxLength={120} required {...field("ugCollege")} />
            <div className={`${styles.fields} ${styles.yearColumns}`}>
              <Field label="Degree" placeholder="E.g. B.Tech" minLength={2} maxLength={120} required {...field("ugDegree")} />
              <GraduationYear {...field("ugYear")} />
            </div>
            <Field label="Specialization (optional)" maxLength={120} {...field("ugSpecialization")} />
          </Group>

          <CollegeDocumentUpload
            file={files.collegeDocument}
            hasSavedDocument={Boolean(existingProfile?.collegeDocumentUrl)}
            onChange={(file) => setFiles((prev) => ({ ...prev, collegeDocument: file }))}
          />
        </>
      )}

      {currentStep === 3 && (
        <>
          <Field label="LinkedIn profile (optional)" type="url" placeholder="https://www.linkedin.com/in/your-profile" {...field("linkedInUrl")} />
          <fieldset className={styles.choices}>
            <legend>Do you have work experience?</legend>
            <div className={styles.choiceList}>
              <label className={styles.choice}>
                <input type="radio" name="hasWorkExperience" checked={hasWorkExperience} onChange={() => setHasWorkExperience(true)} /> Yes
              </label>
              <label className={styles.choice}>
                <input type="radio" name="hasWorkExperience" checked={!hasWorkExperience} onChange={() => setHasWorkExperience(false)} /> No
              </label>
            </div>
          </fieldset>
          {hasWorkExperience && (
            <Group title="Most recent role">
              <div className={`${styles.fields} ${styles.columns}`}>
                <Field label="Company" maxLength={120} required {...field("company")} />
                <Field label="Role" maxLength={120} required {...field("role")} />
                <Field label="Company sector" placeholder="E.g. financial services" maxLength={120} {...field("sector")} />
                <Field label="Years of experience" type="number" min={0} max={60} step="any" required {...field("workExperienceYears")} />
              </div>
            </Group>
          )}
        </>
      )}

      {currentStep === 4 && (
        <>
          <fieldset className={styles.choices}>
            <legend>Areas of expertise <span className={styles.required}>*</span></legend>
            <p className={styles.hint}>Choose at least one topic you’re comfortable mentoring on.</p>
            <div className={styles.choiceList}>
              {[...new Set([...EXPERTISE_OPTIONS, ...formData.expertiseTags])].map((option) => (
                <button key={option} type="button" className={styles.choice}
                  aria-pressed={formData.expertiseTags.includes(option)} onClick={() => handleExpertiseToggle(option)}>
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label="Public bio" as="textarea" rows={4} minLength={10} required
            hint="Mention your MBA journey and what someone can ask you for help with. At least 10 characters."
            {...field("bio")} />
        </>
      )}

      {currentStep === 5 && (
        <Group title="B-school experience" detail="Write between 30 and 1,500 characters for each answer.">
          {MENTORING_QUESTIONS.map(([name, label, hint]) => (
            <Field key={name} label={label} as="textarea" rows={3} minLength={30} maxLength={1500} required
              hint={hint} showCount {...field(name)} />
          ))}
        </Group>
      )}
    </OnboardingFlow>
  );
}
