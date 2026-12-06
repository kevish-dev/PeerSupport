/**
 * Support Service
 *
 * Ticket threads between users and admins. A ticket opens with its first
 * message; every reply appends to the thread.
 */

import { prisma } from '../config/database.js';
import notifications from './NotificationService.js';
import { recordStaffAudit } from './StaffAuditService.js';

const agentSelect = { id: true, name: true };
const eligibleAgent = { role: 'SUPPORT', isActive: true, deletedAt: null };

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const CLOSED_STATUSES = new Set(['RESOLVED', 'CLOSED']);

const ticketInclude = {
  user: { select: { id: true, name: true, email: true, profilePicture: true } },
  messages: {
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { id: true, name: true, profilePicture: true } } },
  },
};

const mapTicket = (ticket, staff = false) => ({
  id: ticket.id,
  ...(staff && { assignee: ticket.assignee }),
  subject: ticket.subject,
  category: ticket.category,
  status: ticket.status,
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
  resolvedAt: ticket.resolvedAt,
  user: ticket.user
    ? {
        id: ticket.user.id,
        name: ticket.user.name,
        email: ticket.user.email,
        profilePicture: ticket.user.profilePicture,
      }
    : null,
  messages: (ticket.messages || []).map((m) => ({
    id: m.id,
    body: m.body,
    isStaffReply: m.isStaffReply,
    createdAt: m.createdAt,
    authorName: m.author?.name ?? 'Unknown',
    authorPicture: m.author?.profilePicture ?? null,
  })),
  lastMessageAt: ticket.messages?.at(-1)?.createdAt ?? ticket.createdAt,
});

class SupportService {
  async createTicket(userId, { subject, category, message }) {
    return prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.create({
        data: { userId, subject, category, messages: {
          create: { authorId: userId, body: message, isStaffReply: false },
        } },
        include: ticketInclude,
      });
      await notifications.enqueue('TICKET_OPENED', {
        participants: [{ email: ticket.user.email, message: {
          subject: 'Your PeerSupport ticket was received',
          text: 'Your support ticket was received. Sign in to PeerSupport to view your ticket and any updates.',
        } }],
      }, tx);
      return mapTicket(ticket);
    });
  }

  async listMyTickets(userId) {
    const tickets = await prisma.supportTicket.findMany({
      where: { userId },
      include: ticketInclude,
      orderBy: { updatedAt: 'desc' },
    });

    return tickets.map((ticket) => mapTicket(ticket));
  }

  async getTicket(userId, ticketId, { staff = false } = {}) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: { ...ticketInclude, ...(staff && { assignee: { select: agentSelect } }) },
    });

    if (!ticket) throw createServiceError(404, 'Ticket not found');
    if (!staff && ticket.userId !== userId) {
      throw createServiceError(403, 'You do not have access to this ticket');
    }

    if (!staff) return mapTicket(ticket);
    const history = await prisma.adminAuditLog.findMany({
      where: { targetId: ticket.id, action: 'TICKET_ASSIGNED' },
      orderBy: { createdAt: 'desc' }, take: 50,
    });
    const ids = [...new Set(history.flatMap((row) => [
      row.actorId, row.details.previousAssigneeId, row.details.assigneeId,
    ]).filter(Boolean))];
    const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: agentSelect });
    const names = new Map(users.map(({ id, name }) => [id, name]));
    return {
      ...mapTicket(ticket, true),
      assignmentHistory: history.map(({ id, actorId, details, createdAt }) => ({
        id, createdAt, actor: names.get(actorId),
        previousAssignee: names.get(details.previousAssigneeId), assignee: names.get(details.assigneeId),
      })),
    };
  }

  async replyToTicket(userId, ticketId, body, { isAdmin = false } = {}) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, userId: true, status: true },
    });

    if (!ticket) throw createServiceError(404, 'Ticket not found');
    if (!isAdmin && ticket.userId !== userId) {
      throw createServiceError(403, 'You do not have access to this ticket');
    }
    if (ticket.status === 'CLOSED') {
      throw createServiceError(400, 'This ticket is closed — open a new one instead');
    }

    // An admin reply moves an untouched ticket into progress; a user reply on a
    // resolved ticket reopens it.
    const nextStatus = isAdmin
      ? ticket.status === 'OPEN' ? 'IN_PROGRESS' : ticket.status
      : CLOSED_STATUSES.has(ticket.status) ? 'OPEN' : ticket.status;

    return prisma.$transaction(async (tx) => {
      const updated = await tx.supportTicket.update({
        where: { id: ticketId, status: ticket.status },
        data: {
          status: nextStatus,
          ...(nextStatus !== 'RESOLVED' ? { resolvedAt: null } : {}),
          messages: { create: { authorId: userId, body, isStaffReply: isAdmin } },
        },
        include: ticketInclude,
      });
      if (isAdmin) await notifications.enqueue('TICKET_REPLY', {
        participants: [{ email: updated.user.email, message: {
          subject: 'Your PeerSupport ticket has a reply',
          text: 'A staff member replied to your support ticket. Sign in to PeerSupport to read the reply.',
        } }],
      }, tx);
      return mapTicket(updated);
    }).catch((error) => {
      if (error.code === 'P2025') throw createServiceError(409, 'Ticket status changed. Refresh and retry.');
      throw error;
    });
  }

  async listAgents() {
    return prisma.user.findMany({ where: eligibleAgent, select: agentSelect, orderBy: { name: 'asc' } });
  }

  async assignTicket(ticketId, actorId, assigneeId) {
    try {
      await prisma.$transaction(async (tx) => {
        const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId }, select: { assigneeId: true } });
        if (!ticket) throw createServiceError(404, 'Ticket not found');
        if (ticket.assigneeId === assigneeId) return;

        const assignee = assigneeId ? await tx.user.findFirst({
          where: { id: assigneeId, ...eligibleAgent }, select: { email: true },
        }) : null;
        if (assigneeId && !assignee) throw createServiceError(400, 'Choose an active support agent');

        await tx.supportTicket.update({ where: { id: ticketId }, data: { assigneeId } });
        await recordStaffAudit(tx, actorId, {
          targetId: ticketId, targetType: 'Support ticket', action: 'TICKET_ASSIGNED',
          details: { previousAssigneeId: ticket.assigneeId, assigneeId },
        });
        await notifications.enqueue('TICKET_ASSIGNED', {
          participants: assignee ? [{ email: assignee.email, message: {
            subject: 'A PeerSupport ticket was assigned to you',
            text: 'A ticket has been assigned to you. Open the support queue to review it.',
          } }] : [],
        }, tx);
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (error.code === 'P2034') throw createServiceError(409, 'Ticket assignment changed. Refresh and retry.');
      throw error;
    }
    return this.getTicket(actorId, ticketId, { staff: true });
  }

  async listAllTickets({ status, queue, staffId, page = 1, limit = 20 } = {}) {
    const where = {
      ...(status && { status }),
      ...(queue === 'unassigned' && { assigneeId: null }),
      ...(queue === 'mine' && { assigneeId: staffId }),
    };
    const take = Number(limit);

    const [tickets, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: { ...ticketInclude, assignee: { select: agentSelect } },
        orderBy: { updatedAt: 'desc' },
        skip: (Number(page) - 1) * take,
        take,
      }),
      prisma.supportTicket.count({ where }),
    ]);

    return {
      tickets: tickets.map((ticket) => mapTicket(ticket, true)),
      pagination: { page: Number(page), limit: take, total, totalPages: Math.ceil(total / take) },
    };
  }

  async updateStatus(ticketId, status) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true },
    });
    if (!ticket) throw createServiceError(404, 'Ticket not found');

    const updated = await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status,
        resolvedAt: CLOSED_STATUSES.has(status) ? new Date() : null,
      },
      include: ticketInclude,
    });

    return mapTicket(updated);
  }
}

export default new SupportService();
