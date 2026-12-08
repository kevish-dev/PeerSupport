"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { adminApi } from "../../../lib/api";
import { isRefundActive, refundSpeedLabel } from "../../../lib/refundStatus";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import BookingActions from "../bookings/BookingActions";
import { RefundHistory, StatusBadge } from "../bookings/BookingInfo";
import { bookingPaymentDetails, bookingStatuses, border, dateTime, muted, secondary } from "../bookings/bookingDisplay";
import { FinanceFacts, References } from "./FinanceFacts";
import { money, paymentReview } from "./financeDisplay";

function fallbackRefund(payment, normalized) {
  if (payment.disputed) return "Resolve the payment dispute before requesting a refund.";
  if (isRefundActive(payment.latestRefund)) return "A refund is already in progress.";
  if (!normalized.remainingMinor) return "There is no remaining captured balance to refund.";
  if (payment.paymentStatus === "SUCCESS" || (payment.provider === "CASHFREE" && payment.paymentStatus === "PARTIALLY_REFUNDED")) return null;
  return "This payment is unavailable for another refund here.";
}

function latestRefundRows(refund, currency) {
  return [
    ["Requested speed", refundSpeedLabel(refund.requestedSpeed)],
    ["Accepted speed", refundSpeedLabel(refund.acceptedSpeed)],
    ["Processed speed", refundSpeedLabel(refund.processedSpeed)],
    ["Provider status", refund.providerStatus?.replaceAll("_", " ")],
    ["Mentor recovery", refund.recovery > 0 ? money(refund.recovery, currency) : null],
  ];
}

export default function PaymentDetail({ payment, open, onBusy, onChanged }) {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(payment.bookingId));
  const request = useRef(null);

  const load = useCallback(async () => {
    if (!payment.bookingId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const { data } = await adminApi.getBookingDetail(payment.bookingId, { signal: controller.signal });
      if (!controller.signal.aborted) setBooking(data);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message || "Could not load the booking details.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [payment.bookingId]);

  useEffect(() => {
    if (open) void load();
    return () => request.current?.abort();
  }, [open, load, payment.paymentStatus, payment.latestRefund?.id, payment.latestRefund?.status, payment.refundedAmount]);

  const latest = payment.latestRefund;
  const normalized = bookingPaymentDetails(booking?.payment || {
    ...payment,
    refunds: latest ? [{ ...latest, amountMinor: Math.round(latest.amount * 100) }] : [],
    legacyRefundReason: payment.refundReason,
  });
  const fallbackBlocked = fallbackRefund(payment, normalized);
  const refund = booking?.actions?.refund ?? { blockedReason: fallbackBlocked, maxMinor: fallbackBlocked ? 0 : normalized.remainingMinor };
  const review = paymentReview(payment);
  const refundFacts = latest ? latestRefundRows(latest, payment.currency).filter(([, value]) => value != null && value !== "") : [];

  return (
    <div className="space-y-5">
      <FinanceFacts facts={[
        ["Mentee", payment.booking?.menteeName],
        ["Mentee email", payment.booking?.menteeEmail],
        ["Mentor", payment.booking?.mentorName],
        ["Mentor email", payment.booking?.mentorEmail],
        ["Session", payment.booking?.startTime ? dateTime(payment.booking.startTime) : null],
        ["Booking status", bookingStatuses[booking?.status || payment.booking?.status]],
        ["Payment created", dateTime(payment.createdAt)],
      ]} />
      {review && <p><StatusBadge status="REFUND_INITIATED">{review}</StatusBadge></p>}
      <RefundHistory payment={normalized} />
      {refundFacts.length > 0 && (
        <section className={`space-y-3 border-t pt-4 ${border}`}>
          <h3 className="text-sm font-semibold">Latest refund details</h3>
          <FinanceFacts facts={refundFacts} />
        </section>
      )}
      <section className={`border-t pt-4 ${border}`}>
        <BookingActions
          onlyRefund
          booking={{ id: payment.bookingId, status: booking?.status || payment.booking?.status, payment: normalized, actions: { statusOptions: [], cancel: { refundMinor: 0 }, refund } }}
          blocked={maintenance ? "Payment actions are paused during maintenance." : loading ? "Checking refund eligibility…" : error ? "Refresh the booking before requesting a refund." : ""}
          onBusy={onBusy}
          onCompleted={async (message) => { toast.success(message); onChanged(); await load(); }}
        />
        {error && (
          <div role="alert" className={`flex flex-wrap items-center gap-2 text-sm ${muted}`}>
            <span>{error}</span><button type="button" className={secondary} onClick={() => load()}>Retry</button>
          </div>
        )}
      </section>
      <References facts={[
        ["Payment ID", payment.id], ["Booking ID", payment.bookingId],
        ["Provider payment ID", normalized.providerPaymentId || payment.providerPaymentId],
        ["Provider order ID", normalized.providerOrderId], ["Latest refund ID", latest?.id],
        ["Provider refund ID", latest?.providerRefundId],
      ]} />
    </div>
  );
}
