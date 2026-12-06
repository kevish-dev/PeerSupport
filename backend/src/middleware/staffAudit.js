import { prisma } from '../config/database.js';
import { STAFF_ROLES } from '../utils/staffRoles.js';

// Only the explicitly listed response fields and field names can enter the audit log.
function getDetails(result, resultFields, requestBody, changedFields) {
  const details = {};
  for (const field of resultFields) {
    const value = result?.[field];
    if (typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) details[field] = value;
    if (typeof value === 'string' && /^[A-Za-z0-9_.:+-]{1,80}$/.test(value)) details[field] = value;
    if (value instanceof Date) details[field] = value.toISOString();
  }
  const fields = changedFields.filter((field) => requestBody && Object.hasOwn(requestBody, field));
  if (fields.length) details.fields = fields;
  return details;
}

function safeTargetId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(value) ? value : null;
}

export function auditStaffAction(action, targetType, {
  idParam, resultKey, resultFields = [], changedFields = [], ownAccount = false,
} = {}) {
  return async (req, res, next) => {
    if (!STAFF_ROLES.includes(req.user?.role)) return next();
    try {
      // Persist the attempt before running any mutation. An interrupted response
      // leaves a STARTED record so staff can investigate without guessing the outcome.
      const targetId = safeTargetId(ownAccount ? req.user.id : req.params[idParam]);
      const record = await prisma.adminAuditLog.create({
        data: {
          actorId: req.user.id, actorName: req.user.name, actorRole: req.user.role,
          action, targetType, targetId, outcome: 'STARTED', details: {},
        },
        select: { id: true },
      });
      const sendJson = res.json.bind(res);
      res.json = (body) => {
        res.json = sendJson;
        const succeeded = res.statusCode >= 200 && res.statusCode < 300 && body?.success !== false;
        const result = resultKey ? body?.data?.[resultKey] : body?.data;
        const details = succeeded ? getDetails(result, resultFields, req.body, changedFields) : {};
        void prisma.adminAuditLog.update({
          where: { id: record.id },
          data: {
            targetId: targetId ?? (succeeded ? safeTargetId(result?.id) : null),
            outcome: succeeded ? 'SUCCEEDED' : 'FAILED',
            httpStatus: res.statusCode, completedAt: new Date(), details,
          },
        }).catch((error) => {
          console.error('[StaffAudit] Could not finalize audit record', record.id, error.code);
        }).finally(() => {
          if (!res.destroyed && !res.headersSent) {
            try {
              sendJson(body);
            } catch (error) {
              next(error);
            }
          }
        });
        return res;
      };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
