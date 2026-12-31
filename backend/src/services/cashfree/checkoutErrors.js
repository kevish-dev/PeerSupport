import { serviceError } from '../../config/cashfree.js';

const validationMessages = new Map([
  ['order_expiry_time_invalid', 'Cashfree requires more than 15 minutes for checkout. Choose a later slot.'],
  ['customer_phone_invalid', 'Cashfree rejected the mobile number. Enter a valid 10-digit Indian mobile number.'],
  ['invalid_customer_phone', 'Cashfree rejected the mobile number. Enter a valid 10-digit Indian mobile number.'],
  ['customer_email_invalid', 'Cashfree rejected the email address. Check your email and try again.'],
  ['invalid_customer_email', 'Cashfree rejected the email address. Check your email and try again.'],
  ['order_amount_invalid', 'Cashfree rejected the service price. Contact PeerSupport for help.'],
]);

export function cashfreeCheckoutError(error, requestId) {
  const status = error.providerHttpStatus;
  const code = typeof error.providerCode === 'string' && /^[a-z][a-z0-9_.-]{0,63}$/i.test(error.providerCode)
    ? error.providerCode
    : undefined;
  console.warn('[Cashfree] Checkout request failed', { requestId, status, code });

  if (!status) return error;

  let checkoutError;
  if (status === 400 || status === 422) {
    const reason = validationMessages.get(code);
    checkoutError = reason
      ? serviceError(400, reason)
      : serviceError(502, `Cashfree rejected the checkout${code ? ` (${code})` : ''}. Contact PeerSupport for help.`);
  } else if (status === 401 || status === 403) {
    checkoutError = serviceError(503, 'Cashfree did not authorize checkout. Contact PeerSupport for help.');
  } else if (status === 429) {
    checkoutError = serviceError(503, 'Cashfree is receiving too many requests. Wait a moment and try again.');
  } else {
    checkoutError = serviceError(502, 'Cashfree could not confirm checkout. Wait a moment and try again.');
  }

  return Object.assign(checkoutError, {
    ...(error.checkoutClosed && { checkoutClosed: true }),
    checkoutProvider: { provider: 'Cashfree', status, ...(code && { code }) },
  });
}

export function checkoutErrorDetails(error) {
  if (error.checkoutClosed || error.checkoutProvider) return {
    ...(error.checkoutClosed && { checkoutClosed: true }),
    ...(error.checkoutProvider && { providerError: error.checkoutProvider }),
  };
  if (error.name === 'ZodError') {
    return {
      validationErrors: error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
    };
  }
  if (!error.statusCode) {
    console.error('[Booking] Unexpected checkout error', { name: error.name, code: error.code });
    return { message: 'A server error prevented checkout. Try again or contact PeerSupport for help.' };
  }
  return {};
}
