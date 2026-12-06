import { prisma } from '../config/database.js';
import { FROM_EMAIL, transporter } from '../config/mailer.js';
import { STAFF_ROLES } from '../utils/staffRoles.js';

const EVENTS = {
  ACCOUNT_INVITATION: { label: 'Account invitation', required: true },
  WELCOME: { label: 'Welcome' },
  MENTOR_APPROVED: { label: 'Mentor approved' },
  BOOKING_CONFIRMED: { label: 'Booking confirmed' },
  NEW_BOOKING_MENTOR: { label: 'New booking for mentor' },
  BOOKING_CANCELLED: { label: 'Booking cancelled' },
  SESSION_REMINDER: { label: 'Session reminder' },
  SESSION_COMPLETED: { label: 'Session completed' },
  FEEDBACK_SHARED: { label: 'Session feedback shared' },
  PAYMENT_RECEIPT: { label: 'Payment receipt' },
  TICKET_OPENED: { label: 'Support ticket opened', roles: ['SUPPORT'] },
  TICKET_ASSIGNED: { label: 'Support ticket assigned' },
  TICKET_REPLY: { label: 'Support reply received' },
  MAINTENANCE_SCHEDULED: { label: 'Maintenance scheduled', global: true },
  MAINTENANCE_STARTED: { label: 'Maintenance started', global: true },
  MAINTENANCE_ENDED: { label: 'Maintenance ended', global: true },
};

const MAX_ATTEMPTS = 5;
const LEASE_MS = 5 * 60_000;
const formatEvent = (event) => {
  const definition = EVENTS[event];
  return {
    event,
    label: definition.label,
    required: Boolean(definition.required),
    global: Boolean(definition.global),
    enabled: true,
    participants: !definition.global,
    roles: definition.roles || [],
    userIds: [],
  };
};

export const notificationEvent = (event) => Object.hasOwn(EVENTS, event) ? formatEvent(event) : null;

const encodeMessage = (message) => ({
  subject: message.subject,
  ...(message.text && { text: message.text }),
  ...(message.html && { html: message.html }),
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
  async listRules() {
    const rules = await prisma.emailNotificationRule.findMany();
    const saved = new Map(rules.map(({ event, ...rule }) => [event, rule]));
    return Object.keys(EVENTS).map((event) => ({
      ...formatEvent(event),
      ...saved.get(event),
    }));
  }

  /**
   * Email participants their existing templates. Additional recipients receive
   * a separate staff alert without private booking, support or payment details.
   */
  async enqueue(event, { participants = [], alert, includeAdditional = true } = {}, db = prisma) {
    const defaults = formatEvent(event);
    const saved = defaults.required ? null : await db.emailNotificationRule.findUnique({ where: { event } });
    const rule = saved ?? defaults;
    if (!rule.enabled) return;

    const recipients = new Map();
    if (rule.participants) {
      for (const { email, message } of participants) {
        if (email) recipients.set(email.toLowerCase(), message);
      }
    }

    if (includeAdditional && (rule.roles.length || rule.userIds.length)) {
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
        })),
      });
    }
  }

  async deliverPending() {
    const now = new Date();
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
        if (!transporter) throw new Error('SMTP is not configured');
        if (attempts > MAX_ATTEMPTS) throw new Error('Delivery lease expired after the final attempt');
        await transporter.sendMail({
          ...delivery.payload,
          from: FROM_EMAIL,
          to: delivery.recipient,
          messageId: `<${delivery.id}@peersupport>`,
        });
        await prisma.emailDelivery.updateMany({
          where, data: { status: 'SENT', sentAt: new Date(), payload: null, lastError: null },
        });
      } catch (error) {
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
