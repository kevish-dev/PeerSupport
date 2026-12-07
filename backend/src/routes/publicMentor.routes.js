import { Router } from 'express';
import mentorSearchRoutes from './mentorSearch.routes.js';
import publicMentorController from '../controllers/PublicMentorController.js';

const router = Router();

// Public — no auth required
router.get('/', publicMentorController.listMentors);
router.use('/search-profiles', mentorSearchRoutes);
router.get('/:mentorId', publicMentorController.getMentorProfile);

export default router;

