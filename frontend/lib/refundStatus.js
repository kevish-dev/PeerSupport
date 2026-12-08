const refundLabels = {
  REQUESTED: "Refund requested",
  PENDING: "Refund processing",
  SUCCEEDED: "Refund confirmed",
  FAILED: "Refund unsuccessful",
};

export const refundStatusLabel = (status) => refundLabels[status];

export function refundSpeedLabel(speed) {
  if (speed === "INSTANT") return "Instant";
  if (speed === "STANDARD") return "Standard";
  return null;
}

export function refundProgressLabel(refund) {
  const label = refundStatusLabel(refund.status);
  const speed = refundSpeedLabel(refund.processedSpeed || refund.acceptedSpeed);
  return speed && refund.status !== "FAILED" ? `${label} · ${speed}` : label;
}

export const isRefundActive = (refund) => ["REQUESTED", "PENDING"].includes(refund?.status);
