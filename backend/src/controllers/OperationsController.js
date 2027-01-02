import { z } from 'zod';
import { prisma } from '../config/database.js';
import adminUsers from '../services/AdminUserService.js';
import notifications, { notificationEvent } from '../services/NotificationService.js';
import { acceptInvitation } from '../services/UserInvitationService.js';
import { getMaintenanceStatus, startMaintenance, stopMaintenance } from '../services/MaintenanceService.js';
import { operationError } from '../utils/operationError.js';
import { getMentorVerificationSettings, updateMentorVerificationSettings } from '../services/MentorApprovalSettingsService.js';
import { getPayoutSettings, updatePayoutSettings } from '../services/PayoutSettingsService.js';
import { respond, respondJson } from '../utils/controllerResponse.js';
import { STAFF_ROLES, USER_ROLES } from '../utils/staffRoles.js';
import { listStaffAudit, recordStaffAudit } from '../services/StaffAuditService.js';

const role = z.enum(USER_ROLES);
const accountName = z.string().trim().min(1).max(120);
const invitation = z.object({
  name: accountName, email: z.string().trim().email().toLowerCase(), role,
});
const updateAccount = z.object({
  name: accountName.optional(), role: role.optional(), isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'Choose an account change');
const acceptAccount = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: z.string().min(12).refine((value) => Buffer.byteLength(value) <= 72, 'Password exceeds 72 bytes'),
});
const ruleSchema = z.object({
  enabled: z.boolean(),
  participants: z.boolean(),
  roles: z.array(role).max(USER_ROLES.length),
  userIds: z.array(z.uuid()).max(50),
});
const deliveryQuery = z.object({
  status: z.enum(['PENDING', 'PROCESSING', 'SENT', 'FAILED', '']).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const windowSchema = z.object({
  message: z.string().trim().min(1).max(400),
  startsAt: z.iso.datetime().optional(),
  endsAt: z.iso.datetime().optional(),
});

const auditQuery = z.object({
  search: z.string().trim().max(120).optional(),
  role: z.enum(STAFF_ROLES).optional(),
  outcome: z.enum(['STARTED', 'SUCCEEDED', 'FAILED']).optional(),
  from: z.iso.datetime().transform((value) => new Date(value)).optional(),
  to: z.iso.datetime().transform((value) => new Date(value)).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const operations = {
  listStaffAudit(req, res) {
    res.set('Cache-Control', 'no-store');
    return respond(res, {
      message: 'Staff activity fetched',
      action: () => listStaffAudit(auditQuery.parse(req.query)),
    });
  },
  invite(req, res) {
    return respond(res, {
      statusCode: 201, message: 'Account created and invitation queued',
      action: () => adminUsers.inviteUser(req.user.id, invitation.parse(req.body)),
    });
  },
  resendInvitation(req, res) {
    return respond(res, {
      message: 'New invitation queued',
      action: () => adminUsers.resendInvitation(req.user.id, req.params.userId),
    });
  },
  acceptInvitation(req, res) {
    return respond(res, {
      message: 'Password set. You can now sign in.',
      action: () => {
        const { token, password } = acceptAccount.parse(req.body);
        return acceptInvitation(token, password);
      },
    });
  },
  updateUser(req, res) {
    return respond(res, {
      message: 'Account updated',
      action: () => adminUsers.updateAccount(req.user.id, req.params.userId, updateAccount.parse(req.body)),
    });
  },
  deleteUser(req, res) {
    return respond(res, {
      message: 'Account deleted. Cloudinary cleanup queued.',
      action: () => adminUsers.deleteAccount(req.user.id, z.uuid().parse(req.params.userId)),
    });
  },
  mentorVerificationSettings(_req, res) {
    res.set('Cache-Control', 'no-store');
    return respond(res, {
      message: 'Mentor verification settings fetched',
      action: () => getMentorVerificationSettings(),
    });
  },
  updateMentorVerificationSettings(req, res) {
    return respond(res, {
      message: 'Mentor verification settings saved',
      action: () => {
        const { autoApproveNewMentors } = z.object({ autoApproveNewMentors: z.boolean() }).strict().parse(req.body);
        return updateMentorVerificationSettings(req.user.id, autoApproveNewMentors);
      },
    });
  },
  payoutSettings(_req, res) {
    res.set('Cache-Control', 'no-store');
    return respond(res, {
      message: 'Payout approval settings fetched',
      action: () => getPayoutSettings(),
    });
  },
  updatePayoutSettings(req, res) {
    return respond(res, {
      message: 'Payout approval settings saved',
      action: () => {
        const { autoApprovePayouts } = z.object({ autoApprovePayouts: z.boolean() }).strict().parse(req.body);
        return updatePayoutSettings(req.user.id, autoApprovePayouts);
      },
    });
  },
  listRules(_req, res) {
    return respond(res, { message: 'Email rules fetched', action: () => notifications.listRules() });
  },
  updateRule(req, res) {
    return respond(res, {
      message: 'Email rule saved',
      action: async () => {
        const event = req.params.event;
        const definition = notificationEvent(event);
        if (!definition) throw operationError(404, 'Email event not found');
        if (definition.required) throw operationError(409, 'Account security emails are always enabled');
        const parsed = ruleSchema.parse(req.body);
        const roles = [...new Set(parsed.roles)];
        const userIds = [...new Set(parsed.userIds)];
        if (!definition.global && roles.some((value) => !STAFF_ROLES.includes(value))) {
          throw operationError(400, 'Private events can only add staff recipients');
        }
        return prisma.$transaction(async (tx) => {
          const matched = await tx.user.count({
            where: {
              id: { in: userIds }, isActive: true, deletedAt: null,
              ...(definition.global ? {} : { role: { in: STAFF_ROLES } }),
            },
          });
          if (matched !== userIds.length) throw operationError(400, 'Choose eligible active recipients');
          const changes = {
            ...parsed,
            participants: !definition.global && (definition.participantsRequired || parsed.participants),
            roles,
            userIds,
          };
          const saved = await tx.emailNotificationRule.upsert({
            where: { event }, create: { event, ...changes }, update: changes,
          });
          await recordStaffAudit(tx, req.user.id, {
            action: 'NOTIFICATION_RULE_UPDATED', targetType: 'Email rule', targetId: event, details: changes,
          });
          return { ...definition, ...saved };
        });
      },
    });
  },
  searchRecipients(req, res) {
    return respond(res, {
      message: 'Recipients fetched',
      action: () => {
        const query = z.string().trim().max(100).default('').parse(req.query.search);
        const ids = z.string().default('').transform((value) => value.split(',').filter(Boolean)).pipe(z.array(z.uuid()).max(50)).parse(req.query.ids);
        return prisma.user.findMany({
          where: {
            isActive: true, deletedAt: null,
            ...(req.query.global === 'true' ? {} : { role: { in: STAFF_ROLES } }),
            ...(ids.length ? { id: { in: ids } } : { OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { email: { contains: query, mode: 'insensitive' } },
            ] }),
          },
          select: { id: true, name: true, email: true, role: true },
          take: ids.length || 15,
          orderBy: { name: 'asc' },
        });
      },
    });
  },
  listDeliveries(req, res) {
    res.set('Cache-Control', 'no-store');
    return respondJson(res, {
      action: () => notifications.listDeliveries(deliveryQuery.parse(req.query)),
      // Keep data as an array for clients using the original delivery list.
      data: ({ deliveries, pagination }) => ({
        success: true, statusCode: 200, message: 'Recent email deliveries fetched',
        data: deliveries, pagination,
      }),
    });
  },
  maintenanceStatus(_req, res) {
    res.set('Cache-Control', 'no-store');
    return respond(res, { message: 'Maintenance status fetched', action: () => getMaintenanceStatus() });
  },
  startMaintenance(req, res) {
    return respond(res, {
      statusCode: 201, message: 'Maintenance window saved',
      action: () => startMaintenance(req.user.id, windowSchema.parse(req.body)),
    });
  },
  stopMaintenance(req, res) {
    return respond(res, {
      message: 'Maintenance window cleared',
      action: () => stopMaintenance(req.user.id, z.uuid().parse(req.params.id)),
    });
  },
};

export default operations;
