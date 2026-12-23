"use client";

import { CalendarDays, CreditCard, ExternalLink, FileText, History, MessageSquare } from "lucide-react";
import { resolveUploadUrl } from "../../../lib/api";
import { menteeDocumentLabel } from "../../../lib/menteeDocuments";
import { isRefundActive, refundProgressLabel } from "../../../lib/refundStatus";
import { bookingStatuses, border, dateTime, formatMoney, muted, paymentStatuses } from "./bookingDisplay";

const tones = {
  COMPLETED: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
  CONFIRMED: "bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300",
  PAYMENT_PENDING: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  REFUND_INITIATED: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  CANCELLED_BY_MENTOR: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
  CANCELLED_BY_MENTEE: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
  FAILED: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
};

export function StatusBadge({ status, children }) {
  return <span className={`inline-flex w-fit max-w-full rounded-md px-2 py-1 text-xs font-medium ${tones[status] ?? "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>{children}</span>;
}

function DetailSection({ title, icon: Icon, children }) {
  return (
    <section aria-label={title} className={`min-w-0 space-y-3 ${Icon ? "rounded-xl border bg-zinc-50/60 p-4 dark:bg-zinc-950/25" : "border-t pt-4"} ${border}`}>
      <h3 className="flex items-center gap-2 text-base font-semibold tracking-tight">
        {Icon && <Icon size={16} className="shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />}
        {title}
      </h3>
      {children}
    </section>
  );
}

function Facts({ fields }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {fields.filter(([, value]) => value !== null && value !== undefined && value !== "").map(([label, value]) => (
        <div className="min-w-0" key={label}>
          <dt className={`text-xs ${muted}`}>{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProfileLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded text-xs font-semibold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300">
      {children} <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}

function Participant({ name, email, phone, role, href, linkLabel }) {
  return (
    <div className="min-w-0 space-y-1">
      <h4 className={`text-xs font-medium ${muted}`}>{role}</h4>
      <p className="break-words text-sm font-semibold">{name || "—"}</p>
      {email && <p className={`break-words text-xs ${muted}`}>{email}</p>}
      {phone && <p className={`break-words text-xs ${muted}`}>{phone}</p>}
      {href && <ProfileLink href={href}>{linkLabel}</ProfileLink>}
    </div>
  );
}

function TextBlocks({ fields }) {
  return fields.filter(([, value]) => value).map(([label, value]) => (
    <div key={label} className="space-y-1">
      <h4 className="text-sm font-medium">{label}</h4>
      <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${muted}`}>{value}</p>
    </div>
  ));
}

export function RefundHistory({ payment, icon }) {
  const refunds = payment.refunds ?? [];
  const pendingMinor = refunds.reduce((total, refund) => total + (isRefundActive(refund) ? refund.amountMinor : 0), 0);
  const usedPercent = payment.paidMinor ? (payment.refundedMinor / payment.paidMinor) * 100 : 0;
  const legacy = payment.provider === "RAZORPAY" && payment.refundedMinor > 0;
  const money = (value) => formatMoney(value, payment.currency);
  return (
    <DetailSection title="Payment and refunds" icon={icon}>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={payment.status}>{paymentStatuses[payment.status] || payment.status}</StatusBadge>
        <span className={`text-xs ${muted}`}>{payment.provider === "CASHFREE" ? "Cashfree" : "Razorpay"}{payment.providerMode ? ` · ${payment.providerMode}` : ""}</span>
        {payment.disputed && <StatusBadge status="FAILED">Disputed</StatusBadge>}
        {payment.needsRefundReview && <StatusBadge status="REFUND_INITIATED">Needs refund review</StatusBadge>}
      </div>
      <dl className={`grid grid-cols-3 gap-2 rounded-xl border bg-zinc-50 p-3 dark:bg-zinc-950/40 ${border}`}>
        {[
          ["Paid", payment.paidMinor],
          [legacy ? "Recorded refund" : "Refunded", payment.refundedMinor],
          [legacy ? "Recorded balance" : "Still paid", payment.remainingMinor],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className={`text-xs ${muted}`}>{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold tabular-nums sm:text-lg">{money(value)}</dd>
          </div>
        ))}
      </dl>
      {payment.paidMinor > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--progress-track)] dark:bg-zinc-700" aria-hidden="true">
          <div className="h-full rounded-full bg-[var(--plum)] transition-[width] duration-300 motion-reduce:transition-none dark:bg-purple-300" style={{ width: `${usedPercent}%` }} />
        </div>
      )}
      {pendingMinor > 0 && <p className="text-sm font-medium text-amber-800 dark:text-amber-300">{money(pendingMinor)} in progress</p>}
      {refunds.length > 0 && (
        <ol className={`divide-y divide-zinc-200 dark:divide-zinc-800 ${border}`} aria-label="Refund history">
          {refunds.map((refund) => (
            <li key={refund.id} className="space-y-1 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm tabular-nums">{money(refund.amountMinor)}</strong>
                <StatusBadge status={refund.status === "SUCCEEDED" ? "COMPLETED" : isRefundActive(refund) ? "REFUND_INITIATED" : refund.status}>
                  {refundProgressLabel(refund) || refund.status}
                </StatusBadge>
              </div>
              <p className={`text-xs ${muted}`}>{dateTime(refund.createdAt)}{refund.providerStatus && refund.status !== "SUCCEEDED" ? ` · ${refund.providerStatus.replaceAll("_", " ").toLowerCase()}` : ""}</p>
              {refund.reason && <p className={`whitespace-pre-wrap break-words text-sm ${muted}`}>{refund.reason}</p>}
            </li>
          ))}
        </ol>
      )}
      {legacy && (
        <div className={`space-y-1 text-sm ${muted}`}>
          <p>This legacy payment has a recorded refund total. Per-refund confirmation details are unavailable.</p>
          {payment.legacyRefundReason && <p className="whitespace-pre-wrap break-words">{payment.legacyRefundReason}</p>}
        </div>
      )}
      <Facts fields={[
        ["Payment recorded", payment.paidAt ? dateTime(payment.paidAt) : null],
        ["Platform fee before refunds", payment.paidMinor > 0 ? money(Math.round(payment.platformFee * 100)) : null],
        ["Mentor share before refunds", payment.paidMinor > 0 ? money(Math.round(payment.mentorAmount * 100)) : null],
        ["Provider checked", payment.providerCheckedAt ? dateTime(payment.providerCheckedAt) : null],
      ]} />
    </DetailSection>
  );
}

function TechnicalReferences({ booking }) {
  const payment = booking.payment;
  const references = [
    ["Booking ID", booking.id],
    ["Mentee user ID", booking.mentee?.id],
    ["Mentor user ID", booking.mentorUserId],
    ["Mentor profile ID", booking.mentor?.id],
    ["Service ID", booking.mentorServiceId],
    ["Payment ID", payment?.id],
    ["Provider order ID", payment?.providerOrderId],
    ["Provider payment ID", payment?.providerPaymentId],
    ["Legacy refund ID", payment?.legacyRefundId],
    ["Earlier booking ID", booking.parentBooking?.id],
    ...(booking.rescheduledBookings ?? []).map((entry, index) => [`Rescheduled booking ${index + 1} ID`, entry.id]),
    ...(payment?.refunds ?? []).flatMap((refund, index) => [
      [`Refund ${index + 1} ID`, refund.id],
      [`Refund ${index + 1} provider ID`, refund.providerRefundId],
    ]),
  ];
  return (
    <details className={`rounded-lg border px-3 py-2.5 ${border}`}>
      <summary className="cursor-pointer rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500">Technical references</summary>
      <dl className="mt-3 grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
        {references.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className={`text-xs ${muted}`}>{label}</dt>
            <dd className="mt-0.5 break-all font-mono text-xs">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export default function BookingInfo({ booking }) {
  const attendance = booking.attendance;
  const related = [booking.parentBooking && { ...booking.parentBooking, label: "Earlier session" }, ...(booking.rescheduledBookings ?? []).map((entry) => ({ ...entry, label: "Rescheduled session" }))].filter(Boolean);
  const submittedEmail = booking.menteeEmail || booking.mentee?.email;
  const shared = booking.sharedDocuments ?? [];
  const duration = Math.round((new Date(booking.endTime) - new Date(booking.startTime)) / 60_000);
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <DetailSection title="Session and participants" icon={CalendarDays}>
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <Participant
            role="Mentee" name={booking.mentee?.name} email={submittedEmail} phone={booking.menteePhone}
            href={booking.menteeProfileAvailable ? `/mentees/${encodeURIComponent(booking.mentee.id)}` : ""}
            linkLabel="View mentee profile"
          />
          <Participant
            role="Mentor" name={booking.mentor?.name} email={booking.mentor?.email}
            href={booking.mentorProfilePublic ? `/mentors/${encodeURIComponent(booking.mentor.id)}` : ""}
            linkLabel="View public mentor profile"
          />
        </div>

        <div className={`border-t pt-3 ${border}`}>
          <Facts fields={[
            ["Starts", dateTime(booking.startTime)],
            ["Ends", dateTime(booking.endTime)],
            ["Duration", duration > 0 ? `${duration} min` : null],
            ["Booked on", dateTime(booking.createdAt)],
            ["Last updated", booking.updatedAt ? dateTime(booking.updatedAt) : null],
            ["Meeting", booking.meetingLink && /^https?:\/\//i.test(booking.meetingLink) ? <ProfileLink href={booking.meetingLink}>Open meeting link</ProfileLink> : null],
          ]} />
        </div>
      </DetailSection>

      <DetailSection title="What the mentor sees" icon={MessageSquare}>
        <TextBlocks fields={[
          ["Purpose of the session", booking.purposeOfCall],
          ["Discussion topic", booking.discussionTopic !== booking.purposeOfCall ? booking.discussionTopic : null],
          ["Specific questions", booking.specificQuestions],
        ]} />
        {!booking.purposeOfCall && !booking.discussionTopic && !booking.specificQuestions && <p className={`text-sm ${muted}`}>No session notes were submitted.</p>}
        {shared.length > 0 && (
          <div className="space-y-1">
            <h4 className="text-sm font-medium">Documents shared for this booking</h4>
            <ul className={`divide-y divide-zinc-200 dark:divide-zinc-800 ${border}`}>
              {shared.map((doc) => (
                <li key={doc.id} className="flex min-w-0 items-center gap-2 py-2">
                  <FileText size={15} aria-hidden="true" className={`shrink-0 ${muted}`} />
                  <div className="min-w-0">
                    <ProfileLink href={resolveUploadUrl(doc.fileUrl)}>{doc.name}</ProfileLink>
                    <p className={`text-xs ${muted}`}>{menteeDocumentLabel(doc)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {booking.sharedFeedback && (
          <div className={`space-y-2 border-t pt-3 ${border}`}>
            <h4 className="text-sm font-semibold">Feedback shared from an earlier session</h4>
            <TextBlocks fields={[
              ["Strengths", booking.sharedFeedback.strengths],
              ["Areas to improve", booking.sharedFeedback.weaknesses],
              ["Recommendations", booking.sharedFeedback.recommendations],
            ]} />
          </div>
        )}
      </DetailSection>

      {booking.payment ? <RefundHistory payment={booking.payment} icon={CreditCard} /> : (
        <DetailSection title="Payment and refunds" icon={CreditCard}><p className={`text-sm ${muted}`}>No payment was recorded for this booking.</p></DetailSection>
      )}

      <DetailSection title="Session history" icon={History}>
        {!attendance && !related.length && !booking.feedback && !booking.review && !booking.cancelledReason && !booking.notes && (
          <p className={`text-sm ${muted}`}>No session history recorded yet.</p>
        )}
        <TextBlocks fields={[
          ["Cancellation reason", booking.cancelledReason],
          ["Admin notes", booking.notes],
        ]} />
        {attendance && <Facts fields={[
          ["Mentor joined", dateTime(attendance.mentorJoinedAt, "No join recorded")],
          ["Mentee joined", dateTime(attendance.menteeJoinedAt, "No join recorded")],
          ["Mentor attended", `${Math.floor(attendance.mentorDurationSecs / 60)} min`],
          ["Mentee attended", `${Math.floor(attendance.menteeDurationSecs / 60)} min`],
        ]} />}
        {related.length > 0 && (
          <ul className={`space-y-2 text-sm ${muted}`} aria-label="Related bookings">
            {related.map((entry) => <li key={entry.id}>{entry.label} · {dateTime(entry.startTime)} · {bookingStatuses[entry.status] || entry.status}</li>)}
          </ul>
        )}
        {booking.feedback && <TextBlocks fields={[
          ["Mentor feedback · Strengths", booking.feedback.strengths],
          ["Mentor feedback · Areas to improve", booking.feedback.weaknesses],
          ["Mentor feedback · Recommendations", booking.feedback.recommendations],
        ]} />}
        {booking.review && <TextBlocks fields={[[`Mentee review · ${booking.review.rating}/5`, booking.review.review || "Rating only."]]} />}
        <TechnicalReferences booking={booking} />
      </DetailSection>
    </div>
  );
}
