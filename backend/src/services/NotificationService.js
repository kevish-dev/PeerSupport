import { prisma } from '../config/database.js';
import { FROM_EMAIL, transporter } from '../config/mailer.js';
import { STAFF_ROLES } from '../utils/staffRoles.js';

const EVENTS = {
  ACCOUNT_INVITATION: { label: 'Account invitation', required: true },
  PASSWORD_RESET: { label: 'Password reset', required: true },
  WELCOME: { label: 'Welcome', participantsRequired: true },
  MENTOR_APPROVED: { label: 'Mentor approved', participantsRequired: true },
  MENTOR_REJECTED: { label: 'Mentor rejected', participantsRequired: true },
  BOOKING_CONFIRMED: { label: 'Booking confirmed' },
  NEW_BOOKING_MENTOR: { label: 'New booking for mentor' },
  BOOKING_RESCHEDULED: { label: 'Booking rescheduled', participantsRequired: true },
  BOOKING_CANCELLED: { label: 'Booking cancelled', participantsRequired: true },
  SESSION_REMINDER: { label: 'Session reminder' },
  SESSION_COMPLETED: { label: 'Session completed' },
  FEEDBACK_REMINDER: { label: 'Session feedback reminder' },
  FEEDBACK_SHARED: { label: 'Session feedback shared' },
  PAYMENT_RECEIPT: { label: 'Payment receipt' },
  REFUND_SUBMITTED: { label: 'Refund submitted', participantsRequired: true },
  REFUND_SUCCEEDED: { label: 'Refund confirmed', participantsRequired: true },
  REFUND_FAILED: { label: 'Refund unsuccessful', participantsRequired: true },
  TICKET_OPENED: { label: 'Support ticket opened', roles: ['SUPPORT'] },
  TICKET_ASSIGNED: { label: 'Support ticket assigned' },
  TICKET_REPLY: { label: 'Support reply received' },
  MAINTENANCE_SCHEDULED: { label: 'Maintenance scheduled', global: true },
  MAINTENANCE_STARTED: { label: 'Maintenance started', global: true },
  MAINTENANCE_ENDED: { label: 'Maintenance ended', global: true },
};

const MAX_ATTEMPTS = 5;
const LEASE_MS = 5 * 60_000;
const SMTP_AUTH_RETRY_MS = 5 * 60_000;
const formatEvent = (event) => {
  const definition = EVENTS[event];
  return {
    event,
    label: definition.label,
    required: Boolean(definition.required),
    participantsRequired: Boolean(definition.participantsRequired),
    global: Boolean(definition.global),
    enabled: true,
    participants: !definition.global,
    roles: definition.roles || [],
    userIds: [],
  };
};

export const notificationEvent = (event) => Object.hasOwn(EVENTS, event) ? formatEvent(event) : null;
export const emailNotificationEvents = Object.keys(EVENTS);

function smtpFailureReason(error) {
  if (error.code === 'EAUTH') return 'authentication';
  if (error.code === 'ETIMEDOUT') return 'timeout';
  if (['ECONNECTION', 'ECONNREFUSED', 'ECONNRESET', 'EDNS', 'ESOCKET', 'ETLS'].includes(error.code)) return 'connection';
  if (error.code === 'EENVELOPE' || [550, 551, 553].includes(error.responseCode)) return 'recipient_rejected';
  return error.responseCode ? 'smtp_rejected' : 'other';
}

const encodeMessage = (message) => ({
  subject: message.subject,
  ...(message.text && { text: message.text }),
  ...(message.html && { html: message.html }),
  ...(message.icalEvent && { icalEvent: message.icalEvent }),
  ...(message.attachments?.length && {
    attachments: message.attachments.map(({ content, ...attachment }) => ({
      ...attachment,
      ...(Buffer.isBuffer(content)
        ? { content: content.toString('base64'), encoding: 'base64' }
        : { content }),
    })),
  }),
});

class NotificationService {
  smtpRetryAfter = 0;
  smtpAttempts = {
    accepted: 0, authentication: 0, timeout: 0, connection: 0,
    recipient_rejected: 0, smtp_rejected: 0, other: 0,
  };

  smtpStatus() {
    return {
      configured: Boolean(transporter),
      authBackoff: Date.now() < this.smtpRetryAfter,
      attempts: this.smtpAttempts,
    };
  }

  async listRules() {
    const rules = await prisma.emailNotificationRule.findMany();
    const saved = new Map(rules.map(({ event, ...rule }) => [event, rule]));
    return Object.keys(EVENTS).map((event) => {
      const defaults = formatEvent(event);
      const rule = { ...defaults, ...saved.get(event) };
      return { ...rule, participants: defaults.participantsRequired || rule.participants };
    });
  }

  async listDeliveries({ status, page: requestedPage, limit }) {
    const where = status ? { status } : {};
    // A worker can change delivery statuses between the count and the page read.
    return prisma.$transaction(async (tx) => {
      const total = await tx.emailDelivery.count({ where });
      const totalPages = Math.ceil(total / limit);
      const page = Math.min(requestedPage, Math.max(1, totalPages));
      const deliveries = await tx.emailDelivery.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, event: true, recipient: true, subject: true, status: true,
          attempts: true, createdAt: true, sentAt: true, lastError: true,
        },
      });
      return { deliveries, pagination: { page, limit, total, totalPages } };
    }, { isolationLevel: 'RepeatableRead' });
  }

  /**
   * Email participants their existing templates. Additional recipients receive
   * a separate staff alert without private booking, support or payment details.
   */
  async enqueue(event, { participants = [], alert, includeAdditional = true, dedupeKey } = {}, db = prisma) {
    const defaults = formatEvent(event);
    const saved = defaults.required ? null : await db.emailNotificationRule.findUnique({ where: { event } });
    const rule = saved ?? defaults;
    if (!rule.enabled && !defaults.participantsRequired) return;

    const recipients = new Map();
    if (rule.participants || defaults.participantsRequired) {
      for (const { email, message } of participants) {
        if (email) recipients.set(email.toLowerCase(), message);
      }
    }

    if (rule.enabled && includeAdditional && (rule.roles.length || rule.userIds.length)) {
      const targets = await db.user.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          ...(defaults.global ? {} : { role: { in: STAFF_ROLES } }),
          OR: [{ role: { in: rule.roles } }, { id: { in: rule.userIds } }],
        },
        select: { email: true },
      });
      for (const { email } of targets) {
        if (recipients.has(email.toLowerCase())) continue;
        recipients.set(email.toLowerCase(), alert ?? {
          subject: `PeerSupport · ${defaults.label}`,
          text: `${defaults.label} on PeerSupport. Sign in to the admin workspace for details.`,
        });
      }
    }

    if (recipients.size) {
      await db.emailDelivery.createMany({
        data: [...recipients].map(([recipient, message]) => ({
          event, recipient, subject: message.subject, payload: encodeMessage(message),
          ...(dedupeKey && { dedupeKey: `${event}:${dedupeKey}:${recipient}` }),
        })),
        skipDuplicates: true,
      });
    }
  }

  async deliverPending() {
    const now = new Date();
    if (!transporter || now.getTime() < this.smtpRetryAfter) return;

    const due = { status: { in: ['PENDING', 'PROCESSING'] }, nextAttemptAt: { lte: now } };
    const deliveries = await prisma.emailDelivery.findMany({
      where: due, orderBy: { nextAttemptAt: 'asc' }, take: 25,
    });
    for (const delivery of deliveries) {
      const claim = await prisma.emailDelivery.updateMany({
        where: { id: delivery.id, ...due },
        data: { status: 'PROCESSING', attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + LEASE_MS) },
      });
      if (!claim.count) continue;

      const attempts = delivery.attempts + 1;
      const where = { id: delivery.id, status: 'PROCESSING', attempts };
      try {
        if (delivery.event === 'PASSWORD_RESET') {
          const tokenHash = delivery.dedupeKey?.split(':')[1];
          const valid = tokenHash && await prisma.passwordReset.findFirst({
            where: { tokenHash, expiresAt: { gt: new Date() },
              user: { email: delivery.recipient, provider: 'LOCAL', isActive: true, deletedAt: null } },
            select: { userId: true },
          });
          if (!valid) {
            await prisma.emailDelivery.deleteMany({ where });
            continue;
          }
        }
        const isFeedbackReminder = delivery.event === 'FEEDBACK_REMINDER';
        if ((isFeedbackReminder || delivery.event === 'SESSION_REMINDER') && delivery.dedupeKey) {
          const [bookingId, startTime] = delivery.dedupeKey.slice(delivery.event.length + 1).split('|');
          const stillDue = await prisma.booking.findFirst({
            where: isFeedbackReminder
              ? { id: bookingId, status: 'COMPLETED', feedback: { is: null } }
              : { id: bookingId, status: 'CONFIRMED', startTime: { equals: new Date(startTime), gt: new Date() } },
            select: { id: true },
          });
          if (!stillDue) {
            await prisma.emailDelivery.deleteMany({ where });
            continue;
          }
        }
        if (attempts > MAX_ATTEMPTS) throw new Error('Delivery lease expired after the final attempt');
        try {
          await transporter.sendMail({
            ...delivery.payload,
            from: FROM_EMAIL,
            to: delivery.recipient,
            messageId: `<${delivery.id}@peersupport>`,
          });
          this.smtpAttempts.accepted++;
        } catch (error) {
          this.smtpAttempts[smtpFailureReason(error)]++;
          throw error;
        }
        await prisma.emailDelivery.updateMany({
          where, data: { status: 'SENT', sentAt: new Date(), payload: null, lastError: null },
        });
      } catch (error) {
        if (error.code === 'EAUTH') {
          this.smtpRetryAfter = Date.now() + SMTP_AUTH_RETRY_MS;
          await prisma.emailDelivery.updateMany({
            where,
            data: {
              status: 'PENDING', attempts: { decrement: 1 }, nextAttemptAt: new Date(),
              lastError: 'Mail server rejected the configured credentials',
            },
          });
          return;
        }
        const permanent = attempts >= MAX_ATTEMPTS || [550, 551, 553].includes(error.responseCode);
        await prisma.emailDelivery.updateMany({
          where,
          data: {
            status: permanent ? 'FAILED' : 'PENDING',
            nextAttemptAt: new Date(Date.now() + 60_000 * 2 ** (attempts - 1)),
            lastError: String(error.message).slice(0, 400),
            ...(permanent && { payload: null }),
          },
        });
      }
    }
  }
}

export default new NotificationService();
