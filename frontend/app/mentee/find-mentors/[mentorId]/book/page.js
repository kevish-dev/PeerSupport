"use client";
import { useMaintenanceStore } from "../../../../../store/useMaintenanceStore";
import { useState, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CheckCircle, Calendar, Mail, Phone, Video } from "lucide-react";
import { publicMentorApi, bookingApi, resolveUploadUrl } from "../../../../../lib/api";
import { checkoutMobileNumber, checkoutRequestKey, openCashfreeCheckout } from "../../../../../lib/cashfreeCheckout";
import useAuthStore from "../../../../../store/useAuthStore";

import BookingProgress from "../../../../../components/mentee/BookingProgress";
import WorkspacePageHeader from "../../../../../components/shared/WorkspacePageHeader";
import styles from "../../../../../components/shared/Workspace.module.css";

function formatTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  return `${String(h > 12 ? h - 12 : h || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
}

/* ── Stepper ── */
export default function BookSessionPage() {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const params = useParams();
  const router = useRouter();
  const sp = useSearchParams();
  const { user } = useAuthStore();

  const [mentor, setMentor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [checkFeedback, setCheckFeedback] = useState(false);

  // Form data
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const serviceId = sp.get("serviceId") || "";
  const service = mentor?.services?.find((item) => item.id === serviceId);
  const serviceLabel = service?.label || service?.serviceName;
  const price = service?.price;
  const duration = service?.durationMinutes;
  const date = sp.get("date") || "";
  const dateLabel = sp.get("dateLabel") || "";
  const slotTime = sp.get("slotTime") || "";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await publicMentorApi.getMentorProfile(params.mentorId);
        if (!cancelled) setMentor(res.data);
      } catch { if (!cancelled) toast.error("Failed to load"); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [params.mentorId]);

  useEffect(() => {
    if (user) {
      setEmail(user.email || "");
    }
  }, [user]);

  if (loading || !mentor || !service) {
    return (
      <div className={styles.page}>
        <WorkspacePageHeader title="Book a Session" />
        {loading ? <p role="status">Loading booking details…</p> : (
          <div className={styles.notice}>
            <p role="alert">This booking option is unavailable. Choose an available service and time on the mentor’s profile.</p>
            <Link className={`${styles.secondary} mt-2`} href={`/mentee/find-mentors/${params.mentorId}`}>Back to profile</Link>
          </div>
        )}
      </div>
    );
  }

  const handlePay = async () => {
    if (!agreedTerms) { toast.error("Please agree to terms"); return; }
    if (!user) { router.push("/auth?mode=login"); return; }
    const mobile = checkoutMobileNumber(phone);
    if (!mobile) { toast.error("Enter a valid 10-digit Indian mobile number for checkout."); return; }
    setSubmitting(true);
    try {
      const start = new Date(`${date}T${slotTime.length === 5 ? slotTime + ":00" : slotTime}+05:30`);
      if (!Number.isFinite(start.getTime())) throw new Error("Choose an available slot first");
      const end = new Date(start.getTime() + duration * 60_000);
      const res = await bookingApi.initiate({
        checkoutRequestId: checkoutRequestKey(mentor.id, serviceId, start.toISOString(), end.toISOString()),
        mentorProfileId: mentor.id,
        mentorServiceId: serviceId,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        menteeEmail: email,
        menteePhone: mobile,
        purposeOfCall: purpose || undefined,
        notes: notes || undefined,
      });
      await openCashfreeCheckout(res?.data?.order);
    } catch (err) { toast.error(err.message || "Booking failed"); }
    finally { setSubmitting(false); }
  };

  const canGoStep2 = purpose.trim().length >= 10;
  const canGoStep3 = email.trim().length > 0 && Boolean(checkoutMobileNumber(phone));

  return (
    <>

      <div className={styles.page}>
        <div className="max-w-3xl">
          {/* Back */}
          <Link href={`/mentee/find-mentors/${params.mentorId}`} className="mb-6 inline-flex items-center gap-2 border border-[var(--rule)] bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--ink)] transition no-underline">
            <ArrowLeft className="h-4 w-4" /> Back to Profile
          </Link>

          <WorkspacePageHeader title="Book a Session" description={`Schedule your mentoring session with ${mentor.name}.`} />

          {/* Mentor mini card */}
          <div className="mt-5 flex items-center gap-4 border border-[var(--rule)] bg-[var(--surface)] p-4 ">
            <div className="h-12 w-12 shrink-0 overflow-hidden border border-[var(--rule)] bg-[var(--tint)]">
              {mentor.profilePicture ? <img src={resolveUploadUrl(mentor.profilePicture)} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center font-black text-[var(--accent)]">{mentor.name?.charAt(0)}</div>}
            </div>
            <div>
              <h3 className="font-extrabold text-[var(--ink)]">{mentor.name}</h3>
              <p className="text-xs font-semibold text-[var(--accent)]">{mentor.expertiseTags?.slice(0,2).join(" & ") || "Mentor"}</p>
            </div>
          </div>

          {/* Selected session summary */}
          <div className="mt-4 border border-[var(--rule)] bg-[var(--gold-tint)] p-4 ">
            <div className="flex items-center gap-2 mb-3"><CheckCircle className="h-4 w-4 text-[#72521f]" /><span className="text-sm font-extrabold text-[var(--ink)]">Your Selected Session Details</span></div>
            <p className="text-xs text-[var(--muted)] mb-3">Review your selections below and continue filling in additional details</p>
            <div className={styles.workspaceSummary}>
              <div className="border border-[var(--rule)] bg-[var(--surface)] p-3"><p className="text-[10px] font-semibold text-[var(--muted)]">Service</p><p className="text-sm font-bold text-[var(--ink)]">{serviceLabel}</p><p className="text-xs text-[#214e34] font-semibold">{duration >= 60 ? `${duration/60} hour` : `${duration} min`}</p></div>
              <div className="border border-[var(--rule)] bg-[var(--surface)] p-3"><p className="text-[10px] font-semibold text-[var(--muted)]">Date</p><p className="text-sm font-bold text-[var(--ink)]">{dateLabel}</p></div>
              <div className="border border-[var(--rule)] bg-[var(--surface)] p-3"><p className="text-[10px] font-semibold text-[var(--muted)]">Time</p><p className="text-sm font-bold text-[var(--ink)]">{formatTime(slotTime)}</p></div>
            </div>
          </div>

          {/* Stepper */}
          <div className="mt-5"><BookingProgress step={step} /></div>

          {/* ── Step 1: Session Details ── */}
          {step === 1 && (
            <div className="mt-5 border border-[var(--rule)] bg-[var(--surface)] p-6 ">
              <h2 className="text-lg font-black text-[var(--ink)] mb-5">Session Details</h2>
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-bold text-[var(--ink)] mb-2">What would you like to discuss? *</label>
                  <textarea aria-label="What would you like to discuss?" value={purpose} onChange={(e) => setPurpose(e.target.value)} rows={4} placeholder="Briefly describe what you'd like to cover in this session..." className="w-full border border-[var(--rule)] bg-[var(--tint)] p-4 text-sm text-[var(--ink)] placeholder-gray-400 focus:border-[var(--accent)] resize-none" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[var(--ink)] mb-2">Specific Questions (Optional)</label>
                  <textarea aria-label="Specific questions" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Any specific questions you'd like the mentor to prepare for?" className="w-full border border-[var(--rule)] bg-[var(--tint)] p-4 text-sm text-[var(--ink)] placeholder-gray-400 focus:border-[var(--accent)] resize-none" />
                </div>
                <label className="flex items-start gap-3 bg-[var(--gold-tint)] border border-[var(--rule)] p-4 cursor-pointer">
                  <input type="checkbox" checked={checkFeedback} onChange={(e) => setCheckFeedback(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#F59E0B]" />
                  <div><p className="text-sm font-bold text-[var(--ink)]">Ask mentor to check previous session feedback</p><p className="text-xs text-[var(--muted)]">The mentor will review your past session notes before this meeting for better continuity</p></div>
                </label>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-4">
                <button disabled className="flex items-center gap-2 border border-[var(--rule)] px-5 py-2.5 text-sm font-bold text-gray-300"><ArrowLeft className="h-4 w-4" /> Previous</button>
                <button onClick={() => { if (canGoStep2) setStep(2); else toast.error("Please describe your discussion topic (min 10 chars)"); }} className="flex items-center gap-2 border border-[var(--rule)] bg-[var(--ink)] px-6 py-2.5 text-sm font-extrabold text-white transition ">Continue <ArrowRight className="h-4 w-4" /></button>
              </div>
            </div>
          )}

          {/* ── Step 2: Your Information ── */}
          {step === 2 && (
            <div className="mt-5 border border-[var(--rule)] bg-[var(--surface)] p-6 ">
              <h2 className="text-lg font-black text-[var(--ink)] mb-5">Your Information</h2>
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-bold text-[var(--ink)] mb-2">Email Address *</label>
                  <div className="flex items-center gap-3 border border-[var(--rule)] bg-[var(--tint)] px-4 py-3"><Mail className="h-4 w-4 text-[var(--muted)] shrink-0" /><input type="email" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your.email@example.com" className="min-w-0 flex-1 bg-transparent text-base text-[var(--ink)] placeholder-gray-400 focus:outline-none" /></div>
                  <p className="mt-1 text-xs text-[var(--muted)]">Session confirmation and meeting link will be sent here</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-[var(--ink)] mb-2">Phone Number *</label>
                  <div className="flex items-center gap-3 border border-[var(--rule)] bg-[var(--tint)] px-4 py-3"><Phone className="h-4 w-4 text-[var(--muted)] shrink-0" /><input type="tel" aria-label="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={17} placeholder="+91 XXXXX XXXXX" className="min-w-0 flex-1 bg-transparent text-base text-[var(--ink)] placeholder-gray-400 focus:outline-none" /></div>
                  <p className="mt-1 text-xs text-[var(--muted)]">For session reminders and updates</p>
                </div>
                <div className="border border-[var(--rule)] bg-[var(--tint)] p-4 text-sm space-y-2">
                  <h4 className="font-bold text-[var(--ink)]">Session Summary</h4>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">Service:</span><span className="font-bold">{serviceLabel}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">Date & Time:</span><span className="font-bold">{dateLabel} at {formatTime(slotTime)}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">Duration:</span><span className="font-bold">{duration >= 60 ? `${duration/60} hour` : `${duration} min`}</span></div>
                </div>
                <div className="flex items-start gap-3 bg-[var(--tint)] border border-[var(--rule)] p-4">
                  <Video className="h-5 w-5 text-[#3B82F6] shrink-0 mt-0.5" />
                  <div><p className="text-sm font-bold text-[var(--ink)]">Video Call Platform</p><p className="text-xs text-[var(--muted)]">The session will be conducted via Google Meet. A meeting link will be sent to your email before the scheduled time.</p></div>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-4">
                <button onClick={() => setStep(1)} className="flex items-center gap-2 border border-[var(--rule)] bg-[var(--surface)] px-5 py-2.5 text-sm font-bold text-[var(--ink)] "><ArrowLeft className="h-4 w-4" /> Previous</button>
                <button onClick={() => { if (canGoStep3) setStep(3); else toast.error("Please fill email and phone number"); }} className="flex items-center gap-2 border border-[var(--rule)] bg-[var(--ink)] px-6 py-2.5 text-sm font-extrabold text-white transition ">Continue <ArrowRight className="h-4 w-4" /></button>
              </div>
            </div>
          )}

          {/* ── Step 3: Payment ── */}
          {step === 3 && (
            <div className="mt-5 border border-[var(--rule)] bg-[var(--surface)] p-6 ">
              <h2 className="text-lg font-black text-[var(--ink)] mb-5">Payment Details</h2>
              <div className="space-y-5">
                {/* Price breakdown */}
                <div className="bg-[var(--tint)] border border-[var(--rule)] p-4 text-sm space-y-3">
                  <h4 className="font-bold text-[var(--ink)]">Price Breakdown</h4>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">{serviceLabel} ({duration >= 60 ? `${duration/60} hour` : `${duration} min`})</span><span className="font-bold">₹{price.toFixed(2)}</span></div>
                  <div className="border-t border-[var(--rule)] pt-2 flex justify-between"><span className="font-bold text-[var(--ink)]">Total Amount</span><span className="font-black text-[#214e34]">₹{price.toFixed(2)}</span></div>
                </div>
                {/* Confirmation */}
                <div className="border border-[var(--rule)] bg-[var(--tint)] p-4 text-sm space-y-2">
                  <h4 className="flex items-center gap-2 font-bold text-[var(--ink)]"><Calendar className="h-4 w-4" /> Session Confirmation</h4>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">Mentor:</span><span className="font-bold">{mentor.name}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">Service:</span><span className="font-bold">{serviceLabel}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">Date:</span><span className="font-bold">{dateLabel}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--muted)]">Time:</span><span className="font-bold">{formatTime(slotTime)}</span></div>
                </div>
                {/* Cancellation Policy */}
                <div className="bg-[var(--gold-tint)] border border-[var(--rule)] p-4">
                  <p className="text-xs text-[var(--ink)]"><span className="font-bold text-[var(--ink)]">Cancellation Policy:</span> Read the <Link href="/refund-policy" className="font-bold underline" target="_blank" rel="noreferrer">refund policy</Link> for cancellation windows and refund amounts.</p>
                </div>
                {/* Terms */}
                <label className="flex items-center gap-3 border border-[var(--rule)] p-4 cursor-pointer">
                  <input type="checkbox" checked={agreedTerms} onChange={(e) => setAgreedTerms(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
                  <span className="text-sm text-[var(--muted)]">I agree to the <Link href="/terms-of-service" target="_blank" rel="noreferrer" className="font-bold text-[var(--accent)] underline">terms and conditions</Link> and the <a href="/refund-policy" target="_blank" rel="noreferrer" className="font-bold text-[var(--accent)]">cancellation policy</a></span>
                </label>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-4">
                <button onClick={() => setStep(2)} className="flex items-center gap-2 border border-[var(--rule)] bg-[var(--surface)] px-5 py-2.5 text-sm font-bold text-[var(--ink)] "><ArrowLeft className="h-4 w-4" /> Previous</button>
                <button onClick={handlePay} disabled={maintenance || submitting || !agreedTerms} className="flex items-center gap-2 border border-[var(--rule)] bg-[var(--ink)] px-6 py-2.5 text-sm font-extrabold text-white transition disabled:opacity-50">
                  Pay ₹{price.toFixed(2)}
                </button>
              </div>
            </div>
          )}

          <div className="h-12" />
        </div>
      </div>
    </>
  );
}
