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
    const params = new URLSearchParams(window.location.search);
    const checkoutId = params.get("checkoutId") || params.get("bookingId");
    let timer;
    let cancelled = false;
    const started = Date.now();
    let inFlight = false;
    let finished = false;
    let failedAt;

    async function poll() {
      if (cancelled || finished || inFlight) return;
      clearTimeout(timer);
      if (!checkoutId) {
        reportJourneyAction("payment_check", "blocked");
        setError("No payment reference was provided.");
        setChecking(false);
        return;
      }
      inFlight = true;
      try {
        const { data } = await paymentApi.checkoutStatus(checkoutId);
        if (cancelled) return;
        setStatus(data);
        setError("");
        const pending = data.paymentStatus === "PENDING";
        // A capture reported just after expiry can still result in a refund.
        if (data.paymentStatus === "FAILED") failedAt ??= Date.now();
        const recentlyClosed = data.paymentStatus === "FAILED" && Date.now() - failedAt < 120_000;
        if (pending || recentlyClosed || isRefundActive({ status: data.refundStatus })) {
          setChecking(false);
          timer = setTimeout(poll, pending && Date.now() - started < 90_000 ? 3000 : 15_000);
          return;
        }
        finished = true;
        if (data.bookingStatus === "CONFIRMED" && data.paymentStatus === "SUCCESS") {
          reportJourneyAction("payment_confirmed", "success");
          if (typeof BroadcastChannel !== "undefined") {
            const channel = new BroadcastChannel("peersupport:sessions");
            channel.postMessage("refresh");
            channel.close();
          }
        } else if (data.needsRefundReview) {
          reportJourneyAction("payment_review", "blocked");
        } else {
          reportJourneyAction("payment_ended", "blocked");
        }
      } catch (failure) {
        if (cancelled) return;
        setError(failure.message || "Unable to check the payment right now.");
        if (![401, 403, 404].includes(failure.status)) timer = setTimeout(poll, 10_000);
      } finally {
        inFlight = false;
      }
      setChecking(false);
    }

    void poll();
    window.addEventListener("focus", poll);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener("focus", poll);
    };
  }, [check]);

  async function resume() {
    setResuming(true);
    try {
      const { data } = await paymentApi.resumeCheckout(status.checkoutId || status.bookingId);
      await openCashfreeCheckout(data.order);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setResuming(false);
    }
  }

  const pending = status?.paymentStatus === "PENDING";
  const confirmed = status?.bookingStatus === "CONFIRMED" && ["SUCCESS", "PARTIALLY_REFUNDED"].includes(status.paymentStatus);
  const refundLabel = refundStatusLabel(status?.refundStatus);
  const title = refundLabel || (confirmed ? "Booking confirmed"
    : status?.needsRefundReview ? "Payment under review"
    : pending || (!status && checking) ? "Checking your payment"
    : "Checkout status");
  const description = refundLabel && !status.bookingId ? "No session was booked. Use the checkout reference if you need help with the refund."
    : refundLabel ? "See My Sessions for the latest refund details." : confirmed ? "Your session is ready in My Sessions."
    : status?.needsRefundReview ? "This payment needs review. Use the reference below when contacting support."
    : pending ? "Your time is temporarily held. This page updates automatically when Cashfree confirms payment."
    : status?.paymentStatus === "FAILED" ? "Checkout ended without a confirmed payment. No session was booked."
    : status ? "See My Sessions for the latest booking status." : "";

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title={title} />
      <section className={`${styles.panel} ${styles.panelPadding} ${styles.stack} max-w-2xl`} aria-label="Payment status">
        <div aria-live="polite" className={styles.stack}>
          {description && <p className={styles.muted}>{description}</p>}
          {checking && !status && <LoadingSkeleton kind="copy" label="Checking payment details" />}
          {status && <p>{status.bookingId ? "Booking" : "Checkout"} reference <span className="font-mono break-all">{status.bookingId || status.checkoutId}</span></p>}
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
