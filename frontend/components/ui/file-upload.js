"use client";

// DevClub File Upload's compact picker adapted for PeerSupport's single-file forms.
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { clsx } from "clsx";
import { UploadIcon } from "./file-upload-icon";

export const PHOTO_FILE_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif";
export const RESUME_FILE_TYPES = "application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const DOCUMENT_FILE_TYPES = `${RESUME_FILE_TYPES},${PHOTO_FILE_TYPES}`;
const MB = 1024 * 1024;

export default function FileUpload({
  label,
  accept,
  maxMB = 10,
  fileName,
  description,
  onSelect,
  onRemove,
  removeLabel = "Remove selected file",
  removeIcon,
  busyLabel = "Uploading…",
  disabled,
  compact = false,
  accent = "#5061E4",
  className,
}) {
  const id = useId();
  const inputRef = useRef(null);
  const buttonRef = useRef(null);
  const selectionRef = useRef(null);
  const dragDepth = useRef(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [error, setError] = useState("");
  const unavailable = disabled || busy;

  useEffect(() => () => selectionRef.current?.abort(), []);

  async function select(files) {
    if (unavailable || selectionRef.current || !files.length) return;
    const [file] = files;
    if (files.length > 1) {
      setError("Choose one file at a time.");
      return;
    }
    if (!accept.split(",").includes(file.type.toLowerCase())) {
      setError(accept === PHOTO_FILE_TYPES
        ? "Choose a JPG, PNG, WebP, HEIC or HEIF profile photo."
        : "Choose a supported file type.");
      return;
    }
    if (!file.size || file.size >= maxMB * MB) {
      setError(file.size ? `Choose a file under ${maxMB} MB.` : "This file is empty. Choose another file.");
      return;
    }

    const controller = new AbortController();
    selectionRef.current = controller;
    setError("");
    setBusy(true);
    try {
      await onSelect(file, { signal: controller.signal });
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message || "Could not use this file. Try again.");
    } finally {
      selectionRef.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className={clsx("min-w-0 text-left", className)}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={unavailable}
        aria-label={label}
        hidden
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          void select(files);
        }}
      />
      <div
        data-file-upload-zone=""
        data-dragging={dragging}
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          if (!unavailable) {
            dragDepth.current += 1;
            setDragging(true);
          }
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = unavailable ? "none" : "copy";
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          void select(Array.from(event.dataTransfer.files));
        }}
        className={clsx(
          "flex min-w-0 items-center gap-1 rounded-xl border border-dashed transition-colors",
          dragging ? "border-indigo-500 bg-indigo-50" : "border-gray-300 bg-white",
          compact ? "w-fit max-w-full" : "w-full",
        )}
      >
        <button
          ref={buttonRef}
          type="button"
          data-file-upload-button=""
          disabled={unavailable}
          aria-label={label}
          aria-describedby={[description && `${id}-description`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
          onClick={() => inputRef.current?.click()}
          onPointerEnter={() => setHovering(true)}
          onPointerLeave={() => setHovering(false)}
          onFocus={() => setHovering(true)}
          onBlur={() => setHovering(false)}
          className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 rounded-xl px-2 py-1.5 text-left text-xs font-semibold text-gray-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-500 disabled:opacity-55"
        >
          <span className="shrink-0"><UploadIcon compact open={!unavailable && (hovering || dragging)} accent={accent} /></span>
          <span className="min-w-0">
            <span className="block">{busy ? busyLabel : label}</span>
            {fileName && <span title={fileName} className="block truncate font-normal text-gray-600">{fileName}</span>}
          </span>
        </button>
        {fileName && onRemove && (
          <button
            type="button"
            data-file-upload-remove=""
            aria-label={removeLabel}
            title={removeLabel}
            disabled={unavailable}
            onClick={() => { setError(""); onRemove(); buttonRef.current?.focus(); }}
            className="mr-1 grid size-8 shrink-0 place-items-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-55"
          >
            {removeIcon ?? <X size={15} aria-hidden="true" />}
          </button>
        )}
      </div>
      {description && <p id={`${id}-description`} className="mt-1 text-xs text-gray-600">{description}</p>}
      {busy && <span role="status" className="sr-only">{busyLabel}</span>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
