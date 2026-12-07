import { Router } from 'express';

import { respond } from '../utils/controllerResponse.js';
import mentorProfileService from '../services/MentorProfileService.js';
import mentorProfileController from '../controllers/MentorProfileController.js';
import { authenticateJWT, authorizeRoles } from '../middleware/auth.js';
import { mentorProfileUpload } from '../middleware/upload.js';
import { recordWizardSignal } from '../observability/posthogOnboarding.js';
import { recordMentorBrowserSignal } from '../observability/mentorExperienceMetrics.js';

const router = Router();

router.use(authenticateJWT, authorizeRoles('MENTOR'));
router.post('/onboarding-events', recordWizardSignal);
router.post('/diagnostics', recordMentorBrowserSignal);

router.get('/', mentorProfileController.getMyProfile);
router.post('/', mentorProfileUpload, mentorProfileController.createMyProfile);
router.put('/', mentorProfileUpload, mentorProfileController.updateMyProfile);
router.patch('/search-visibility', (req, res) => respond(res, {
  message: 'Search profile visibility updated',
  action: () => mentorProfileService.setSearchProfileVisibility(req.user.id, req.body?.enabled),
}));
router.delete('/', mentorProfileController.deleteMyProfile);

export default router;
