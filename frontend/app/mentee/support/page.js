"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useCallback, useEffect, useState } from "react";
import { Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { supportApi } from "../../../lib/api";
import { formatDateTime } from "../../../components/ui/kit";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import WorkspaceDialog from "../../../components/shared/WorkspaceDialog";
import styles from "../../../components/shared/Workspace.module.css";

const CATEGORIES = ["General", "Booking", "Payments", "Mentors", "Technical"];
const STATUS_TONES = { IN_PROGRESS: "warning", RESOLVED: "success" };

function TicketStatus({ status }) {
  return <span className={`${styles.badge} capitalize`} data-tone={STATUS_TONES[status]}>{status.toLowerCase().replaceAll("_", " ")}</span>;
}

export default function MenteeSupportPage() {
  const [tickets, setTickets] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await supportApi.listMine();
      const list = result.data?.tickets || [];
      setTickets(list);
      setActiveId((current) => list.some((item) => item.id === current) ? current : list[0]?.id || null);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const active = tickets?.find((ticket) => ticket.id === activeId);

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Support" description="We reply within 24–48 hours on business days.">
        <button type="button" className={styles.primary} onClick={() => setNewOpen(true)}><Plus size={17} aria-hidden="true" /> New ticket</button>
      </WorkspacePageHeader>
      {loadError ? (
        <div className={styles.notice}>
          <p role="alert">We couldn’t load your tickets.</p>
          <button type="button" className={`${styles.secondary} mt-2`} onClick={load}>Try again</button>
        </div>
      ) : !tickets ? <LoadingSkeleton kind="support" label="Loading your tickets" /> : !tickets.length ? (
        <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
          <h2 className={styles.sectionTitle}>No tickets yet</h2>
          <p className={styles.muted}>Open a ticket for help with a booking, payment, or your account.</p>
        </section>
      ) : (
        <div className={styles.ticketGrid}>
          <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`} aria-label="Your support tickets">
            <h2 className={styles.sectionTitle}>Your tickets</h2>
            <ul className={`${styles.menteesList} ${styles.ticketList}`}>
              {tickets.map((ticket) => (
                <li key={ticket.id}>
                  <button type="button" aria-pressed={ticket.id === activeId} onClick={() => setActiveId(ticket.id)}>
                    <span className="min-w-0 flex-1">
                      <strong className="block">{ticket.subject}</strong>
                      <span className={`block text-sm ${styles.muted}`}>{formatDateTime(ticket.lastMessageAt)}</span>
                    </span>
                    <TicketStatus status={ticket.status} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {active && <TicketThread ticket={active} key={active.id} onUpdated={load} />}
        </div>
      )}
      {newOpen && <NewTicketDialog onClose={() => setNewOpen(false)} onCreated={(ticket) => {
        setNewOpen(false);
        setActiveId(ticket.id);
        void load();
      }} />}
    </div>
  );
}

function TicketThread({ ticket, onUpdated }) {
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const closed = ticket.status === "CLOSED";

  async function sendReply(event) {
    event?.preventDefault();
    if (!reply.trim() || sending || closed) return;
    setSending(true);
    try {
      await supportApi.reply(ticket.id, reply.trim());
      setReply("");
      await onUpdated();
    } catch (err) {
      toast.error(err.message || "Could not send your reply");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className={`${styles.panel} ${styles.stack} ${styles.panelPadding}`}>
      <header className="border-b border-[var(--rule)] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className={styles.sectionTitle}>{ticket.subject}</h2><TicketStatus status={ticket.status} />
        </div>
        <p className={styles.muted}>{ticket.category} · Opened {formatDateTime(ticket.createdAt)}</p>
      </header>
      <ol className="grid min-w-0 gap-3">
        {ticket.messages.map((message) => (
          <li key={message.id} className={`w-fit max-w-full border border-[var(--rule)] p-3 sm:max-w-[85%] ${
            message.isStaffReply ? "bg-[var(--tint)]" : "ms-auto bg-[var(--plum-tint)]"
          }`}>
            <p className={`mb-1 text-xs font-bold ${styles.muted}`}>
              {message.isStaffReply ? "PeerSupport team" : "You"} · {formatDateTime(message.createdAt)}
            </p>
            <p className={styles.bio}>{message.body}</p>
          </li>
        ))}
      </ol>

      {closed ? <p className={styles.muted}>This ticket is closed. Open a new one if you need more help.</p> : (
        <form className={styles.stack} onSubmit={sendReply}>
          <Field label="Reply" as="textarea" rows={3} maxLength={4000} value={reply}
            onChange={(event) => setReply(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void sendReply(event); }} />
          <div><button type="submit" className={styles.primary} disabled={sending || !reply.trim()}>
            <Send size={16} aria-hidden="true" /> {sending ? "Sending…" : "Send reply"}
          </button></div>
        </form>
      )}
    </section>
  );
}

function NewTicketDialog({ onClose, onCreated }) {
  const [form, setForm] = useState({ subject: "", category: "General", message: "" });
  const [submitting, setSubmitting] = useState(false);

  function field(name) {
    return { value: form[name], onChange: (event) => {
      const value = event.target.value;
      setForm((current) => ({ ...current, [name]: value }));
    } };
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    if (form.subject.trim().length < 5) return toast.error("Subject must be at least 5 characters");
    if (form.message.trim().length < 10) return toast.error("Please add a bit more detail");
    setSubmitting(true);
    try {
      const result = await supportApi.create({ subject: form.subject.trim(), category: form.category, message: form.message.trim() });
      toast.success("Ticket created");
      onCreated(result.data.ticket);
    } catch (err) {
      toast.error(err.message || "Could not create your ticket");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceDialog title="New support ticket" busy={submitting} onClose={onClose}>
      <form onSubmit={submit}>
        <fieldset className={`${styles.dialogBody} ${styles.stack}`} disabled={submitting}>
          <Field label="Subject" required minLength={5} maxLength={200} {...field("subject")} />
          <Field label="Category" as="select" {...field("category")}>
            {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
          </Field>
          <Field label="Message" as="textarea" rows={5} required minLength={10} maxLength={4000} {...field("message")} />
        </fieldset>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} disabled={submitting} onClick={onClose}>Cancel</button>
          <button type="submit" className={styles.primary} disabled={submitting}>{submitting ? "Creating…" : "Create ticket"}</button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}
