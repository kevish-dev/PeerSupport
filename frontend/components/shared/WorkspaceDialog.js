"use client";

import { useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import styles from "./Workspace.module.css";

export default function WorkspaceDialog({ title, description, onClose, busy = false, children }) {
  const opener = useRef(null);
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <Dialog.Overlay className={styles.dialogOverlay} />
      <Dialog.Content
        className={`${styles.panel} ${styles.dialog}`}
        {...(!description ? { "aria-describedby": undefined } : {})}
        onOpenAutoFocus={() => { opener.current = document.activeElement; }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
      >
        <div className={styles.dialogHeader}>
          <div>
            <Dialog.Title className={styles.sectionTitle}>{title}</Dialog.Title>
            {description && <Dialog.Description className={styles.muted}>{description}</Dialog.Description>}
          </div>
          <Dialog.Close className={styles.secondary} disabled={busy} aria-label="Close dialog"><X size={17} aria-hidden="true" /></Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Root>
  );
}
