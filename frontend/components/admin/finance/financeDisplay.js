import { formatMoney, paymentStatuses } from "../bookings/bookingDisplay";

export const statuses = {
  payments: paymentStatuses,
  payouts: {
    REQUESTED: "Requested",
    APPROVED: "Approved",
    PROCESSING: "Processing",
    COMPLETED: "Completed",
    FAILED: "Failed",
    REVERSED: "Reversed",
  },
};

export function money(value, currency = "INR") {
  return value == null ? "—" : formatMoney(Math.round(value * 100), currency);
}

export function providerName(value) {
  if (value === "CASHFREE") return "Cashfree";
  if (value === "RAZORPAY") return "Razorpay";
  return value || "Manual";
}

export function paymentReview(payment) {
  const refund = payment.latestRefund;
  if (payment.disputed) return "Payment disputed";
  if (refund?.providerStatus === "DETAILS_MISMATCH") return "Refund details differ";
  if (refund?.submissionDisabled) return "Refund submission paused";
  if (refund?.providerStatus?.startsWith("SUBMISSION_ERROR:")) return "Refund submission unconfirmed";
  if (refund?.overdue) return "Refund open over 24 hours";
  return payment.needsRefundReview ? "Needs refund review" : "";
}

export function payoutReview(payout) {
  if (payout.providerStatus === "DETAILS_MISMATCH") return "Transfer details differ";
  if (["APPROVED", "PROCESSING"].includes(payout.status) && payout.approvedAt &&
      Date.now() - Date.parse(payout.approvedAt) > 86_400_000) return "Open over 24 hours";
  return "";
}
