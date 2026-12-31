"use client";

import { reportJourneyAction } from "../../observability/journeyTelemetry";
import Link from "next/link";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { useEffect, useId, useRef, useState } from "react";
import { menteeProfileApi, v2Api } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import { checkoutMobileNumber, checkoutRequestKey, forgetClosedCheckout, openCashfreeCheckout } from "../../../lib/cashfreeCheckout";
import { toast } from "sonner";
import BookingExtras from "../BookingExtras";
import {
  Loader2, ArrowLeft, ArrowRight,
  Calendar, Video,
} from "lucide-react";

import BookingProgress from "../BookingProgress";
import styles from "../../shared/Workspace.module.css";
import { OnboardingField as Field } from "../../onboarding/OnboardingFlow";
import formStyles from "../../onboarding/Onboarding.module.css";

const bookingEmailPattern = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+.-]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9-]*\.)+[A-Z]{2,}$/i;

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

function SessionDetails({ form, setForm }) {
  return (
    <div className={styles.stack}>
      <h3 className={styles.sectionTitle}>Session details</h3>
      <Field label="What would you like to discuss?" hint="Use at least 10 characters." as="textarea" rows={4}
        required maxLength={1000} value={form.discussionTopic}
        onChange={(event) => setForm({ ...form, discussionTopic: event.target.value })} />
      <Field label="Specific questions (optional)" as="textarea" rows={3} maxLength={2000}
        value={form.specificQuestions} onChange={(event) => setForm({ ...form, specificQuestions: event.target.value })} />
    </div>
  );
}

function BookingInformation({ email, onEmailChange, onEmailBlur, emailError, emailInput, phone, onPhoneChange, onPhoneBlur, phoneError, phoneInput, children }) {
  const emailId = useId();
  const phoneId = useId();

  return (
    <div className={styles.stack}>
      <h3 className={styles.sectionTitle}>Your information</h3>
      <p className={styles.muted}>You can edit your contact details for this booking.</p>
      <div className={formStyles.field}>
        <label htmlFor={emailId}>Email address <span aria-hidden="true">*</span></label>
        <input id={emailId} ref={emailInput} type="email" autoComplete="email" required value={email}
          aria-invalid={emailError || undefined} aria-describedby={emailId + "-hint"}
          className={formStyles.control} onChange={(event) => onEmailChange(event.target.value)} onBlur={onEmailBlur} />
        <p id={emailId + "-hint"} role={emailError ? "alert" : undefined}
          className={emailError ? "text-xs text-[#792138]" : formStyles.hint}>
          {emailError ? "Enter a valid email address." : "Your booking confirmation and meeting link will be sent here."}
        </p>
      </div>
      <div>
        <label className="block text-sm font-bold" htmlFor={phoneId}>Mobile number <span aria-hidden="true">*</span></label>
        <div className={`mt-1 flex items-stretch overflow-hidden rounded-lg border bg-[var(--surface)] focus-within:border-[var(--accent)] ${phoneError ? "border-[#92354f]" : "border-[var(--field-border)]"}`}>
          <span className="grid shrink-0 place-items-center border-e border-[var(--rule)] bg-[var(--tint)] px-3 text-sm font-bold" aria-hidden="true">+91</span>
          <input id={phoneId} ref={phoneInput} type="tel" inputMode="numeric" autoComplete="tel-national"
            aria-describedby={phoneId + "-hint"} aria-invalid={phoneError || undefined} required
            value={phone} onChange={(event) => onPhoneChange(event.target.value)} onBlur={onPhoneBlur}
            placeholder="98765 43210" className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base outline-none" />
        </div>
        <p id={phoneId + "-hint"} role={phoneError ? "alert" : undefined}
          className={`mt-1 text-xs ${phoneError ? "text-[#792138]" : styles.muted}`}>
          {phoneError ? "Enter a valid 10-digit Indian mobile number." : "Enter your 10-digit Indian mobile number. You can paste it with +91."}
        </p>
      </div>
      {children}
      <div className="flex items-start gap-3 border border-[var(--rule)] bg-[var(--tint)] p-4">
        <Video size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <div>
          <p className="text-sm font-bold">How to join</p>
          <p className={`${styles.muted} mt-1 text-sm`}>Once your booking is confirmed, you can join from My Sessions or use the link in your confirmation email.</p>
        </div>
      </div>
    </div>
  );
}

// ─── Step 3: Payment ─────────────────────────────────────────────────────────

function Step3({ service, agreedToTerms, setAgreedToTerms }) {
  const price = service?.price || 0;
  return (
    <div className="space-y-5">
      <h3 className="text-xl font-extrabold text-[var(--ink)]">Review and pay</h3>
      <dl className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border border-[var(--rule)] bg-[var(--tint)] p-4">
        <dt className="font-bold">Total due</dt>
        <dd className="text-xl font-extrabold tabular-nums">₹{price}</dd>
      </dl>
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

export default function BookingWizard({ mentor, service, date, slot, onBack, createBooking = v2Api.createBooking }) {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const accountId = useAuthStore((state) => state.user?.id);
  const accountEmail = useAuthStore((state) => state.user?.email || "");
  const emailInput = useRef(null);
  const phoneInput = useRef(null);
  const [checked, setChecked] = useState({ email: false, phone: false });
  const [savedContact, setSavedContact] = useState(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [form, setForm] = useState({
    discussionTopic: "",
    specificQuestions: "",
    menteeEmail: null,
    menteePhone: null,
  });
  // Shared documents and resurfaced feedback.
  const [extras, setExtras] = useState({});

  useEffect(() => {
    if (!accountId) return;
    const request = new AbortController();
    menteeProfileApi.getMine({ signal: request.signal }).then(({ data }) => {
      if (!request.signal.aborted && data?.profile) {
        setSavedContact({ accountId, email: data.profile.email, phone: data.profile.contactNumber });
      }
    }).catch(() => {
      // The booking contact fields remain editable if the profile is unavailable.
    });
    return () => request.abort();
  }, [accountId]);

  const contact = savedContact?.accountId === accountId ? savedContact : null;
  const email = form.menteeEmail ?? (contact?.email || accountEmail);
  const phone = form.menteePhone ?? (checkoutMobileNumber(contact?.phone) || "");
  const validEmail = bookingEmailPattern.test(email.trim());
  const mobile = checkoutMobileNumber(phone);

  function handlePhoneBlur() {
    if (phone.trim()) setChecked((current) => ({ ...current, phone: true }));
    if (mobile && form.menteePhone !== null) setForm((current) => ({ ...current, menteePhone: mobile }));
  }

  const validateStep = () => {
    if (step === 1) {
      if (form.discussionTopic.trim().length < 10) {
        reportJourneyAction("booking_create", "blocked");
        toast.error("Please describe what you want to discuss (min 10 characters)");
        return false;
      }
    }
    if (step === 2 && (!validEmail || !mobile)) {
      setChecked({ email: true, phone: true });
      (validEmail ? phoneInput : emailInput).current?.focus();
      reportJourneyAction("booking_create", "blocked");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(s + 1, 3));
  };

  const handlePay = async () => {
    if (loading || maintenance) return;
    if (!agreedToTerms) {
      reportJourneyAction("booking_create", "blocked");
      toast.error("Please agree to the terms and conditions");
      return;
    }
    if (!mobile || !validEmail) {
      reportJourneyAction("booking_create", "blocked");
      setChecked({ email: true, phone: true });
      setStep(2);
      return;
    }
    const requestDetails = [accountId, mentor?.id, service?.id || service?.serviceId, service?.price, slot.startTime, slot.endTime];
    setLoading(true);
    try {
      const res = await createBooking({
        checkoutRequestId: checkoutRequestKey(...requestDetails),
        mentorProfileId: mentor?.id,
        mentorServiceId: service?.id || service?.serviceId,
        startTime: slot.startTime,
        endTime: slot.endTime,
        discussionTopic: form.discussionTopic.trim(),
        specificQuestions: form.specificQuestions.trim() || undefined,
        menteePhone: mobile,
        menteeEmail: email.trim(),
        purposeOfCall: form.discussionTopic.trim(),
        sharedDocumentIds: extras.sharedDocumentIds?.length ? extras.sharedDocumentIds : undefined,
        sharedFeedbackBookingId: extras.sharedFeedbackBookingId,
      });

      await openCashfreeCheckout(res?.data?.order);
    } catch (error) {
      if (error.payload?.checkoutClosed) forgetClosedCheckout(...requestDetails);
      toast.error(error.message || "Booking failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.stack}>
      <SessionSummary mentor={mentor} service={service} date={date} slot={slot} />
      <BookingProgress step={step} />

      <div className={styles.actions}>
        <button type="button" disabled={loading} onClick={step === 1 ? onBack : () => setStep((current) => current - 1)}
          className={styles.secondary}>
          <ArrowLeft size={14} aria-hidden="true" /> {step === 1 ? "Change time" : "Back"}
        </button>
      </div>

      <div className={`${styles.panel} ${styles.panelPadding}`}>
        {step === 1 && <SessionDetails form={form} setForm={setForm} />}
        {step === 2 && (
          <BookingInformation email={email} emailInput={emailInput} emailError={checked.email && !validEmail}
            onEmailChange={(value) => setForm((current) => ({ ...current, menteeEmail: value }))}
            onEmailBlur={() => { if (email.trim()) setChecked((current) => ({ ...current, email: true })); }}
            phone={phone} phoneInput={phoneInput} phoneError={checked.phone && !mobile} onPhoneBlur={handlePhoneBlur}
            onPhoneChange={(value) => setForm((current) => ({ ...current, menteePhone: value }))}>
            <BookingExtras mentorProfileId={mentor?.id} value={extras} onChange={setExtras} />
          </BookingInformation>
        )}
        {step === 3 && <Step3 service={service} agreedToTerms={agreedToTerms} setAgreedToTerms={setAgreedToTerms} />}
      </div>

      <div className={`${styles.actions} justify-end`}>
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
