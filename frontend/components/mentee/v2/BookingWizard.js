"use client";

import { reportJourneyAction } from "../../observability/journeyTelemetry";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { useState, useEffect } from "react";
import { v2Api, authApi } from "../../../lib/api";
import { checkoutMobileNumber, checkoutRequestKey, openCashfreeCheckout } from "../../../lib/cashfreeCheckout";
import { toast } from "sonner";
import BookingExtras from "../BookingExtras";
import {
  Loader2, Check, ArrowLeft, ArrowRight,
  MessageSquare, FileText, Phone, Mail, IndianRupee,
  Calendar, Clock, Video, CheckCircle, AlertCircle,
} from "lucide-react";

function formatSlotTime(iso) {
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric", minute: "2-digit", hour12: true,
  });
}

function formatDate(date) {
  return date?.toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "short",
  });
}

// ─── Step Indicator ──────────────────────────────────────────────────────────

function StepIndicator({ current }) {
  const steps = ["Session Details", "Your Information", "Payment"];
  return (
    <div className="flex items-center justify-center gap-0 py-6 px-4 bg-white border-2 border-black rounded-2xl shadow-[3px_3px_0px_0px_#FDBA74] ">
      {steps.map((label, i) => {
        const stepNum = i + 1;
        const done = current > stepNum;
        const active = current === stepNum;
        return (
          <div key={i} className="flex items-center">
            {i > 0 && (
              <div className={`h-[3px] w-12 sm:w-16 mx-1 rounded-full transition-colors ${done ? "bg-[#22C55E]" : "bg-gray-300"}`} />
            )}
            <div className="flex flex-col items-center gap-1.5">
              <div className={`flex h-9 w-9 items-center justify-center rounded-full border-[2.5px] text-sm font-bold transition-all ${
                done ? "border-[#22C55E] bg-[#22C55E] text-white"
                : active ? "border-[#F59E0B] bg-[#F59E0B] text-white shadow-md"
                : "border-gray-300 bg-white text-gray-400"
              }`}>
                {done ? <Check size={16} /> : stepNum}
              </div>
              <span className={`text-[10px] font-bold ${
                done ? "text-[#22C55E]" : active ? "text-[#F59E0B]" : "text-gray-400"
              }`}>{label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Session Summary Card ────────────────────────────────────────────────────

function SessionSummary({ service, date, slot }) {
  return (
    <div className="rounded-2xl border-2 border-[#d1e7ff] p-5"
      style={{ background: "linear-gradient(135deg, #EEF0FF, #F0F9FF)" }}>
      <div className="flex items-center gap-2 mb-3">
        <CheckCircle size={18} className="text-[#22C55E]" />
        <span className="text-sm font-bold text-gray-700">Your Selected Session Details</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Service", value: service?.label || service?.title || service?.serviceName, sub: `${service?.durationMinutes || 60} min` },
          { label: "Date", value: formatDate(date) },
          { label: "Time", value: formatSlotTime(slot?.startTime) },
        ].map((item, i) => (
          <div key={i} className="rounded-xl border-2 border-gray-200 bg-white p-3">
            <p className="text-[10px] font-bold text-gray-400 uppercase">{item.label}</p>
            <p className="text-sm font-bold text-gray-900 mt-1">{item.value}</p>
            {item.sub && <p className="text-xs text-[#22C55E] font-bold mt-0.5">{item.sub}</p>}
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
      <h3 className="text-xl font-extrabold text-gray-900">Session Details</h3>
      <div>
        <label className="text-sm font-bold text-gray-800">
          What would you like to discuss? <span className="text-red-500">*</span>
        </label>
        <div className="relative mt-2">
          <MessageSquare size={16} className="absolute left-3 top-3.5 text-gray-400" />
          <textarea
            value={form.discussionTopic}
            onChange={(e) => setForm({ ...form, discussionTopic: e.target.value })}
            placeholder="Briefly describe what you'd like to cover in this session..."
            rows={4}
            className="w-full rounded-xl border-2 border-gray-200 bg-white pl-10 pr-4 py-3 text-sm focus:border-[#5061E4] focus:outline-none resize-none transition-colors"
          />
        </div>
        <p className="text-xs text-gray-400 mt-1">{form.discussionTopic.length}/1000</p>
      </div>
      <div>
        <label className="text-sm font-bold text-gray-800">Specific Questions (Optional)</label>
        <div className="relative mt-2">
          <FileText size={16} className="absolute left-3 top-3.5 text-gray-400" />
          <textarea
            value={form.specificQuestions}
            onChange={(e) => setForm({ ...form, specificQuestions: e.target.value })}
            placeholder="Any specific questions you'd like the mentor to prepare for?"
            rows={3}
            className="w-full rounded-xl border-2 border-gray-200 bg-white pl-10 pr-4 py-3 text-sm focus:border-[#5061E4] focus:outline-none resize-none transition-colors"
          />
        </div>
      </div>
      <div className="rounded-xl border-2 border-[#FBBF24]/30 bg-[#FFFBEB] p-4">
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
      <h3 className="text-xl font-extrabold text-gray-900">Your Information</h3>
      <div>
        <label className="text-sm font-bold text-gray-800">
          Email Address <span className="text-red-500">*</span>
        </label>
        <div className="relative mt-2">
          <Mail size={16} className="absolute left-3 top-3.5 text-gray-400" />
          <input
            type="email"
            value={form.menteeEmail}
            readOnly
            className="w-full rounded-xl border-2 border-gray-200 bg-gray-50 pl-10 pr-4 py-3 text-sm text-gray-500 cursor-not-allowed"
          />
        </div>
        <p className="text-xs text-gray-400 mt-1">Session confirmation and meeting link will be sent here</p>
      </div>
      <div>
        <label className="text-sm font-bold text-gray-800">
          Phone Number <span className="text-red-500">*</span>
        </label>
        <div className="relative mt-2">
          <Phone size={16} className="absolute left-3 top-3.5 text-gray-400" />
          <input
            type="tel"
            value={form.menteePhone}
            onChange={(e) => setForm({ ...form, menteePhone: e.target.value.replace(/[^0-9+\s-]/g, "") })}
            maxLength={17}
            placeholder="+91 XXXXX XXXXX"
            className="w-full rounded-xl border-2 border-gray-200 bg-white pl-10 pr-4 py-3 text-sm focus:border-[#5061E4] focus:outline-none transition-colors"
          />
        </div>
        <p className="text-xs text-gray-400 mt-1">For session reminders and updates</p>
      </div>
      {/* Session Summary */}
      <div className="rounded-xl border-2 border-gray-200 bg-[#FFF7F5] p-4 space-y-2">
        <p className="text-sm font-extrabold text-gray-900">Session Summary</p>
        {[
          ["Service:", service?.label || service?.title || service?.serviceName],
          ["Date & Time:", `${formatDate(date)} at ${formatSlotTime(slot?.startTime)}`],
          ["Duration:", `${service?.durationMinutes || 60} min`],
        ].map(([k, v], i) => (
          <div key={i} className="flex justify-between text-sm">
            <span className="text-gray-500">{k}</span>
            <span className="font-bold text-gray-900">{v}</span>
          </div>
        ))}
      </div>
      <div className="flex items-start gap-3 rounded-xl border-2 border-blue-200 bg-blue-50 p-4">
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
      <h3 className="text-xl font-extrabold text-gray-900">Payment Details</h3>
      {/* Price Breakdown - service charge only */}
      <div className="rounded-xl border-2 border-gray-200 bg-white p-5 space-y-3">
        <p className="text-base font-extrabold text-gray-900">Price Breakdown</p>
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">{service?.label || service?.title || service?.serviceName} ({service?.durationMinutes || 60} min)</span>
          <span className="font-bold">₹{price}</span>
        </div>
        <hr className="border-gray-200" />
        <div className="flex justify-between text-base">
          <span className="font-extrabold text-gray-900">Total Amount</span>
          <span className="font-extrabold text-[#22C55E]">₹{price}</span>
        </div>
      </div>
      {/* Session Confirmation */}
      <div className="rounded-xl border-2 border-gray-200 bg-[#FFF7F5] p-5 space-y-2">
        <div className="flex items-center gap-2 mb-2">
          <Calendar size={16} className="text-gray-600" />
          <span className="text-sm font-extrabold text-gray-900">Session Confirmation</span>
        </div>
        {[
          ["Mentor:", mentor?.name || "Mentor"],
          ["Service:", service?.label || service?.title || service?.serviceName],
          ["Date:", formatDate(date)],
          ["Time:", formatSlotTime(slot?.startTime)],
        ].map(([k, v], i) => (
          <div key={i} className="flex justify-between text-sm">
            <span className="text-gray-500">{k}</span>
            <span className="font-bold text-gray-900">{v}</span>
          </div>
        ))}
      </div>
      {/* Cancellation Policy */}
      <div className="rounded-xl border-2 border-[#FBBF24]/30 bg-[#FFFBEB] p-4">
        <p className="text-xs text-[#92400E]"><strong>Cancellation Policy:</strong> Cancel more than 24 hours before the session for a full refund, or 12 to 24 hours before for a 50% refund. Cancellations less than 12 hours before the session are non-refundable.</p>
      </div>
      {/* Terms */}
      <label className="flex items-start gap-3 cursor-pointer rounded-xl border-2 border-gray-200 p-4 hover:bg-gray-50 transition-colors">
        <input
          type="checkbox"
          checked={agreedToTerms}
          onChange={(e) => setAgreedToTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded accent-[#5061E4]"
        />
        <span className="text-sm text-gray-600">I agree to the <span className="text-[#5061E4] font-bold">terms and conditions</span> and the <a href="/refund-policy" target="_blank" rel="noreferrer" className="text-[#5061E4] font-bold">cancellation policy</a></span>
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
      <div className="flex items-center gap-4 rounded-2xl border-2 border-gray-200 bg-white p-4"
        style={{ background: "linear-gradient(90deg, #f8f9fa, #fff)" }}>
        {mentor?.profilePicture ? (
          <img src={mentor.profilePicture} alt={mentor.name} className="h-12 w-12 rounded-full border-2 border-black object-cover" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-black bg-[#5061E4] text-white font-bold text-lg">
            {(mentor?.name || "M")[0]}
          </div>
        )}
        <div>
          <h3 className="text-base font-extrabold text-gray-900">{mentor?.name || "Mentor"}</h3>
          <p className="text-xs text-gray-500">{mentor?.bio?.substring(0, 60) || "Expert Mentor"}</p>
        </div>
      </div>

      <SessionSummary service={service} date={date} slot={slot} />
      <StepIndicator current={step} />

      {/* Step Content */}
      <div className="rounded-2xl border-2 border-black bg-white p-6 shadow-[3px_3px_0px_0px_#5061E4]">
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
      <div className="flex justify-between items-center">
        <button
          onClick={step === 1 ? onBack : () => setStep((s) => s - 1)}
          className="flex items-center gap-2 rounded-full border-[3px] border-black bg-white px-5 py-2.5 text-sm font-bold hover:bg-gray-50 transition-colors"
          style={{ boxShadow: "3px 3px 0 0 #d1d5db" }}>
          <ArrowLeft size={14} /> Previous
        </button>

        {step < 3 ? (
          <button onClick={handleNext}
            className="flex items-center gap-2 rounded-full border-[3px] border-black bg-[#0D9488] px-6 py-2.5 text-sm font-bold text-white hover:-translate-y-0.5 transition-all"
            style={{ boxShadow: "3px 3px 0 0 #000" }}>
            Continue <ArrowRight size={14} />
          </button>
        ) : (
          <button onClick={handlePay} disabled={maintenance || loading || !agreedToTerms}
            className="flex items-center gap-2 rounded-full border-[3px] border-black bg-[#22C55E] px-6 py-2.5 text-sm font-bold text-white hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ boxShadow: "3px 3px 0 0 #000" }}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <IndianRupee size={14} />}
            {loading ? "Processing..." : `Pay ₹${service?.price || 0}`}
          </button>
        )}
      </div>
    </div>
  );
}
