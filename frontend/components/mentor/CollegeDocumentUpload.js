"use client";

import { useId, useRef, useState } from "react";
import { CircleAlert, FileCheck, FileText, Upload } from "lucide-react";

const documentTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const maxFileSize = 10 * 1024 * 1024;

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CollegeDocumentUpload({ file, hasSavedDocument, onChange, disabled }) {
  const id = useId();
  const input = useRef(null);
  const chooseButton = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");

  function selectDocument(files) {
    if (disabled || !files.length) return;

    const selected = files[0];
    if (files.length > 1) {
      setError("Choose one document at a time.");
    } else if (!documentTypes.includes(selected.type)) {
      setError("Choose a PDF, Word document, or a supported image.");
    } else if (!selected.size) {
      setError("This file is empty. Choose another document.");
    } else if (selected.size >= maxFileSize) {
      setError("This file is too large. Choose a document under 10 MB.");
    } else {
      setError("");
      onChange(selected);
    }
  }

  const hasDocument = Boolean(file || hasSavedDocument);
  const DocumentIcon = file ? FileCheck : hasSavedDocument ? FileText : Upload;

  return (
    <section aria-labelledby={`${id}-label`} className="rounded-xl border border-[#dddffa] bg-white p-3.5 sm:p-4">
      <h3 id={`${id}-label`} className="text-sm font-bold text-gray-900">
        College document for verification <span className="font-normal text-gray-500">(optional)</span>
      </h3>
      <p className="mt-1 text-xs text-gray-600">Add a student ID, degree, or marksheet.</p>

      <div
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          selectDocument(event.dataTransfer.files);
        }}
        className={`mt-3 flex flex-col gap-3 rounded-xl border border-dashed p-3 transition-colors sm:flex-row sm:items-center sm:justify-between ${
          isDragging ? "border-[#5061E4] bg-[#e8ebff]" : "border-[#c6cbef] bg-[#f7f8ff]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3" aria-live="polite">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${file ? "bg-emerald-100 text-emerald-800" : "bg-[#eaedff] text-[#414fc4]"}`}>
            <DocumentIcon size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900" title={file?.name}>
              {file?.name || (hasSavedDocument ? "Document on file" : "Add one document")}
            </p>
            <p className="mt-0.5 text-xs text-gray-600">
              {file
                ? `${formatFileSize(file.size)} · ${hasSavedDocument ? "Replaces the saved document on submit" : "Uploads when you submit your profile"}`
                : hasSavedDocument ? "Choose a new file to replace it" : "Choose a file or drag it here"}
            </p>
          </div>
        </div>

        <input
          ref={input}
          hidden
          type="file"
          name="collegeDocument"
          accept={documentTypes.join(",")}
          disabled={disabled}
          onChange={(event) => {
            selectDocument(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            ref={chooseButton}
            type="button"
            disabled={disabled}
            aria-describedby={`${id}-formats${error ? ` ${id}-error` : ""}`}
            onClick={() => input.current.click()}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#bec6f9] bg-white px-3 text-sm font-semibold text-[#3644b6] transition-colors hover:bg-[#eff1ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5061E4] disabled:opacity-50"
          >
            {hasDocument ? "Replace file" : "Choose file"}
          </button>
          {file && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setError("");
                onChange(null);
                chooseButton.current.focus();
              }}
              className="inline-flex min-h-10 items-center justify-center rounded-lg px-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-[#e9edff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5061E4] disabled:opacity-50"
            >
              {hasSavedDocument ? "Keep saved file" : "Remove file"}
            </button>
          )}
        </div>
      </div>
      <p id={`${id}-formats`} className="mt-2 text-xs text-gray-600">
        PDF, DOC, DOCX, JPG, PNG, WEBP, HEIC, or HEIF · Under 10 MB
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 flex items-start gap-1.5 text-xs font-medium text-red-700">
          <CircleAlert size={14} className="mt-px shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </section>
  );
}
