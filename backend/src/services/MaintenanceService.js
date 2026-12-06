import { prisma } from '../config/database.js';
import notifications from './NotificationService.js';
import { recordStaffAudit } from './StaffAuditService.js';

import { operationError } from '../utils/operationError.js';

const openWindows = (now) => ({
  stoppedAt: null,
  OR: [{ endsAt: null }, { endsAt: { gt: now } }],
});

export const getMaintenanceStatus = async (db = prisma) => {
  const now = new Date();
  const window = await db.maintenanceWindow.findFirst({
    where: openWindows(now),
    orderBy: { startsAt: 'asc' },
    select: { id: true, startsAt: true, endsAt: true, message: true },
  });
  return { active: Boolean(window && window.startsAt <= now), window };
};

export async function assertCheckoutAvailable() {
  const { active, window } = await getMaintenanceStatus();
  if (active) throw operationError(503, window.message);
}

const queueNotice = (db, event, label, window) => notifications.enqueue(event, {
  alert: {
    subject: `PeerSupport · ${label}`,
    text: [
      window.message,
      `Starts at ${window.startsAt.toISOString()}`,
      window.endsAt && `Estimated end ${window.endsAt.toISOString()}`,
    ].filter(Boolean).join('\n'),
  },
}, db);

const audit = (db, actorId, action, window) => recordStaffAudit(db, actorId, {
  action, targetId: window.id, targetType: 'Maintenance window',
  details: { startsAt: window.startsAt.toISOString(), endsAt: window.endsAt?.toISOString() ?? null },
});

export async function startMaintenance(actorId, { message, startsAt, endsAt }) {
  try {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const start = startsAt ? new Date(startsAt) : now;
      const end = endsAt ? new Date(endsAt) : null;
      if (startsAt && start < now) throw operationError(400, 'Schedule maintenance for a future time');
      if (end && end <= start) throw operationError(400, 'The end time must be after the start time');
      if (await tx.maintenanceWindow.findFirst({ where: openWindows(now), select: { id: true } })) {
        throw operationError(409, 'End or cancel the existing maintenance window first');
      }
      const active = start <= now;
      const window = await tx.maintenanceWindow.create({
        data: { message, startsAt: start, endsAt: end, startedNotifiedAt: active ? now : null },
      });
      await audit(tx, actorId, active ? 'MAINTENANCE_STARTED' : 'MAINTENANCE_SCHEDULED', window);
      await queueNotice(tx, active ? 'MAINTENANCE_STARTED' : 'MAINTENANCE_SCHEDULED',
        active ? 'Read-only maintenance started' : 'Read-only maintenance scheduled', window);
      return { active, window };
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error.code === 'P2034') throw operationError(409, 'Maintenance was updated concurrently. Refresh and try again.');
    throw error;
  }
}

export async function stopMaintenance(actorId, id) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const window = await tx.maintenanceWindow.findUnique({ where: { id } });
    const stopped = await tx.maintenanceWindow.updateMany({
      where: { id, ...openWindows(now) },
      data: { stoppedAt: now, endedNotifiedAt: now },
    });
    if (!stopped.count) throw operationError(409, 'This maintenance window is no longer open');
    const started = window.startsAt <= now;
    await audit(tx, actorId, started ? 'MAINTENANCE_ENDED' : 'MAINTENANCE_CANCELLED', window);
    await queueNotice(tx, 'MAINTENANCE_ENDED',
      started ? 'Read-only maintenance ended' : 'Scheduled maintenance cancelled', window);
    return { active: false, window: null };
  });
}

export async function sendScheduledMaintenanceNotices() {
  const now = new Date();
  const windows = await prisma.maintenanceWindow.findMany({
    where: {
      stoppedAt: null,
      OR: [
        { startsAt: { lte: now }, startedNotifiedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        { endsAt: { lte: now }, endedNotifiedAt: null },
      ],
    },
    take: 20,
  });

  for (const window of windows) {
    const ended = window.endsAt && window.endsAt <= now;
    const field = ended ? 'endedNotifiedAt' : 'startedNotifiedAt';
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.maintenanceWindow.updateMany({
        where: { id: window.id, stoppedAt: null, [field]: null },
        data: { [field]: now },
      });
      if (claimed.count) await queueNotice(tx, ended ? 'MAINTENANCE_ENDED' : 'MAINTENANCE_STARTED',
        ended ? 'Read-only maintenance ended' : 'Read-only maintenance started', window);
    });
  }
}
