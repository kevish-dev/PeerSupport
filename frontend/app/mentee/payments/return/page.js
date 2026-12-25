"use client";

import LoadingSkeleton from "../../../../components/shared/LoadingSkeleton";
import { reportJourneyAction } from "../../../../components/observability/journeyTelemetry";
import { useEffect, useState } from "react";
import Link from "next/link";
import { paymentApi } from "../../../../lib/api";
import { isRefundActive, refundStatusLabel } from "../../../../lib/refundStatus";
import { openCashfreeCheckout } from "../../../../lib/cashfreeCheckout";
import { useMaintenanceStore } from "../../../../store/useMaintenanceStore";

import WorkspacePageHeader from "../../../../components/shared/WorkspacePageHeader";
import styles from "../../../../components/shared/Workspace.module.css";

export default function PaymentReturnPage() {
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [resuming, setResuming] = useState(false);
  const [check, setCheck] = useState(0);

  useEffect(() => {
    const bookingId = new URLSearchParams(window.location.search).get("bookingId");
    let timer;
    let cancelled = false;
    const deadline = Date.now() + 90_000;

    async function poll() {
      if (!bookingId) {
        reportJourneyAction("payment_check", "blocked");
        setError("No payment reference was provided.");
        setChecking(false);
        return;
      }
      try {
        const { data } = await paymentApi.checkoutStatus(bookingId);
        if (cancelled) return;
        setStatus(data);
        setError("");
        const pending = data.paymentStatus === "PENDING" && data.bookingStatus === "PAYMENT_PENDING";
        if ((pending || isRefundActive({ status: data.refundStatus })) && Date.now() < deadline) {
          timer = setTimeout(poll, 3000);
          return;
        }
        if (data.bookingStatus === "CONFIRMED" && data.paymentStatus === "SUCCESS") {
          reportJourneyAction("payment_confirmed", "success");
        } else if (data.needsRefundReview) {
          reportJourneyAction("payment_review", "blocked");
        } else if (pending) {
          reportJourneyAction("payment_unconfirmed", "blocked");
        } else {
          reportJourneyAction("payment_ended", "blocked");
        }
      } catch (failure) {
        if (cancelled) return;
        setError(failure.message || "Unable to check the payment right now.");
      }
      setChecking(false);
    }

    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [check]);

  async function resume() {
    setResuming(true);
    try {
      const { data } = await paymentApi.resumeCheckout(status.bookingId);
      await openCashfreeCheckout(data.order);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setResuming(false);
    }
  }

  const pending = status?.paymentStatus === "PENDING" && status.bookingStatus === "PAYMENT_PENDING";
  const confirmed = status?.bookingStatus === "CONFIRMED" && ["SUCCESS", "PARTIALLY_REFUNDED"].includes(status.paymentStatus);
  const refundLabel = ["REFUND_INITIATED", "REFUND_COMPLETED"].includes(status?.bookingStatus) && refundStatusLabel(status?.refundStatus);
  const title = refundLabel || (confirmed ? "Booking confirmed"
    : status?.needsRefundReview ? "Payment under review"
    : pending || (!status && checking) ? "Checking your payment"
    : "Checkout status");
  const description = refundLabel ? "See My Sessions for the latest refund details." : confirmed ? "Your session is ready in My Sessions."
    : status?.needsRefundReview ? "This payment needs review. Use the booking reference when contacting support."
    : pending ? "Cashfree is confirming the payment. You can leave this page and check My Sessions later."
    : status ? "This checkout has ended. See My Sessions for the latest booking status." : "";

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title={title} />
      <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack} max-w-2xl`} aria-label="Payment status">
        <div aria-live="polite" className={styles.stack}>
          {description && <p className={styles.muted}>{description}</p>}
          {checking && !status && <LoadingSkeleton kind="copy" label="Checking payment details" />}
          {status?.bookingId && <p>Booking reference <span className="font-mono">{status.bookingId}</span></p>}
          {error && <p role="alert" className={styles.notice} data-tone="error">{error}</p>}
        </div>
        <div className={styles.actions}>
          <Link href="/mentee/sessions" className={styles.primary}>My Sessions</Link>
          {(pending || isRefundActive({ status: status?.refundStatus }) || (!status && error)) && !checking && (
            <button type="button" className={styles.secondary} onClick={() => { setChecking(true); setCheck((count) => count + 1); }}>Check again</button>
          )}
          {pending && !maintenance && new Date(status.expiresAt) > new Date() && (
            <button type="button" onClick={resume} disabled={resuming} className={styles.secondary}>
              {resuming ? "Opening Cashfree…" : "Return to checkout"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
