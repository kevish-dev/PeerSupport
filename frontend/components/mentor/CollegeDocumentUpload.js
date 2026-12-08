"use client";

import FileUpload, { DOCUMENT_FILE_TYPES } from "../ui/file-upload";

export default function CollegeDocumentUpload({ file, hasSavedDocument, onChange, disabled }) {
  return (
    <section aria-label="College verification document" className="rounded-xl border border-[#dddffa] bg-white p-3.5 sm:p-4">
      <h3 className="text-sm font-bold text-gray-900">
        College document for verification <span className="font-normal text-gray-500">(optional)</span>
      </h3>
      <p className="mb-2 mt-1 text-xs text-gray-600">Add a student ID, degree, or marksheet.</p>
      <FileUpload
        label={file || hasSavedDocument ? "Replace verification document" : "Choose verification document"}
        accept={DOCUMENT_FILE_TYPES}
        fileName={file?.name || (hasSavedDocument ? "Document on file" : undefined)}
        description={file ? "Uploads when you submit your profile." : "PDF, DOC, DOCX, or supported image · Under 10 MB"}
        disabled={disabled}
        onSelect={(selectedFile) => onChange(selectedFile)}
        onRemove={file ? () => onChange(null) : undefined}
        removeLabel={hasSavedDocument ? "Keep saved verification document" : "Remove verification document"}
      />
    </section>
  );
}
