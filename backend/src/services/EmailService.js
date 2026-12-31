import notifications from './NotificationService.js';
import { prisma } from '../config/database.js';
import {
  welcomeEmail,
  mentorApprovedEmail,
  mentorRejectedEmail,
  bookingConfirmedMenteeEmail,
  newBookingMentorEmail,
  bookingRescheduledEmail,
  bookingCancelledEmail,
  sessionCompletedMenteeEmail,
  sessionCompletedMentorEmail,
  feedbackSharedEmail,
  feedbackReminderEmail,
  sessionReminderEmail,
  paymentReceiptEmail,
  refundUpdateEmail,
} from '../emails/templates.js';
import { generateInvoiceBuffer } from '../utils/invoiceGenerator.js';
import { generateSessionIcs } from '../utils/icsGenerator.js';

export const sessionEmailSelect = {
  id: true,
  startTime: true,
  menteeEmail: true,
  mentee: { select: { name: true, email: true } },
  mentorService: { select: { title: true } },
  mentorProfile: { select: { user: { select: { name: true, email: true } } } },
};

const sessionEmailDetails = (booking) => ({
  bookingId: booking.id,
  startTime: booking.startTime,
  serviceName: booking.mentorService?.title,
  menteeEmail: booking.menteeEmail || booking.mentee?.email,
  menteeName: booking.mentee?.name,
  mentorEmail: booking.mentorProfile?.user?.email,
  mentorName: booking.mentorProfile?.user?.name,
});

function bookingCalendarEvent({
  bookingId, inviteBookingId = bookingId, sequence = 0,
  serviceName, startTime, endTime, meetingLink, recipientName, recipientEmail, counterpartName, method = 'REQUEST',
}) {
  const counterpart = counterpartName || 'your session partner';
  const location = meetingLink && new URL(meetingLink, process.env.FRONTEND_URL || 'http://localhost:3000').href;
  return {
    method,
    filename: 'peersupport-session.ics',
    content: generateSessionIcs({
      uid: `booking-${inviteBookingId}@peersupport`,
      sequence,
      method,
      startTime,
      endTime,
      title: `${serviceName || 'Mentoring Session'} with ${counterpart}`,
      description: `PeerSupport mentoring session with ${counterpart}.\nBooking ID: ${bookingId}`,
      location,
      attendees: [{ name: recipientName, email: recipientEmail }],
    }),
  };
}

class EmailService {
  async _send(event, participants, db, options = {}) {
    try {
      await notifications.enqueue(event, {
        participants: participants.map(([email, message]) => ({ email, message })),
        ...options,
      }, db);
    } catch (error) {
      if (db) throw error;
      console.error(`[EmailService] Could not queue ${event}:`, error.message);
    }
  }

  // ─── Welcome / Registration ──────────────────────────────────────────────

  /**
   * Send welcome email after user registration.
   * @param {{ name: string, email: string, role: string }} user
   */
  async sendWelcomeEmail({ name, email, role }, db) {
    const template = welcomeEmail({ name, email, role });
    return this._send('WELCOME', [[email, template]], db);
  }

  // ─── Mentor application decisions ───────────────────────────────────────

  /**
   * Tell a mentor their application was approved.
   * @param {{ name: string, email: string, note?: string }} mentor
   */
  async sendMentorApprovedEmail({ name, email, note }, db) {
    return this._send('MENTOR_APPROVED', [[email, mentorApprovedEmail({ name, note })]], db);
  }

  async sendMentorRejectedEmail({ name, email, reason }, db) {
    return this._send('MENTOR_REJECTED', [[email, mentorRejectedEmail({ name, reason })]], db);
  }

  // ─── Booking Confirmed ──────────────────────────────────────────────────

  /**
   * Send booking confirmation email to the mentee.
   */
  async sendBookingConfirmedToMentee({
    menteeEmail,
    menteeName,
    mentorName,
    serviceName,
    startTime,
    endTime,
    amount,
    bookingId,
    meetingLink,
  }, db) {
    const template = bookingConfirmedMenteeEmail({
      menteeName,
      mentorName,
      serviceName,
      startTime,
      endTime,
      amount,
      bookingId,
    });

    return this._send('BOOKING_CONFIRMED', [[menteeEmail, {
      ...template,
      icalEvent: bookingCalendarEvent({
        bookingId, startTime, endTime, serviceName, meetingLink,
        recipientName: menteeName, recipientEmail: menteeEmail, counterpartName: mentorName || 'your mentor',
      }),
    }]], db, { dedupeKey: bookingId });
  }

  /**
   * Send new booking alert to the mentor.
   */
  async sendNewBookingToMentor({
    mentorEmail,
    mentorName,
    menteeName,
    menteeEmail,
    serviceName,
    startTime,
    endTime,
    amount,
    purposeOfCall,
    bookingId,
    meetingLink,
  }, db) {
    const template = newBookingMentorEmail({
      mentorName,
      menteeName,
      menteeEmail,
      serviceName,
      startTime,
      endTime,
      amount,
      purposeOfCall,
      bookingId,
    });

    return this._send('NEW_BOOKING_MENTOR', [[mentorEmail, {
      ...template,
      icalEvent: bookingCalendarEvent({
        bookingId, startTime, endTime, serviceName, meetingLink,
        recipientName: mentorName, recipientEmail: mentorEmail, counterpartName: menteeName || 'your mentee',
      }),
    }]], db, { dedupeKey: bookingId });
  }

  async sendBookingRescheduledEmails({ mentee, mentor, ...session }, db) {
    const participants = [
      { recipient: mentee, counterpart: mentor, role: 'MENTEE' },
      { recipient: mentor, counterpart: mentee, role: 'MENTOR' },
    ];
    return this._send('BOOKING_RESCHEDULED', participants.map(({ recipient, counterpart, role }) => {
      const details = {
        ...session,
        recipientName: recipient.name,
        recipientEmail: recipient.email,
        recipientRole: role,
        counterpartName: counterpart.name,
      };
      return [recipient.email, {
        ...bookingRescheduledEmail(details),
        icalEvent: bookingCalendarEvent(details),
      }];
    }), db, { dedupeKey: session.bookingId });
  }

  // ─── Booking Cancelled ──────────────────────────────────────────────────

  /**
   * Only notify the mentor about a session they were invited to.
   */
  async sendBookingCancelledEmails({
    menteeEmail, menteeName, mentorEmail, mentorName, hasInvite, ...session
  }, db) {
    const participants = [
      { email: menteeEmail, name: menteeName, counterpartName: mentorName, role: 'MENTEE' },
    ];
    if (hasInvite) participants.push({ email: mentorEmail, name: mentorName, counterpartName: menteeName, role: 'MENTOR' });
    return this._send('BOOKING_CANCELLED', participants.map(({ email, name, counterpartName, role }) => {
      const details = { ...session, recipientName: name, recipientEmail: email, recipientRole: role, counterpartName };
      return [email, {
        ...bookingCancelledEmail({ ...details, mentorName, menteeName }),
        ...(hasInvite && { icalEvent: bookingCalendarEvent({ ...details, method: 'CANCEL' }) }),
      }];
    }), db, { dedupeKey: session.bookingId });
  }

  // ─── Session Completed ──────────────────────────────────────────────────

  async sendSessionReminders(booking, hoursBefore) {
    const { menteeEmail, menteeName, mentorEmail, mentorName, serviceName, startTime, bookingId } = sessionEmailDetails(booking);
    const shared = { serviceName, startTime, hoursBefore, bookingId };

    return this._send('SESSION_REMINDER', [
      [menteeEmail, sessionReminderEmail({
        ...shared, recipientName: menteeName, counterpartName: mentorName, recipientRole: 'MENTEE',
      })],
      [mentorEmail, sessionReminderEmail({
        ...shared, recipientName: mentorName, counterpartName: menteeName, recipientRole: 'MENTOR',
      })],
    ], undefined, { dedupeKey: `${bookingId}|${startTime.toISOString()}|${hoursBefore}` });
  }

  async sendFeedbackReminder(booking, hoursAfter) {
    const details = sessionEmailDetails(booking);
    return this._send('FEEDBACK_REMINDER', [[details.mentorEmail, feedbackReminderEmail(details)]], undefined, {
      dedupeKey: `${booking.id}|${hoursAfter}`, includeAdditional: false,
    });
  }

  async sendFeedbackSharedEmail({ menteeEmail, menteeName, mentorName, serviceName, sessionDate, bookingId }, db) {
    return this._send('FEEDBACK_SHARED', [[
      menteeEmail,
      feedbackSharedEmail({ menteeName, mentorName, serviceName, sessionDate, bookingId }),
    ]], db, { dedupeKey: bookingId });
  }

  async sendSessionCompletedEmails(bookingId, db = prisma) {
    const booking = await db.booking.findUnique({ where: { id: bookingId }, select: sessionEmailSelect });
    if (!booking) return;
    const { menteeEmail, menteeName, mentorEmail, mentorName, serviceName, startTime } = sessionEmailDetails(booking);
    const menteeTemplate = sessionCompletedMenteeEmail({
      menteeName,
      mentorName,
      serviceName,
      startTime,
      bookingId,
    });

    const mentorTemplate = sessionCompletedMentorEmail({
      mentorName,
      menteeName,
      serviceName,
      startTime,
      bookingId,
    });

    return this._send('SESSION_COMPLETED', [
      [menteeEmail, menteeTemplate],
      [mentorEmail, mentorTemplate],
    ], db, { dedupeKey: bookingId });
  }

  // ─── Payment Receipt ────────────────────────────────────────────────────

  async sendRefundUpdate({ mentee, mentorProfile, ...details }, db) {
    const event = {
      PENDING: 'REFUND_SUBMITTED',
      SUCCEEDED: 'REFUND_SUCCEEDED',
      FAILED: 'REFUND_FAILED',
    }[details.status];
    const mentor = mentorProfile?.user;
    return this._send(event, [
      [mentee.email, refundUpdateEmail({ ...details, recipientName: mentee.name, recipientRole: 'MENTEE' })],
      ...(mentor ? [[mentor.email, refundUpdateEmail({ ...details, recipientName: mentor.name, recipientRole: 'MENTOR' })]] : []),
    ], db);
  }

  /**
   * Send payment receipt email to the mentee.
   */
  async sendPaymentReceipt({
    menteeEmail,
    menteeName,
    mentorName,
    serviceName,
    amount,
    currency,
    paymentId,
    paidAt,
    bookingId,
    startTime,
  }, db) {
    const template = paymentReceiptEmail({
      menteeName,
      mentorName,
      serviceName,
      amount,
      currency,
      paymentId,
      paidAt,
      bookingId,
      startTime,
    });

    try {
      const invoiceBuffer = await generateInvoiceBuffer({
        paymentId,
        amount,
        currency,
        paidAt,
        menteeName,
        menteeEmail,
        mentorName,
        serviceName,
        bookingId,
      });

      template.attachments = [
        {
          filename: `Invoice-${paymentId}.pdf`,
          content: invoiceBuffer,
        },
      ];
    } catch (err) {
      console.error(`📧 [EmailService] Failed to generate invoice PDF for payment ${paymentId}:`, err.message);
    }

    return this._send('PAYMENT_RECEIPT', [[menteeEmail, template]], db);
  }
}

export default new EmailService();
