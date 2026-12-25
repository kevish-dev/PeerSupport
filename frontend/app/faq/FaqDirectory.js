"use client";

import LoadingSkeleton from "../../components/shared/LoadingSkeleton";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import PublicShell from "../../components/public/PublicShell";
import { contentApi, supportApi } from "../../lib/api";
import { mentorshipAnswers } from "../../lib/mentorshipAnswers";
import useAuthStore from "../../store/useAuthStore";
import { OnboardingField as Field } from "../../components/onboarding/OnboardingFlow";
import WorkspaceDialog from "../../components/shared/WorkspaceDialog";
import workspace from "../../components/shared/Workspace.module.css";
import styles from "../../components/public/Public.module.css";

const SUPPORT_CATEGORIES = ["General", "Booking", "Payments", "Mentors", "Technical"];

const normalizeQuestion = (question) => question.trim().toLowerCase().replace(/[?!.]+$/, "").trim();

export default function FaqDirectory({ initialFaqs }) {
  const [faqs, setFaqs] = useState(initialFaqs || []);
  const [loading, setLoading] = useState(!initialFaqs);
  const [category, setCategory] = useState("all");
  const [contactOpen, setContactOpen] = useState(false);
  const [query, setQuery] = useState("");
  const answers = useMemo(() => {
    const published = new Set(faqs.map(({ question }) => normalizeQuestion(question)));
    return [...mentorshipAnswers.filter(({ question }) => !published.has(normalizeQuestion(question))), ...faqs];
  }, [faqs]);

  useEffect(() => {
    if (initialFaqs) return;
    contentApi
      .listFaqs()
      .then((res) => setFaqs(res.data?.faqs || []))
      .catch(() => setFaqs([]))
      .finally(() => setLoading(false));
  }, [initialFaqs]);

  const categories = useMemo(() => {
    const present = [...new Set(answers.map((f) => f.category))];
    return [
      { value: "all", label: "All", count: answers.length },
      ...present.map((c) => ({
        value: c,
        label: c,
        count: answers.filter((f) => f.category === c).length,
      })),
    ];
  }, [answers]);

  const activeCategory = categories.some(({ value }) => value === category) ? category : "all";
  const search = query.trim().toLowerCase();
  const visible = answers.filter(({ category: answerCategory, question, answer }) =>
    (activeCategory === "all" || answerCategory === activeCategory) &&
    (!search || `${question} ${answer}`.toLowerCase().includes(search))
  );

  return (
    <PublicShell
      title="Help & FAQ"
      description="Answers to the questions we get asked most. Still stuck? Send us a message and we'll get back within 24–48 hours."
    >
      <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack} mb-4`} aria-label="FAQ filters">
        <Field label="Search FAQs" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder="E.g. bookings, refunds, or mock interviews" />
        {categories.length > 2 && (
          <div className={`${workspace.switcher} mb-0`} role="group" aria-label="FAQ categories">
            {categories.map(({ value, label, count }) => <button type="button" key={value}
              aria-pressed={activeCategory === value} onClick={() => setCategory(value)}>{label} ({count})</button>)}
          </div>
        )}
      </section>

      {loading && <LoadingSkeleton kind="faq" label="Loading more answers" />}
      <div className={styles.faqList} data-replay-public-copy="">
        {visible.map(({ id, question, answer }) => (
          <details key={id}><summary>{question}</summary><div className={styles.blockText}>{answer}</div></details>
        ))}
      </div>
      {!loading && visible.length === 0 && (
        <p role="status" className={`${workspace.panel} ${workspace.panelPadding}`}>No questions match your search.</p>
      )}

      <section className={`${workspace.panel} ${workspace.panelPadding} mt-6 flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className={workspace.sectionTitle}>Still need help?</h2>
          <p className={workspace.muted}>Open a support ticket and our team will reply by email.</p>
        </div>
        <button type="button" onClick={() => setContactOpen(true)} className={workspace.primary}>Contact support</button>
      </section>

      {contactOpen && <ContactSupportModal onClose={() => setContactOpen(false)} />}
    </PublicShell>
  );
}

function ContactSupportModal({ onClose }) {
  const { user } = useAuthStore();
  const [form, setForm] = useState({ subject: "", category: "General", message: "" });
  const [submitting, setSubmitting] = useState(false);

  function field(key) {
    return {
      value: form[key],
      onChange: (event) => {
        const value = event.target.value;
        setForm((previous) => ({ ...previous, [key]: value }));
      },
    };
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!user || submitting) return;
    if (form.subject.trim().length < 5) {
      toast.error("Please add a subject of at least 5 characters");
      return;
    }
    if (form.message.trim().length < 10) {
      toast.error("Please describe your issue in at least 10 characters");
      return;
    }

    setSubmitting(true);
    try {
      await supportApi.create({
        subject: form.subject.trim(),
        category: form.category,
        message: form.message.trim(),
      });
      toast.success("Ticket created. We’ll reply by email.");
      setForm({ subject: "", category: "General", message: "" });
      onClose();
    } catch (err) {
      toast.error(err.message || "Could not create your ticket");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceDialog title="Contact support" description="We reply within 24–48 hours on business days." onClose={onClose} busy={submitting}>
      {!user ? (
        <>
          <p className={workspace.dialogBody}>Sign in to link your ticket to your account and receive a reply.</p>
          <div className={workspace.dialogActions}><Link className={workspace.primary} href="/auth?mode=login">Sign in</Link></div>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <fieldset className={`${workspace.dialogBody} ${workspace.stack}`} disabled={submitting}>
            <Field label="Subject" required minLength={5} maxLength={200} {...field("subject")} />
            <Field label="Category" as="select" {...field("category")}>
              {SUPPORT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
            </Field>
            <Field label="Message" as="textarea" rows={5} required minLength={10} maxLength={4000}
              hint="Include the booking reference if it’s relevant." {...field("message")} />
          </fieldset>
          <div className={workspace.dialogActions}>
            <button type="button" className={workspace.secondary} disabled={submitting} onClick={onClose}>Cancel</button>
            <button type="submit" className={workspace.primary} disabled={submitting}>{submitting ? "Sending…" : "Send message"}</button>
          </div>
        </form>
      )}
    </WorkspaceDialog>
  );
}
