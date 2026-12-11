"use client";

import { reportJourneyAction } from "../../observability/journeyTelemetry";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { useState, useEffect } from "react";
import { v2Api, authApi } from "../../../lib/api";
import { checkoutMobileNumber, checkoutRequestKey, openCashfreeCheckout } from "../../../lib/cashfreeCheckout";
import { toast } from "sonner";
import BookingExtras from "../BookingExtras";
import {
  Loader2, ArrowLeft, ArrowRight,
  MessageSquare, FileText, Phone, Mail, IndianRupee,
  Calendar, Video, CheckCircle,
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

function SessionSummary({ service, date, slot }) {
  return (
    <div className={`${styles.panel} ${styles.panelPadding} bg-[var(--gold-tint)]`}>
      <div className="flex items-center gap-2 mb-3">
        <CheckCircle size={18} className="text-[#214e34]" />
        <span className="text-sm font-bold text-[var(--ink)]">Your Selected Session Details</span>
      </div>
      <div className={styles.workspaceSummary}>
        {[
          { label: "Service", value: service?.label || service?.title || service?.serviceName, sub: `${service?.durationMinutes || 60} min` },
          { label: "Date", value: formatDate(date) },
          { label: "Time", value: formatSlotTime(slot?.startTime) },
        ].map((item, i) => (
          <div key={i} className="border border-[var(--rule)] bg-[var(--surface)] p-3">
            <p className="text-[10px] font-bold text-[var(--muted)] uppercase">{item.label}</p>
            <p className="text-sm font-bold text-[var(--ink)] mt-1">{item.value}</p>
            {item.sub && <p className="text-xs text-[#214e34] font-bold mt-0.5">{item.sub}</p>}
          </div>
        ))}
      </div>
    </div>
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
      <div className="border border-[#FBBF24]/30 bg-[var(--gold-tint)] p-4">
        <p className="text-sm font-bold text-[#92400E]">💡 Ask mentor to check previous session feedback</p>
        <p className="text-xs text-[#92400E]/70 mt-1">The mentor will review your past session notes before this meeting for better continuity.</p>
      </div>
    </div>
  );
}

// ─── Step 2: Your Information ────────────────────────────────────────────────

function Step2({ form, setForm, service, date, slot }) {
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
        <p className="text-xs text-[var(--muted)] mt-1">For session reminders and updates</p>
      </div>
      {/* Session Summary */}
      <div className="border border-[var(--rule)] bg-[var(--tint)] p-4 space-y-2">
        <p className="text-sm font-extrabold text-[var(--ink)]">Session Summary</p>
        {[
          ["Service:", service?.label || service?.title || service?.serviceName],
          ["Date & Time:", `${formatDate(date)} at ${formatSlotTime(slot?.startTime)}`],
          ["Duration:", `${service?.durationMinutes || 60} min`],
        ].map(([k, v], i) => (
          <div key={i} className="flex flex-wrap justify-between gap-x-3 text-sm">
            <span className="text-[var(--muted)]">{k}</span>
            <span className="font-bold text-[var(--ink)]">{v}</span>
          </div>
        ))}
      </div>
      <div className="flex items-start gap-3 border border-blue-200 bg-blue-50 p-4">
        <Video size={16} className="text-blue-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-bold text-blue-900">Video Call Platform</p>
          <p className="text-xs text-blue-700">The session will be conducted via Google Meet. A meeting link will be sent to your email before the scheduled time.</p>
        </div>
      </div>
    </div>
  );
}

// ─── Step 3: Payment ─────────────────────────────────────────────────────────

function Step3({ service, date, slot, mentor, agreedToTerms, setAgreedToTerms }) {
  const price = service?.price || 0;
  return (
    <div className="space-y-5">
      <h3 className="text-xl font-extrabold text-[var(--ink)]">Payment Details</h3>
      {/* Price Breakdown - service charge only */}
      <div className="border border-[var(--rule)] bg-[var(--surface)] p-5 space-y-3">
        <p className="text-base font-extrabold text-[var(--ink)]">Price Breakdown</p>
        <div className="flex flex-wrap justify-between gap-x-3 text-sm">
          <span className="text-[var(--muted)]">{service?.label || service?.title || service?.serviceName} ({service?.durationMinutes || 60} min)</span>
          <span className="font-bold">₹{price}</span>
        </div>
        <hr className="border-[var(--rule)]" />
        <div className="flex flex-wrap justify-between gap-x-3 text-base">
          <span className="font-extrabold text-[var(--ink)]">Total Amount</span>
          <span className="font-extrabold text-[#214e34]">₹{price}</span>
        </div>
      </div>
      {/* Session Confirmation */}
      <div className="border border-[var(--rule)] bg-[var(--tint)] p-5 space-y-2">
        <div className="flex items-center gap-2 mb-2">
          <Calendar size={16} className="text-[var(--muted)]" />
          <span className="text-sm font-extrabold text-[var(--ink)]">Session Confirmation</span>
        </div>
        {[
          ["Mentor:", mentor?.name || "Mentor"],
          ["Service:", service?.label || service?.title || service?.serviceName],
          ["Date:", formatDate(date)],
          ["Time:", formatSlotTime(slot?.startTime)],
        ].map(([k, v], i) => (
          <div key={i} className="flex flex-wrap justify-between gap-x-3 text-sm">
            <span className="text-[var(--muted)]">{k}</span>
            <span className="font-bold text-[var(--ink)]">{v}</span>
          </div>
        ))}
      </div>
      {/* Cancellation Policy */}
      <div className="border border-[#FBBF24]/30 bg-[var(--gold-tint)] p-4">
        <p className="text-xs text-[#92400E]"><strong>Cancellation Policy:</strong> Cancel more than 24 hours before the session for a full refund, or 12 to 24 hours before for a 50% refund. Cancellations less than 12 hours before the session are non-refundable.</p>
      </div>
      {/* Terms */}
      <label className="flex items-start gap-3 cursor-pointer border border-[var(--rule)] p-4 hover:bg-[var(--tint)] transition-colors">
        <input
          type="checkbox"
          checked={agreedToTerms}
          onChange={(e) => setAgreedToTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
        />
        <span className="text-sm text-[var(--muted)]">I agree to the <a href="/terms-of-service" target="_blank" rel="noreferrer" className="font-bold text-[var(--accent)] underline">terms and conditions</a> and the <a href="/refund-policy" target="_blank" rel="noreferrer" className="text-[var(--accent)] font-bold">cancellation policy</a></span>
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
    <div className="space-y-6">
      {/* Mentor Card */}
      <div className={`${styles.panel} flex items-center gap-3 p-4`}>
        {mentor?.profilePicture ? (
          <img src={mentor.profilePicture} alt={mentor.name} className="h-12 w-12 rounded-full border border-[var(--rule)] object-cover" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--rule)] bg-[var(--ink)] text-white font-bold text-lg">
            {(mentor?.name || "M")[0]}
          </div>
        )}
        <div>
          <h3 className="text-base font-extrabold text-[var(--ink)]">{mentor?.name || "Mentor"}</h3>
          <p className="text-xs text-[var(--muted)]">{mentor?.bio?.substring(0, 60) || "Expert Mentor"}</p>
        </div>
      </div>

      <SessionSummary service={service} date={date} slot={slot} />
      <BookingProgress step={step} />

      {/* Step Content */}
      <div className={`${styles.panel} ${styles.panelPadding}`}>
        {step === 1 && <Step1 form={form} setForm={setForm} />}
        {step === 2 && <Step2 form={form} setForm={setForm} service={service} date={date} slot={slot} />}
        {step === 3 && (
          <div className="space-y-5">
            <BookingExtras
              mentorProfileId={mentor?.id}
              value={extras}
              onChange={setExtras}
            />
            <Step3
              service={service}
              date={date}
              slot={slot}
              mentor={mentor}
              agreedToTerms={agreedToTerms}
              setAgreedToTerms={setAgreedToTerms}
            />
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className={`${styles.actions} justify-between`}>
        <button
          onClick={step === 1 ? onBack : () => setStep((s) => s - 1)}
          className={styles.secondary}
         >
          <ArrowLeft size={14} /> Previous
        </button>

        {step < 3 ? (
          <button onClick={handleNext}
            className="flex items-center gap-2 rounded-full border border-[var(--rule)] bg-[var(--ink)] px-6 py-2.5 text-sm font-bold text-white motion-safe:transition-colors"
           >
            Continue <ArrowRight size={14} />
          </button>
        ) : (
          <button onClick={handlePay} disabled={maintenance || loading || !agreedToTerms}
            className="flex items-center gap-2 rounded-full border border-[var(--rule)] bg-[var(--ink)] px-6 py-2.5 text-sm font-bold text-white motion-safe:transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
           >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <IndianRupee size={14} />}
            {loading ? "Processing..." : `Pay ₹${service?.price || 0}`}
          </button>
        )}
      </div>
    </div>
  );
}
