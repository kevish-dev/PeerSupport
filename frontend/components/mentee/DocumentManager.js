"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { menteeDocumentApi, API_BASE_URL } from "../../lib/api";
import FileUpload, { DOCUMENT_FILE_TYPES } from "../ui/file-upload";
import { OnboardingField as Field } from "../onboarding/OnboardingFlow";
import formStyles from "../onboarding/Onboarding.module.css";
import WorkspaceDialog from "../shared/WorkspaceDialog";
import styles from "../shared/Workspace.module.css";

/**
 * Manages a mentee's named resumes and college-specific SOPs.
 * Resumes are universal; an SOP is tied to the college it was written for.
 */
export default function DocumentManager() {
  const [documents, setDocuments] = useState({ resumes: [], sops: [] });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("RESUME");
  const [addOpen, setAddOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await menteeDocumentApi.list();
      setLoadFailed(false);
      setDocuments({ resumes: res.data?.resumes || [], sops: res.data?.sops || [] });
    } catch (err) {
      // A mentee who hasn't finished onboarding has no profile yet.
      setLoadFailed(err.status !== 404);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (doc) => {
    setDeleting(true);
    try {
      await menteeDocumentApi.remove(doc.id);
      setPendingDelete(null);
      toast.success(`${doc.name} deleted`);
      await load();
    } catch (err) {
      toast.error(err.message || "Could not delete that document");
    } finally {
      setDeleting(false);
    }
  };

  const items = tab === "RESUME" ? documents.resumes : documents.sops;

  return (
    <section className={`${styles.panel} ${styles.panelPadding}`} aria-labelledby="mentee-documents">
      <div className={styles.serviceHeader}>
        <div>
          <h2 className={styles.sectionTitle} id="mentee-documents">Booking documents</h2>
          <p className={styles.muted}>Save versions of your résumé and SOPs. Choose what to share when you book.</p>
        </div>
        <button type="button" className={styles.primary} onClick={() => setAddOpen(true)}>
          <Plus size={17} aria-hidden="true" /> Add document
        </button>
      </div>
      <div className={styles.switcher} role="group" aria-label="Document types">
        <button type="button" aria-pressed={tab === "RESUME"} onClick={() => setTab("RESUME")}>Résumés ({documents.resumes.length})</button>
        <button type="button" aria-pressed={tab === "SOP"} onClick={() => setTab("SOP")}>SOPs ({documents.sops.length})</button>
      </div>
      {loading ? <p role="status">Loading your documents…</p> : loadFailed ? (
        <div className={styles.stack}>
          <p role="alert">We couldn’t load your documents.</p>
          <div><button type="button" className={styles.secondary} onClick={load}>Try again</button></div>
        </div>
      ) : !items.length ? (
        <p className={styles.muted}>{tab === "RESUME" ? "No résumés in your document library yet." : "No statements of purpose added yet."}</p>
      ) : (
        <ul className={styles.sessionList}>
          {items.map((doc) => (
            <li key={doc.id}>
              <div className="min-w-0">
                <p className="font-bold">{doc.name}</p>
                {doc.targetCollege && <p className={styles.muted}>{doc.targetCollege}</p>}
              </div>
              <div className={styles.actions}>
                <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className={styles.secondary} aria-label={`Open ${doc.name}`}>
                  <ExternalLink size={16} aria-hidden="true" />
                </a>
                <button type="button" onClick={() => setPendingDelete(doc)} className={styles.secondary} aria-label={`Delete ${doc.name}`}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {addOpen && <AddDocumentModal defaultType={tab} onClose={() => setAddOpen(false)}
        onAdded={() => { setAddOpen(false); void load(); }} />}
      {pendingDelete && <WorkspaceDialog title="Delete document" description={`Remove “${pendingDelete.name}” from your document library?`}
        onClose={() => setPendingDelete(null)} busy={deleting}>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} disabled={deleting} onClick={() => setPendingDelete(null)}>Cancel</button>
          <button type="button" className={styles.primary} disabled={deleting} onClick={() => void handleDelete(pendingDelete)}>
            {deleting ? "Deleting…" : "Delete document"}
          </button>
        </div>
      </WorkspaceDialog>}
    </section>
  );
}

function AddDocumentModal({ defaultType, onClose, onAdded }) {
  const [type, setType] = useState(defaultType);
  const [name, setName] = useState("");
  const [targetCollege, setTargetCollege] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUpload = async (file, { signal }) => {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("folder", "general");

      const response = await fetch(`${API_BASE_URL}/upload`, {
        method: "POST",
        credentials: "include",
        signal,
        body,
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.message || "Upload failed");

      if (!payload.url) throw new Error("The upload returned no file. Try again.");
      setFileUrl(payload.url);
      setFileName(file.name);
      setName((current) => current || file.name.replace(/\.[^.]+$/, ""));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving || uploading) return;
    if (name.trim().length < 2) return toast.error("Give this document a name");
    if (!fileUrl) return toast.error("Upload a file first");
    if (type === "SOP" && !targetCollege.trim()) {
      return toast.error("An SOP needs the college it was written for");
    }

    setSaving(true);
    try {
      await menteeDocumentApi.add({
        type,
        name: name.trim(),
        fileUrl,
        targetCollege: type === "SOP" ? targetCollege.trim() : undefined,
      });
      toast.success("Document added");
      onAdded();
    } catch (err) {
      toast.error(err.message || "Could not save that document");
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceDialog title="Add a document" description="Uploads are private until you share them on a booking."
      onClose={onClose} busy={saving}>
      <form onSubmit={handleSave}>
        <fieldset className={`${styles.dialogBody} ${styles.stack}`} disabled={saving}>
          <Field label="Document type" as="select" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="RESUME">Résumé</option><option value="SOP">Statement of purpose</option>
          </Field>
          <Field label="Document name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
          {type === "SOP" && <Field label="Target college" required maxLength={160} value={targetCollege}
            onChange={(event) => setTargetCollege(event.target.value)} />}
          <FileUpload className={formStyles.upload} accent="var(--accent)"
            label={fileUrl ? "Replace document" : "Choose document"} accept={DOCUMENT_FILE_TYPES} maxMB={5}
            fileName={fileName} description={fileUrl ? "Uploaded. Save to add it to your library." : "PDF, DOC, DOCX or supported image under 5 MB."}
            disabled={saving} onSelect={handleUpload}
            onRemove={fileUrl ? () => { setFileUrl(""); setFileName(""); } : undefined} />
        </fieldset>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className={styles.primary} disabled={!fileUrl || uploading || saving}>{saving ? "Saving…" : "Save document"}</button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}
