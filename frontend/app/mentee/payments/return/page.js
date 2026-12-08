"use client";

import { reportJourneyAction } from "../../../../components/observability/journeyTelemetry";
import { useEffect, useState } from "react";
import Link from "next/link";
import { paymentApi } from "../../../../lib/api";
import { openCashfreeCheckout } from "../../../../lib/cashfreeCheckout";
import { useMaintenanceStore } from "../../../../store/useMaintenanceStore";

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
        if (pending && Date.now() < deadline) {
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
  const confirmed = status?.bookingStatus === "CONFIRMED" && status.paymentStatus === "SUCCESS";
  const title = confirmed ? "Booking confirmed"
    : status?.needsRefundReview ? "Payment under review"
    : pending || (!status && checking) ? "Checking your payment"
    : "Checkout status";
  const description = confirmed ? "Your session is ready in My Sessions."
    : status?.needsRefundReview ? "This payment needs review. Use the booking reference when contacting support."
    : pending || checking ? "Cashfree is confirming the payment. You can leave this page and check My Sessions later."
    : status ? "This checkout has ended. See My Sessions for the latest booking status." : "";

  return (
    <section className="mx-auto mt-12 max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      <div aria-live="polite" className="mt-3 space-y-2 text-sm text-gray-600">
        <p>{description}</p>
        {status?.bookingId && <p>Booking reference <span className="font-mono">{status.bookingId}</span></p>}
        {error && <p className="text-red-700">{error}</p>}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/mentee/sessions" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">My Sessions</Link>
        {(pending || (!status && error)) && !checking && (
          <button onClick={() => { setChecking(true); setCheck((count) => count + 1); }}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold">Check again</button>
        )}
        {pending && !maintenance && new Date(status.expiresAt) > new Date() && (
          <button onClick={resume} disabled={resuming}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {resuming ? "Opening Cashfree…" : "Return to checkout"}
          </button>
        )}
      </div>
    </section>
  );
}
