export const MENTEE_DOCUMENT_TYPES = {
  RESUME: { label: "Resume", plural: "Resumes", collection: "resumes" },
  SOP: { label: "Statement of purpose", plural: "SOPs", collection: "sops" },
  APPLICATION: { label: "Application form", plural: "Application forms", collection: "applications" },
};

export function menteeDocumentLabel({ type, targetCollege }) {
  const label = type === "SOP" ? "SOP" : MENTEE_DOCUMENT_TYPES[type]?.label || "Document";
  return [label, targetCollege].filter(Boolean).join(" · ");
}
