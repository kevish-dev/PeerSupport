import express from 'express';
import passport from 'passport';
import authController from '../controllers/AuthController.js';
import operations from '../controllers/OperationsController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { auditStaffAction } from '../middleware/staffAudit.js';
import { googleAuthFailureUrl, normalizeGoogleAuthFlow } from '../utils/googleAuthFlow.js';

const router = express.Router();
const googleAccountErrors = new Set([
  'account_inactive', 'account_not_found', 'email_exists', 'google_email_unverified', 'maintenance',
]);

router.get('/me', authenticateJWT, authController.getMe);

router.post('/register', authController.register);

router.post('/login', authController.login);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);
router.post('/accept-invitation', operations.acceptInvitation);

router.post('/select-role', authenticateJWT, authController.selectRole);

router.get(
  '/google',
  (req, res, next) => {
    const flow = normalizeGoogleAuthFlow(req.query.mode, req.query.role);
    const state = Buffer.from(JSON.stringify(flow)).toString('base64url');
    res.set('Cache-Control', 'no-store');
    passport.authenticate('google', {
      scope: ['profile', 'email'],
      state: state,
    })(req, res, next);
  }
);

router.get(
  '/google/callback',
  (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const fail = (code) => res.redirect(googleAuthFailureUrl(req.query.state, code));
    if (req.query.error === 'access_denied') return fail('google_cancelled');
    if (typeof req.query.code !== 'string' || !req.query.code) return fail('authentication_failed');

    passport.authenticate('google', { session: false }, (err, user, info) => {
      if (err) {
        console.error('[Google auth] Callback failed');
        return fail('server_error');
      }
      if (!user) {
        const code = googleAccountErrors.has(info?.message) ? info.message : 'authentication_failed';
        return fail(code);
      }
      req.user = user;
      next();
    })(req, res, next);
  },
  authController.googleCallback
);

router.get('/google/failure', (req, res) => {
  res.status(401).json({
    success: false,
    message: 'Google authentication failed',
  });
});

router.post('/change-password', authenticateJWT,
  auditStaffAction('STAFF_PASSWORD_CHANGED', 'User', { ownAccount: true }), authController.changePassword);

router.put('/update-profile', authenticateJWT,
  auditStaffAction('STAFF_PROFILE_UPDATED', 'User', { ownAccount: true }), authController.updateProfile);

router.post('/logout', authenticateJWT,
  auditStaffAction('STAFF_SIGNED_OUT', 'User', { ownAccount: true }), authController.logout);

export default router;
