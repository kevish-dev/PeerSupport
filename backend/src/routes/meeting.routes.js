import { Router } from 'express';
import MeetingController from '../controllers/MeetingController.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = Router();

// All meeting routes require authentication
router.use(authenticateJWT);

router.get('/:bookingId/status', MeetingController.status);

// GET /api/meetings/:bookingId/token — get Agora RTC token
router.get('/:bookingId/token', MeetingController.getToken);

router.patch('/:bookingId/join', MeetingController.join);

router.patch('/:bookingId/finish', MeetingController.finish);
router.patch('/:bookingId/close', MeetingController.closeExpired);

export default router;
