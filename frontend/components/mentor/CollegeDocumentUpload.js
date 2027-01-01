"use client";

import FileUpload, { DOCUMENT_FILE_TYPES } from "../ui/file-upload";
import { OnboardingGroup } from "../onboarding/OnboardingFlow";
import styles from "../onboarding/Onboarding.module.css";

export default function CollegeDocumentUpload({ file, hasSavedDocument, onChange, disabled, removeIcon }) {
  return (
    <OnboardingGroup title="College verification document (optional)"
      detail="A student ID, degree certificate, or marksheet can help us verify your education.">
      <FileUpload
        className={styles.upload}
        accent="var(--accent)"
        label={file || hasSavedDocument ? "Replace verification document" : "Choose verification document"}
        accept={DOCUMENT_FILE_TYPES}
        fileName={file?.name || (hasSavedDocument ? "Document on file" : undefined)}
        description={file ? "Uploads when you submit your profile." : "PDF, DOC, DOCX, or supported image · Under 10 MB"}
        disabled={disabled}
        onSelect={onChange}
        onRemove={file ? () => onChange(null) : undefined}
        removeIcon={removeIcon}
        removeLabel={hasSavedDocument ? "Keep saved verification document" : "Remove verification document"}
      />
    </OnboardingGroup>
  );
}
