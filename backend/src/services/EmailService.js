import notifications from './NotificationService.js';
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
  sessionReminderEmail,
  paymentReceiptEmail,
  refundUpdateEmail,
} from '../emails/templates.js';
import { generateInvoiceBuffer } from '../utils/invoiceGenerator.js';
import { generateSessionIcs } from '../utils/icsGenerator.js';

function bookingCalendarEvent({
  bookingId, inviteBookingId = bookingId, sequence = 0,
  serviceName, startTime, endTime, meetingLink, recipientName, recipientEmail, counterpartName,
}) {
  const counterpart = counterpartName || 'your session partner';
  const location = meetingLink && new URL(meetingLink, process.env.FRONTEND_URL || 'http://localhost:3000').href;
  return {
    method: 'REQUEST',
    filename: 'peersupport-session.ics',
    content: generateSessionIcs({
      uid: `booking-${inviteBookingId}@peersupport`,
      sequence,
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
  async _send(event, participants, db) {
    try {
      await notifications.enqueue(event, {
        participants: participants.map(([email, message]) => ({ email, message })),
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
    }]], db);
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
    }]], db);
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
    }), db);
  }

  // ─── Booking Cancelled ──────────────────────────────────────────────────

  /**
   * Send cancellation emails to both mentor and mentee.
   */
  async sendBookingCancelledEmails({
    menteeEmail,
    menteeName,
    mentorEmail,
    mentorName,
    serviceName,
    startTime,
    endTime,
    cancelledReason,
    cancelledByRole,
    bookingId,
  }) {
    // Email to mentee
    const menteeTemplate = bookingCancelledEmail({
      recipientName: menteeName,
      recipientRole: 'MENTEE',
      cancelledByRole,
      mentorName,
      menteeName,
      serviceName,
      startTime,
      endTime,
      cancelledReason,
      bookingId,
    });

    // Email to mentor
    const mentorTemplate = bookingCancelledEmail({
      recipientName: mentorName,
      recipientRole: 'MENTOR',
      cancelledByRole,
      mentorName,
      menteeName,
      serviceName,
      startTime,
      endTime,
      cancelledReason,
      bookingId,
    });

    // Send both in parallel (fire-and-forget)
    return this._send('BOOKING_CANCELLED', [
      [menteeEmail, menteeTemplate],
      [mentorEmail, mentorTemplate],
    ]);
  }

  // ─── Session Completed ──────────────────────────────────────────────────

  /**
   * Send session completed emails to both mentor and mentee.
   */
  /**
   * Tell the mentee their mentor has written up post-session feedback.
   */
  /**
   * Remind both participants that a session is coming up.
   */
  async sendSessionReminders({ menteeEmail, menteeName, mentorEmail, mentorName, serviceName, startTime, hoursBefore, bookingId }) {
    const shared = { serviceName, startTime, hoursBefore, bookingId };

    return this._send('SESSION_REMINDER', [
      [menteeEmail, sessionReminderEmail({
        ...shared, recipientName: menteeName, counterpartName: mentorName, recipientRole: 'MENTEE',
      })],
      [mentorEmail, sessionReminderEmail({
        ...shared, recipientName: mentorName, counterpartName: menteeName, recipientRole: 'MENTOR',
      })],
    ]);
  }

  async sendFeedbackSharedEmail({ menteeEmail, menteeName, mentorName, serviceName, sessionDate, bookingId }) {
    return this._send('FEEDBACK_SHARED', [[
      menteeEmail,
      feedbackSharedEmail({ menteeName, mentorName, serviceName, sessionDate, bookingId }),
    ]]);
  }

  async sendSessionCompletedEmails({
    menteeEmail,
    menteeName,
    mentorEmail,
    mentorName,
    serviceName,
    startTime,
    bookingId,
  }) {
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
    ]);
  }

  // ─── Payment Receipt ────────────────────────────────────────────────────

  async sendRefundUpdate({ mentee, mentorProfile, ...details }, db) {
    const event = {
      PENDING: 'REFUND_SUBMITTED',
      SUCCEEDED: 'REFUND_SUCCEEDED',
      FAILED: 'REFUND_FAILED',
    }[details.status];
    const mentor = mentorProfile.user;
    return this._send(event, [
      [mentee.email, refundUpdateEmail({ ...details, recipientName: mentee.name, recipientRole: 'MENTEE' })],
      [mentor.email, refundUpdateEmail({ ...details, recipientName: mentor.name, recipientRole: 'MENTOR' })],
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
