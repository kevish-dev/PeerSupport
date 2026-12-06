import { prisma } from '../config/database.js';
import { STAFF_ROLES } from '../utils/staffRoles.js';
import { operationError } from '../utils/operationError.js';

export async function getStaffAuditActor(db, actorId) {
  const actor = await db.user.findUnique({ where: { id: actorId }, select: { id: true, name: true, role: true } });
  if (!actor || !STAFF_ROLES.includes(actor.role)) throw operationError(403, 'Staff access is required');
  return { actorId: actor.id, actorName: actor.name, actorRole: actor.role };
}

// Use the same transaction for the audit row when the caller owns the write.
export async function recordStaffAudit(db, actorId, { action, targetType, targetId, details = {} }) {
  return db.adminAuditLog.create({
    data: {
      ...await getStaffAuditActor(db, actorId),
      action, targetType, targetId, details, completedAt: new Date(),
    },
  });
}

export async function listStaffAudit({ search, role, outcome, from, to, page, limit }) {
  if (from && to && from >= to) throw operationError(400, 'The end date must be after the start date');
  const searchFilters = search ? [
    ...['actorName', 'actorId', 'targetType', 'targetId'].map((field) => ({
      [field]: { contains: search, mode: 'insensitive' },
    })),
    { action: { contains: search.replace(/\s+/g, '_'), mode: 'insensitive' } },
  ] : null;
  const where = {
    ...(role && { actorRole: role }),
    ...(outcome && { outcome }),
    ...(from || to ? { createdAt: { gte: from, lt: to } } : {}),
    ...(searchFilters && { OR: searchFilters }),
  };
  const [records, total] = await Promise.all([
    prisma.adminAuditLog.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit,
    }),
    prisma.adminAuditLog.count({ where }),
  ]);
  const legacyActorIds = [...new Set(records.filter((record) => !record.actorName).map((record) => record.actorId))];
  const legacyActors = legacyActorIds.length ? await prisma.user.findMany({
    where: { id: { in: legacyActorIds } }, select: { id: true, name: true },
  }) : [];
  const names = new Map(legacyActors.map(({ id, name }) => [id, name]));
  return {
    records: records.map((record) => ({ ...record, actorName: record.actorName ?? names.get(record.actorId) ?? null })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
