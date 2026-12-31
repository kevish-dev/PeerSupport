/**
 * Feedback Service
 *
 * Post-session feedback written by the mentor and shared with the mentee.
 */

import { prisma } from '../config/database.js';
import { visibleBookingWhere, paidBookingWhere } from '../utils/paidBooking.js';
import {
  submitFeedbackSchema,
  bookingIdParamSchema,
  counterpartIdParamSchema,
} from '../validators/feedback.validator.js';
import { generateFeedbackBuffer } from '../utils/feedbackGenerator.js';
import emailService from './EmailService.js';
import walletService from './WalletService.js';
import { releaseCashfreeEarnings, scheduleCashfreeEarnings } from './cashfree/earnings.js';
import { financialTransaction } from './cashfree/ledger.js';

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const bookingWithParticipants = {
  mentee: { select: { id: true, name: true, email: true, profilePicture: true } },
  mentorProfile: {
    select: {
      id: true,
      userId: true,
      user: { select: { id: true, name: true, email: true, profilePicture: true } },
    },
  },
  mentorService: { select: { title: true } },
};

const mapFeedback = (feedback, booking) => ({
  id: feedback.id,
  bookingId: feedback.bookingId,
  strengths: feedback.strengths,
  weaknesses: feedback.weaknesses,
  recommendations: feedback.recommendations,
  createdAt: feedback.createdAt,
  sessionDate: booking?.startTime ?? null,
  serviceName: booking?.mentorService?.title ?? null,
  mentorName: booking?.mentorProfile?.user?.name ?? null,
  menteeName: booking?.mentee?.name ?? null,
});

class FeedbackService {
  /**
   * Load a booking and work out how the caller relates to it.
   */
  async _requireParticipant(userId, bookingId, db = prisma) {
    const { bookingId: validId } = bookingIdParamSchema.parse({ bookingId });

    const booking = await db.booking.findUnique({
      where: { id: validId, ...visibleBookingWhere(userId) },
      include: bookingWithParticipants,
    });

    if (!booking) throw createServiceError(404, 'Booking not found');

    const isMentor = booking.mentorProfile?.userId === userId;
    const isMentee = booking.menteeId === userId;

    if (!isMentor && !isMentee) {
      throw createServiceError(403, 'You are not a participant of this session');
    }

    return { booking, isMentor, isMentee };
  }

  /**
   * Mentor submits (or revises) feedback for a session they ran.
   */
  async submitFeedback(userId, bookingId, payload) {
    const data = submitFeedbackSchema.parse(payload);
    const result = await financialTransaction(async (tx) => {
      const { booking, isMentor } = await this._requireParticipant(userId, bookingId, tx);
      if (!isMentor) throw createServiceError(403, 'Only the mentor can submit session feedback');
      if (booking.status !== 'COMPLETED') {
        throw createServiceError(409, 'Feedback can be submitted after the session is marked complete');
      }

      const existing = await tx.sessionFeedback.findUnique({ where: { bookingId: booking.id }, select: { id: true } });
      const feedback = await tx.sessionFeedback.upsert({
        where: { bookingId: booking.id },
        create: { bookingId: booking.id, mentorProfileId: booking.mentorProfileId, ...data },
        update: data,
      });

      if (!existing && booking.mentee?.email) {
        await emailService.sendFeedbackSharedEmail({
          menteeEmail: booking.mentee.email,
          menteeName: booking.mentee.name || 'there',
          mentorName: booking.mentorProfile?.user?.name || 'Your mentor',
          serviceName: booking.mentorService?.title || 'Mentoring Session',
          sessionDate: booking.startTime,
          bookingId: booking.id,
        }, tx);
      }
      const payment = await tx.payment.findUnique({
        where: { bookingId: booking.id }, select: { id: true, provider: true },
      });
      if (payment?.provider === 'CASHFREE') {
        await scheduleCashfreeEarnings(booking.id, tx);
        await releaseCashfreeEarnings(payment.id, tx);
      }
      return { feedback: mapFeedback(feedback, booking), legacy: payment?.provider === 'RAZORPAY' };
    });

    if (result.legacy) await walletService.releaseEarningsForCompletedBooking(result.feedback.bookingId);
    return result.feedback;
  }

  /**
   * Read the feedback for one session. Either participant may view it.
   */
  async getFeedback(userId, bookingId) {
    const { booking, isMentor } = await this._requireParticipant(userId, bookingId);

    const feedback = await prisma.sessionFeedback.findUnique({
      where: { bookingId: booking.id },
    });

    return {
      feedback: feedback ? mapFeedback(feedback, booking) : null,
      canSubmit: isMentor && booking.status === 'COMPLETED',
    };
  }

  /**
   * Render the feedback as a PDF for download/sharing.
   */
  async generateFeedbackPdf(userId, bookingId) {
    const { booking } = await this._requireParticipant(userId, bookingId);

    const feedback = await prisma.sessionFeedback.findUnique({
      where: { bookingId: booking.id },
    });

    if (!feedback) throw createServiceError(404, 'No feedback has been submitted for this session yet');

    const buffer = await generateFeedbackBuffer({
      menteeName: booking.mentee?.name,
      mentorName: booking.mentorProfile?.user?.name,
      serviceName: booking.mentorService?.title,
      sessionDate: booking.startTime,
      strengths: feedback.strengths,
      weaknesses: feedback.weaknesses,
      recommendations: feedback.recommendations,
      generatedAt: feedback.createdAt,
    });

    const datePart = new Date(booking.startTime).toISOString().split('T')[0];
    const namePart = (booking.mentee?.name || 'mentee').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    return { buffer, filename: `feedback-${namePart}-${datePart}.pdf` };
  }

  /**
   * Every session between the caller and one counterpart, newest first, with
   * the feedback attached — the mentor/mentee interaction history.
   */
  async getHistoryWithCounterpart(userId, counterpartId) {
    const { counterpartId: validId } = counterpartIdParamSchema.parse({ counterpartId });

    const bookings = await prisma.booking.findMany({
      where: {
        OR: [
          { menteeId: userId, mentorProfile: { userId: validId } },
          { menteeId: validId, mentorProfile: { userId }, ...paidBookingWhere },
        ],
      },
      include: { ...bookingWithParticipants, feedback: true, review: true },
      orderBy: { startTime: 'desc' },
    });

    if (bookings.length === 0) return { counterpart: null, sessions: [] };

    const first = bookings[0];
    const counterpartIsMentor = first.mentorProfile?.userId === validId;
    const counterpartUser = counterpartIsMentor ? first.mentorProfile.user : first.mentee;

    return {
      counterpart: {
        id: counterpartUser?.id,
        name: counterpartUser?.name,
        profilePicture: counterpartUser?.profilePicture,
        role: counterpartIsMentor ? 'MENTOR' : 'MENTEE',
      },
      sessions: bookings.map((b) => ({
        bookingId: b.id,
        startTime: b.startTime,
        endTime: b.endTime,
        status: b.status,
        serviceName: b.mentorService?.title || 'Session',
        feedback: b.feedback ? mapFeedback(b.feedback, b) : null,
        review: b.review
          ? { rating: b.review.rating, review: b.review.review, createdAt: b.review.createdAt }
          : null,
      })),
    };
  }

  /**
   * All feedback the caller has received as a mentee.
   */
  async listReceivedFeedback(userId) {
    const feedbacks = await prisma.sessionFeedback.findMany({
      where: { booking: { menteeId: userId } },
      include: { booking: { include: bookingWithParticipants } },
      orderBy: { createdAt: 'desc' },
    });

    return feedbacks.map((f) => mapFeedback(f, f.booking));
  }

  /**
   * All feedback the caller has written as a mentor.
   */
  async listGivenFeedback(userId) {
    const feedbacks = await prisma.sessionFeedback.findMany({
      where: { mentorProfile: { userId } },
      include: { booking: { include: bookingWithParticipants } },
      orderBy: { createdAt: 'desc' },
    });

    return feedbacks.map((f) => mapFeedback(f, f.booking));
  }

  /**
   * Sessions the mentor has run but not yet written feedback for.
   */
  async listPendingForMentor(userId) {
    const bookings = await prisma.booking.findMany({
      where: {
        mentorProfile: { userId },
        ...paidBookingWhere,
        status: 'COMPLETED',
        feedback: null,
      },
      include: bookingWithParticipants,
      orderBy: { startTime: 'desc' },
    });

    return bookings.map((b) => ({
      bookingId: b.id,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      serviceName: b.mentorService?.title || 'Session',
      menteeName: b.mentee?.name,
      menteePicture: b.mentee?.profilePicture,
    }));
  }

}

export default new FeedbackService();
