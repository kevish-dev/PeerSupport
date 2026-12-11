"use client";

import { reportJourneyAction } from "../../observability/journeyTelemetry";
import Link from "next/link";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { useState, useEffect } from "react";
import { v2Api, authApi } from "../../../lib/api";
import { checkoutMobileNumber, checkoutRequestKey, openCashfreeCheckout } from "../../../lib/cashfreeCheckout";
import { toast } from "sonner";
import BookingExtras from "../BookingExtras";
import {
  Loader2, ArrowLeft, ArrowRight,
  MessageSquare, FileText, Phone, Mail, Calendar, Video,
} from "lucide-react";

import BookingProgress from "../BookingProgress";
import styles from "../../shared/Workspace.module.css";

function formatSlotTime(iso) {
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata",
  });
}

function formatDate(date) {
  return date?.toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata",
  });
}

// ─── Step Indicator ──────────────────────────────────────────────────────────

function SessionSummary({ mentor, service, date, slot }) {
  return (
    <section className={`${styles.panel} ${styles.identity} ${styles.panelPadding}`}>
      <div className="flex items-center gap-2 mb-3">
        <Calendar size={18} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <h3 className={styles.sectionTitle}>Session with {mentor?.name || "your mentor"}</h3>
      </div>
      <dl className={styles.workspaceSummary}>
        {[
          { label: "Service", value: service?.label || service?.title || service?.serviceName },
          { label: "Date and time (IST)", value: `${formatDate(date)} · ${formatSlotTime(slot?.startTime)}` },
          { label: "Duration", value: `${service?.durationMinutes || 60} min` },
        ].map(({ label, value }) => (
          <div key={label} className="min-w-0 border border-[var(--rule)] bg-[var(--surface)] p-3">
            <dt className="text-xs font-bold text-[var(--muted)]">{label}</dt>
            <dd className="mt-1 text-sm font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ─── Step 1: Session Details ─────────────────────────────────────────────────

function Step1({ form, setForm }) {
  return (
    <div className="space-y-5">
      <h3 className="text-xl font-extrabold text-[var(--ink)]">Session Details</h3>
      <div>
        <label className="text-sm font-bold text-[var(--ink)]">
          What would you like to discuss? <span className="text-red-500">*</span>
        </label>
        <div className="relative mt-2">
          <MessageSquare size={16} className="absolute left-3 top-3.5 text-[var(--muted)]" />
          <textarea
            aria-label="What would you like to discuss?"
            value={form.discussionTopic}
            maxLength={1000}
            onChange={(e) => setForm({ ...form, discussionTopic: e.target.value })}
            placeholder="Briefly describe what you'd like to cover in this session..."
            rows={4}
            className="w-full border border-[var(--rule)] bg-[var(--surface)] pl-10 pr-4 py-3 text-base focus:border-[var(--accent)] resize-none transition-colors"
          />
        </div>
        <p className="text-xs text-[var(--muted)] mt-1">{form.discussionTopic.length}/1000</p>
      </div>
      <div>
        <label className="text-sm font-bold text-[var(--ink)]">Specific Questions (Optional)</label>
        <div className="relative mt-2">
          <FileText size={16} className="absolute left-3 top-3.5 text-[var(--muted)]" />
          <textarea
            aria-label="Specific questions"
            value={form.specificQuestions}
            onChange={(e) => setForm({ ...form, specificQuestions: e.target.value })}
            placeholder="Any specific questions you'd like the mentor to prepare for?"
            rows={3}
            className="w-full border border-[var(--rule)] bg-[var(--surface)] pl-10 pr-4 py-3 text-base focus:border-[var(--accent)] resize-none transition-colors"
          />
        </div>
      </div>
    </div>
  );
}

// ─── Step 2: Your Information ────────────────────────────────────────────────

function Step2({ form, setForm }) {
  return (
    <div className="space-y-5">
      <h3 className="text-xl font-extrabold text-[var(--ink)]">Your Information</h3>
      <div>
        <label className="text-sm font-bold text-[var(--ink)]">
          Email Address <span className="text-red-500">*</span>
        </label>
        <div className="relative mt-2">
          <Mail size={16} className="absolute left-3 top-3.5 text-[var(--muted)]" />
          <input
            type="email"
            aria-label="Email address"
            value={form.menteeEmail}
            readOnly
            className="w-full border border-[var(--rule)] bg-[var(--tint)] pl-10 pr-4 py-3 text-sm text-[var(--muted)] cursor-not-allowed"
          />
        </div>
        <p className="text-xs text-[var(--muted)] mt-1">Session confirmation and meeting link will be sent here</p>
      </div>
      <div>
        <label className="text-sm font-bold text-[var(--ink)]">
          Phone Number <span className="text-red-500">*</span>
        </label>
        <div className="relative mt-2">
          <Phone size={16} className="absolute left-3 top-3.5 text-[var(--muted)]" />
          <input
            type="tel"
            aria-label="Phone number"
            value={form.menteePhone}
            onChange={(e) => setForm({ ...form, menteePhone: e.target.value.replace(/[^0-9+\s-]/g, "") })}
            maxLength={17}
            placeholder="+91 XXXXX XXXXX"
            className="w-full border border-[var(--rule)] bg-[var(--surface)] pl-10 pr-4 py-3 text-base focus:border-[var(--accent)] transition-colors"
          />
        </div>
        <p className={`${styles.muted} mt-1 text-xs`}>Enter an Indian mobile number for checkout.</p>
      </div>
      <div className="flex items-start gap-3 border border-[var(--rule)] border-s-[3px] border-s-[var(--accent)] bg-[var(--tint)] p-4">
        <Video size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <div>
          <p className="text-sm font-bold">How to join</p>
          <p className={`${styles.muted} mt-1 text-sm`}>Once your booking is confirmed, you can join the video call from My Sessions. We’ll also email the meeting link.</p>
        </div>
      </div>
    </div>
  );
}

// ─── Step 3: Payment ─────────────────────────────────────────────────────────

function Step3({ service, agreedToTerms, setAgreedToTerms, children }) {
  const price = service?.price || 0;
  return (
    <div className="space-y-5">
      <h3 className="text-xl font-extrabold text-[var(--ink)]">Review and pay</h3>
      <dl className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border border-[var(--rule)] bg-[var(--tint)] p-4">
        <dt className="font-bold">Total due</dt>
        <dd className="text-xl font-extrabold tabular-nums">₹{price}</dd>
      </dl>
      {children}
      <div className={`${styles.notice} mb-0`}>
        <h4 className="text-sm font-bold">Refunds if you cancel</h4>
        <dl className="mt-2 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          <div><dt className={styles.muted}>More than 24 hours before</dt><dd className="font-bold">100% refund</dd></div>
          <div><dt className={styles.muted}>12 to 24 hours before</dt><dd className="font-bold">50% refund</dd></div>
          <div><dt className={styles.muted}>Less than 12 hours before</dt><dd className="font-bold">No refund</dd></div>
        </dl>
      </div>
      {/* Terms */}
      <label className="flex items-start gap-3 cursor-pointer border border-[var(--rule)] p-4 hover:bg-[var(--tint)] transition-colors">
        <input
          type="checkbox"
          checked={agreedToTerms}
          onChange={(e) => setAgreedToTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
        />
        <span className="text-sm text-[var(--muted)]">I agree to the <Link href="/terms-of-service" target="_blank" rel="noreferrer" className="font-bold text-[var(--accent)] underline">terms and conditions</Link> and the <Link href="/refund-policy" target="_blank" rel="noreferrer" className="font-bold text-[var(--accent)] underline">cancellation policy</Link>.</span>
      </label>
    </div>
  );
}

// ─── Main Wizard ─────────────────────────────────────────────────────────────

export default function BookingWizard({ mentor, service, date, slot, onBack }) {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [form, setForm] = useState({
    discussionTopic: "",
    specificQuestions: "",
    menteeEmail: "",
    menteePhone: "",
  });
  // Shared documents and resurfaced feedback.
  const [extras, setExtras] = useState({});

  // Load user email on mount
  useEffect(() => {
    authApi.me().then((res) => {
      const user = res?.data?.user || res?.data;
      if (user?.email) setForm((f) => ({ ...f, menteeEmail: user.email }));
    }).catch(() => {});
  }, []);

  const validateStep = () => {
    if (step === 1) {
      if (form.discussionTopic.trim().length < 10) {
        reportJourneyAction("booking_create", "blocked");
        toast.error("Please describe what you want to discuss (min 10 characters)");
        return false;
      }
    }
    if (step === 2) {
      if (!checkoutMobileNumber(form.menteePhone)) {
        reportJourneyAction("booking_create", "blocked");
        toast.error("Enter a valid 10-digit Indian mobile number for checkout.");
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(s + 1, 3));
  };

  const handlePay = async () => {
    if (!agreedToTerms) {
      reportJourneyAction("booking_create", "blocked");
      toast.error("Please agree to the terms and conditions");
      return;
    }
    const phone = checkoutMobileNumber(form.menteePhone);
    if (!phone) {
      reportJourneyAction("booking_create", "blocked");
      toast.error("Enter a valid 10-digit Indian mobile number for checkout.");
      return;
    }
    setLoading(true);
    try {
      const res = await v2Api.createBooking({
        checkoutRequestId: checkoutRequestKey(mentor?.id, service?.id || service?.serviceId, slot.startTime, slot.endTime),
        mentorProfileId: mentor?.id,
        mentorServiceId: service?.id || service?.serviceId,
        startTime: slot.startTime,
        endTime: slot.endTime,
        discussionTopic: form.discussionTopic,
        specificQuestions: form.specificQuestions || undefined,
        menteePhone: phone,
        menteeEmail: form.menteeEmail,
        purposeOfCall: form.discussionTopic,
        sharedDocumentIds: extras.sharedDocumentIds?.length ? extras.sharedDocumentIds : undefined,
        sharedFeedbackBookingId: extras.sharedFeedbackBookingId,
      });

      await openCashfreeCheckout(res?.data?.order);
    } catch (error) {
      toast.error(error.message || "Booking failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.stack}>
      <SessionSummary mentor={mentor} service={service} date={date} slot={slot} />
      <BookingProgress step={step} />

      {/* Step Content */}
      <div className={`${styles.panel} ${styles.panelPadding}`}>
        {step === 1 && <Step1 form={form} setForm={setForm} />}
        {step === 2 && <Step2 form={form} setForm={setForm} />}
        {step === 3 && (
          <Step3 service={service} agreedToTerms={agreedToTerms} setAgreedToTerms={setAgreedToTerms}>
            <BookingExtras mentorProfileId={mentor?.id} value={extras} onChange={setExtras} />
          </Step3>
        )}
      </div>

      {/* Navigation */}
      <div className={`${styles.actions} justify-between`}>
        <button type="button"
          onClick={step === 1 ? onBack : () => setStep((s) => s - 1)}
          className={styles.secondary}
        >
          <ArrowLeft size={14} aria-hidden="true" /> {step === 1 ? "Change time" : "Previous"}
        </button>

        {step < 3 ? (
          <button type="button" onClick={handleNext} className={styles.primary}>
            Continue <ArrowRight size={14} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" onClick={handlePay} disabled={maintenance || loading || !agreedToTerms} className={styles.primary}>
            {loading && <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" />}
            {loading ? "Processing…" : `Pay ₹${service?.price || 0}`}
          </button>
        )}
      </div>
    </div>
  );
}
