const indiaTime = "Asia/Kolkata";
export const bookingDay = new Intl.DateTimeFormat("en-CA", { timeZone: indiaTime });
export const bookingDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: indiaTime });
export const bookingTime = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: indiaTime });
const localDateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: indiaTime });

export const bookingStatuses = {
  PAYMENT_PENDING: "Payment pending",
  CONFIRMED: "Confirmed",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  RESCHEDULE_REQUESTED: "Reschedule requested",
  RESCHEDULE_ACCEPTED: "Reschedule accepted",
  RESCHEDULE_REJECTED: "Reschedule declined",
  CANCELLED_BY_MENTOR: "Cancelled by mentor",
  CANCELLED_BY_MENTEE: "Cancelled by mentee",
  NO_SHOW_MENTOR: "Mentor no-show",
  NO_SHOW_MENTEE: "Mentee no-show",
  REFUND_INITIATED: "Refund initiated",
  REFUND_COMPLETED: "Refund completed",
};

export const paymentStatuses = {
  PENDING: "Payment pending",
  SUCCESS: "Paid",
  FAILED: "Payment failed",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partially refunded",
};

export const muted = "text-zinc-600 dark:text-zinc-400";
export const border = "border-zinc-200 dark:border-zinc-800";
const baseButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-45";
export const secondary = `${baseButton} ${border} hover:bg-zinc-100 dark:hover:bg-zinc-800`;
export const primary = `${baseButton} border-transparent bg-indigo-600 text-white hover:bg-indigo-700`;
export const danger = `${baseButton} border-rose-200 text-rose-800 hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-300 dark:hover:bg-rose-950/40`;
export const field = `min-h-10 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-50 dark:bg-zinc-950 ${border}`;

export function dateTime(value, fallback = "—") {
  const date = new Date(value);
  return value && Number.isFinite(+date) ? localDateTime.format(date) : fallback;
}

export function formatMoney(minor, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
}

export function bookingStatus(booking) {
  if (booking.cancelledBy === "ADMIN" && booking.status.startsWith("CANCELLED")) return "Cancelled by admin";
  return bookingStatuses[booking.status] || booking.status;
}

export function paymentSummary(payment) {
  if (!payment) return "No payment";
  if (payment.refundProcessing) return "Refund in progress";
  return paymentStatuses[payment.status] || payment.status;
}

export function bookingPaymentDetails(payment) {
  if (!payment) return null;
  const status = payment.status || payment.paymentStatus;
  const amountMinor = payment.amountMinor ?? Math.round(payment.amount * 100);
  const paidMinor = payment.paidMinor ?? (["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(status) ? amountMinor : 0);
  const legacyTotal = payment.refundedAmount ?? (status === "REFUNDED" ? payment.amount : 0);
  const refundedMinor = Math.min(paidMinor, Math.max(0, payment.refundedMinor ?? Math.round(legacyTotal * 100)));
  return {
    ...payment, status, amountMinor, paidMinor, refundedMinor,
    remainingMinor: payment.remainingMinor ?? paidMinor - refundedMinor,
    providerOrderId: payment.providerOrderId || payment.razorpayOrderId,
    providerPaymentId: payment.providerPaymentId || payment.razorpayPaymentId,
    legacyRefundId: payment.legacyRefundId || payment.razorpayRefundId,
    legacyRefundReason: payment.legacyRefundReason || (payment.provider === "RAZORPAY" ? payment.refundReason : null),
  };
}
