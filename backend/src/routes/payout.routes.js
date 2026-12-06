import { linkCashfreeBeneficiary } from '../services/cashfree/payouts.js';
import { Router } from 'express';
import { authenticateJWT, authorizeRoles } from '../middleware/auth.js';
import { ADMIN_ROLES } from '../utils/staffRoles.js';
import { auditStaffAction } from '../middleware/staffAudit.js';
import payoutController from '../controllers/PayoutController.js';

const router = Router();

// ─── Mentor Payout Endpoints ─────────────────────────────────────────────

// POST /api/payouts — Mentor requests payout
router.post(
  '/',
  authenticateJWT,
  authorizeRoles('MENTOR'),
  (req, res, next) => payoutController.requestPayout(req, res, next)
);

// GET /api/payouts/my — Mentor's payout history
router.get(
  '/my',
  authenticateJWT,
  authorizeRoles('MENTOR'),
  (req, res, next) => payoutController.getMyPayouts(req, res, next)
);

// ─── Admin Payout Endpoints ──────────────────────────────────────────────

// GET /api/payouts/admin — Admin lists all payouts (filterable by status)
router.get(
  '/admin',
  authenticateJWT,
  authorizeRoles(...ADMIN_ROLES),
  (req, res, next) => payoutController.getAllPayouts(req, res, next)
);

router.put(
  '/admin/beneficiaries/:id',
  authenticateJWT,
  authorizeRoles('SUPER_ADMIN'),
  auditStaffAction('PAYOUT_BENEFICIARY_LINKED', 'MentorProfile', { idParam: 'id', resultFields: ['cashfreeBeneficiaryMode'] }),
  async (req, res, next) => {
    try {
      const data = await linkCashfreeBeneficiary(req.params.id, req.body?.beneficiaryId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/payouts/:id/approve — Admin approves a payout
router.patch(
  '/:id/approve',
  authenticateJWT,
  authorizeRoles(...ADMIN_ROLES),
  auditStaffAction('PAYOUT_APPROVED', 'Payout', { idParam: 'id', resultFields: ['status', 'netAmount', 'transferId'] }),
  (req, res, next) => payoutController.approvePayout(req, res, next)
);

// PATCH /api/payouts/:id/complete — Admin marks payout as completed
router.patch(
  '/:id/complete',
  authenticateJWT,
  authorizeRoles(...ADMIN_ROLES),
  auditStaffAction('PAYOUT_COMPLETED', 'Payout', { idParam: 'id', resultFields: ['status', 'netAmount', 'transferId'] }),
  (req, res, next) => payoutController.completePayout(req, res, next)
);

// PATCH /api/payouts/:id/fail — Admin rejects/fails a payout
router.patch(
  '/:id/fail',
  authenticateJWT,
  authorizeRoles(...ADMIN_ROLES),
  auditStaffAction('PAYOUT_FAILED', 'Payout', { idParam: 'id', resultFields: ['status', 'netAmount', 'transferId'] }),
  (req, res, next) => payoutController.failPayout(req, res, next)
);

export default router;
