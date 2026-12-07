import { Router } from 'express';
import paymentController from '../controllers/PaymentController.js';
import { authenticateJWT } from '../middleware/auth.js';

import { checkoutStatus, resumeCashfreeCheckout } from '../services/cashfree/checkout.js';
import { checkoutErrorDetails } from '../services/cashfree/checkoutErrors.js';
import { respondJson } from '../utils/controllerResponse.js';

const router = Router();

router.get('/checkout/:bookingId', authenticateJWT, async (req, res, next) => {
  try {
    const data = await checkoutStatus(req.user.id, req.params.bookingId);
    res.set('Cache-Control', 'no-store').json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/checkout/:bookingId/resume', authenticateJWT, (req, res) => {
  res.set('Cache-Control', 'no-store');
  return respondJson(res, {
    action: () => resumeCashfreeCheckout(req.user.id, req.params.bookingId),
    error: { extras: checkoutErrorDetails },
  });
});

// All payment routes require authentication
// NOTE: /create-order is removed — order creation is now part of POST /api/bookings (initiateBooking)
router.post('/verify', authenticateJWT, paymentController.verifyPayment);
router.post('/failure', authenticateJWT, paymentController.handleFailure);

export default router;
