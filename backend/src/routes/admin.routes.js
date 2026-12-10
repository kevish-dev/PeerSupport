/**
 * Admin Routes (Unified)
 *
 * All admin endpoints under /api/admin.
 * Operational routes use admin access. Support and Super Admin routes have separate permissions.
 */

import { Router } from 'express';
import { authenticateJWT, authorizeRoles } from '../middleware/auth.js';
import adminController from '../controllers/AdminController.js';
import contentController from '../controllers/ContentController.js';
import operations from '../controllers/OperationsController.js';
import { ADMIN_ROLES, STAFF_ROLES } from '../utils/staffRoles.js';
import { auditStaffAction } from '../middleware/staffAudit.js';

const router = Router();

router.use(authenticateJWT);

const staff = authorizeRoles(...STAFF_ROLES);
const administrators = authorizeRoles(...ADMIN_ROLES);
const superAdmin = authorizeRoles('SUPER_ADMIN');

router.get('/support/agents', staff, contentController.listSupportAgents);
router.get('/support/tickets', staff, contentController.listAllTickets);
router.get('/support/tickets/:id', staff, contentController.getStaffTicket);
router.patch('/support/tickets/:id/assignee', staff, contentController.assignTicket);
router.post('/support/tickets/:id/reply', administrators,
  auditStaffAction('TICKET_REPLIED', 'Support ticket', { idParam: 'id' }), contentController.replyAsStaff);
router.patch('/support/tickets/:id/status', administrators,
  auditStaffAction('TICKET_STATUS_UPDATED', 'Support ticket', { idParam: 'id', resultKey: 'ticket', resultFields: ['status'] }), contentController.updateTicketStatus);

router.get('/audit-log', superAdmin, operations.listStaffAudit);
router.post('/users', superAdmin, operations.invite);
router.patch('/users/:userId', superAdmin, operations.updateUser);
router.delete('/users/:userId', superAdmin, operations.deleteUser);
router.post('/users/:userId/invitation', superAdmin, operations.resendInvitation);
router.get('/settings/mentor-verification', superAdmin, operations.mentorVerificationSettings);
router.put('/settings/mentor-verification', superAdmin, operations.updateMentorVerificationSettings);
router.get('/settings/payout-approval', superAdmin, operations.payoutSettings);
router.put('/settings/payout-approval', superAdmin, operations.updatePayoutSettings);
router.get('/notifications/rules', superAdmin, operations.listRules);
router.put('/notifications/rules/:event', superAdmin, operations.updateRule);
router.get('/notifications/recipients', superAdmin, operations.searchRecipients);
router.get('/notifications/deliveries', superAdmin, operations.listDeliveries);
router.get('/maintenance', superAdmin, operations.maintenanceStatus);
router.post('/maintenance', superAdmin, operations.startMaintenance);
router.delete('/maintenance/:id', superAdmin, operations.stopMaintenance);

router.use(administrators);

// ─── Dashboard ────────────────────────────────────────────────────────────────
router.get('/dashboard/stats', adminController.getDashboardStats);

// ─── Users ────────────────────────────────────────────────────────────────────
router.get('/users', adminController.listUsers);
router.get('/users/:userId', adminController.getUserDetail);

// ─── Mentors ──────────────────────────────────────────────────────────────────
// Existing waitlist endpoints (preserved)
router.get('/mentor-waitlist', adminController.listWaitlist);
router.patch('/mentor-waitlist/:profileId',
  auditStaffAction('MENTOR_APPROVAL_UPDATED', 'Mentor profile', { idParam: 'profileId', resultKey: 'profile', resultFields: ['approvalStatus'] }), adminController.updateApproval);

// Enhanced mentor management
router.get('/mentors', adminController.listMentors);
router.get('/mentors/:profileId', adminController.getMentorDetail);
router.patch('/mentors/:profileId/suspend',
  auditStaffAction('MENTOR_SUSPENDED', 'Mentor profile', { idParam: 'profileId', resultFields: ['approvalStatus'] }), adminController.suspendMentor);
router.patch('/mentors/:profileId/unsuspend',
  auditStaffAction('MENTOR_UNSUSPENDED', 'Mentor profile', { idParam: 'profileId', resultFields: ['approvalStatus'] }), adminController.unsuspendMentor);

// ─── Bookings ─────────────────────────────────────────────────────────────────
router.get('/bookings', adminController.listBookings);
router.get('/bookings/:bookingId', adminController.getBookingDetail);
router.patch('/bookings/:bookingId/status',
  auditStaffAction('BOOKING_STATUS_UPDATED', 'Booking', { idParam: 'bookingId', resultFields: ['previousStatus', 'newStatus'] }), adminController.overrideBookingStatus);
router.patch('/bookings/:bookingId/cancel',
  auditStaffAction('BOOKING_CANCELLED', 'Booking', { idParam: 'bookingId', resultFields: ['refundInitiated'] }), adminController.adminCancelBooking);

// ─── Payments ─────────────────────────────────────────────────────────────────
router.get('/payments', adminController.listPayments);
router.get('/payments/summary', adminController.getRevenueSummary);
router.get('/payments/candles', adminController.getFinanceCandles);
router.post('/payments/:paymentId/refund',
  auditStaffAction('PAYMENT_REFUND_REQUESTED', 'Payment', { idParam: 'paymentId', resultFields: ['refundId', 'refundAmount', 'status', 'isFullRefund'] }), adminController.adminRefund);

// ─── Reviews & Feedback ──────────────────────────────────────────────────────
router.get('/reviews', adminController.listReviews);
router.delete('/reviews/:reviewId',
  auditStaffAction('REVIEW_DELETED', 'Review', { idParam: 'reviewId', resultFields: ['mentorProfileId'] }), adminController.deleteReview);
router.get('/feedback', adminController.listFeedback);

// ─── Wallet Adjustments ──────────────────────────────────────────────────────
router.post('/wallet/:mentorProfileId/adjust',
  auditStaffAction('WALLET_ADJUSTED', 'Mentor wallet', { idParam: 'mentorProfileId', resultFields: ['adjustment'] }), adminController.adjustWallet);

// ─── Payouts ──────────────────────────────────────────────────────────────────
router.get('/payouts', adminController.listPayouts);
router.patch('/payouts/:payoutId/approve',
  auditStaffAction('PAYOUT_APPROVED', 'Payout', { idParam: 'payoutId', resultFields: ['status', 'netAmount'] }), adminController.approvePayout);
router.patch('/payouts/:payoutId/complete',
  auditStaffAction('PAYOUT_COMPLETED', 'Payout', { idParam: 'payoutId', resultFields: ['status', 'netAmount'] }), adminController.completePayout);
router.patch('/payouts/:payoutId/fail',
  auditStaffAction('PAYOUT_FAILED', 'Payout', { idParam: 'payoutId', resultFields: ['status', 'netAmount'] }), adminController.failPayout);

// ─── Mentor Verification Calls ────────────────────────────────────────────────
router.post('/mentor-verification/schedule',
  auditStaffAction('VERIFICATION_CALL_SCHEDULED', 'Verification call', { resultFields: ['mentorProfileId', 'startsAt'] }), adminController.scheduleVerificationCall);
router.patch('/mentor-verification/:callId/reschedule',
  auditStaffAction('VERIFICATION_CALL_RESCHEDULED', 'Verification call', { idParam: 'callId', resultFields: ['id', 'startsAt', 'status'] }), adminController.rescheduleVerificationCall);
router.patch('/mentor-verification/:callId/cancel',
  auditStaffAction('VERIFICATION_CALL_CANCELLED', 'Verification call', { idParam: 'callId', resultFields: ['status'] }), adminController.cancelVerificationCall);
router.patch('/mentor-verification/:callId/complete',
  auditStaffAction('VERIFICATION_CALL_COMPLETED', 'Verification call', { idParam: 'callId', resultFields: ['status'] }), adminController.completeVerificationCall);
router.patch('/mentor-verification/:callId/no-show',
  auditStaffAction('VERIFICATION_CALL_NO_SHOW', 'Verification call', { idParam: 'callId', resultFields: ['status'] }), adminController.markVerificationNoShow);
router.get('/mentor-verification/:callId', adminController.getVerificationCall);
router.get('/mentor-verification/mentor/:mentorProfileId', adminController.getVerificationCallsForMentor);

// ─── Content: Blog / FAQ / Testimonials ──────────────────────────────────────
router.get('/content/posts', contentController.listAllPosts);
router.post('/content/posts',
  auditStaffAction('ARTICLE_CREATED', 'Article', { resultKey: 'post', resultFields: ['status'] }), contentController.createPost);
router.patch('/content/posts/:id',
  auditStaffAction('ARTICLE_UPDATED', 'Article', { idParam: 'id', resultKey: 'post', resultFields: ['status'], changedFields: ['title', 'slug', 'excerpt', 'content', 'coverImageUrl', 'tags', 'status'] }), contentController.updatePost);
router.delete('/content/posts/:id',
  auditStaffAction('ARTICLE_DELETED', 'Article', { idParam: 'id' }), contentController.deletePost);

router.get('/content/faqs', contentController.listAllFaqs);
router.post('/content/faqs',
  auditStaffAction('FAQ_CREATED', 'FAQ', { resultKey: 'faq', resultFields: ['isPublished'] }), contentController.createFaq);
router.patch('/content/faqs/:id',
  auditStaffAction('FAQ_UPDATED', 'FAQ', { idParam: 'id', resultKey: 'faq', resultFields: ['isPublished'], changedFields: ['question', 'answer', 'category', 'sortOrder', 'isPublished'] }), contentController.updateFaq);
router.delete('/content/faqs/:id',
  auditStaffAction('FAQ_DELETED', 'FAQ', { idParam: 'id' }), contentController.deleteFaq);

router.get('/content/testimonials', contentController.listAllTestimonials);
router.post('/content/testimonials',
  auditStaffAction('TESTIMONIAL_CREATED', 'Testimonial', { resultKey: 'testimonial', resultFields: ['isPublished', 'publicationConsent', 'sessionType'] }), contentController.createTestimonial);
router.patch('/content/testimonials/:id',
  auditStaffAction('TESTIMONIAL_UPDATED', 'Testimonial', { idParam: 'id', resultKey: 'testimonial', resultFields: ['isPublished', 'publicationConsent', 'sessionType'], changedFields: ['quote', 'authorName', 'authorRole', 'authorImageUrl', 'rating', 'sortOrder', 'isPublished', 'publicationConsent', 'sessionType', 'bookingId'] }), contentController.updateTestimonial);
router.delete('/content/testimonials/:id',
  auditStaffAction('TESTIMONIAL_DELETED', 'Testimonial', { idParam: 'id' }), contentController.deleteTestimonial);

export default router;
