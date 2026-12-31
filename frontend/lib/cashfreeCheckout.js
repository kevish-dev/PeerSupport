import { reportJourneyAction } from "../components/observability/journeyTelemetry";

let checkoutSdk;

function loadCashfree() {
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  checkoutSdk ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => {
      if (window.Cashfree) resolve(window.Cashfree);
      else reject(new Error("Cashfree checkout could not load"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Cashfree checkout could not load"));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    checkoutSdk = undefined;
    throw error;
  });
  return checkoutSdk;
}

const checkoutStorageKey = (details) => "peersupport:checkout:" + JSON.stringify(details);

export function forgetClosedCheckout(...bookingDetails) {
  window.sessionStorage.removeItem(checkoutStorageKey(bookingDetails));
}

export function checkoutRequestKey(...bookingDetails) {
  const key = checkoutStorageKey(bookingDetails);
  const saved = window.sessionStorage.getItem(key);
  if (saved) {
    const { id, expires } = JSON.parse(saved);
    if (Date.now() < expires) return id;
  }
  const id = window.crypto.randomUUID();
  window.sessionStorage.setItem(key, JSON.stringify({ id, expires: Date.now() + 16 * 60_000 }));
  return id;
}

export function checkoutMobileNumber(value) {
  const number = String(value ?? "").replace(/[\s()-]/g, "");
  return number.match(/^(?:\+?91|0091|0)?([6-9]\d{9})$/)?.[1] ?? null;
}

export async function openCashfreeCheckout(order) {
  try {
    const checkoutId = order?.checkoutId || order?.bookingId;
    if (!checkoutId) throw new Error("Checkout could not be started");
    if (order.status === "PAID") {
      window.location.assign("/mentee/payments/return?checkoutId=" + encodeURIComponent(checkoutId));
      return;
    }
    if (!order.paymentSessionId) throw new Error("Cashfree did not return a checkout session");
    const Cashfree = await loadCashfree();
    const result = await Cashfree({ mode: order.mode }).checkout({
      paymentSessionId: order.paymentSessionId,
      redirectTarget: "_self",
    });
    if (result?.error) throw new Error(result.error.message || "Cashfree could not open checkout");
  } catch (error) {
    reportJourneyAction("checkout_open", "provider_error");
    throw error;
  }
}
