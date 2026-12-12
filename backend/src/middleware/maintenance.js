import { getMaintenanceStatus } from '../services/MaintenanceService.js';
import { recordExperienceMaintenance } from '../observability/userExperienceMetrics.js';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const ALLOWED_WRITES = [
  /^POST \/auth\/(login|logout|change-password|accept-invitation)$/,
  /^POST \/payments\/(verify|failure)$/,
  /^PATCH \/meetings\/[^/]+\/(join|finish|close)$/,
  /^POST \/content\/support\/tickets(?:\/[^/]+\/reply)?$/,
  /^POST \/admin\/support\/tickets\/[^/]+\/reply$/,
  /^PATCH \/admin\/support\/tickets\/[^/]+\/(status|assignee)$/,
  /^(POST|DELETE) \/admin\/maintenance(?:\/[^/]+)?$/,
  /^PUT \/admin\/notifications\/rules\/[^/]+$/,
];

export async function enforceMaintenance(req, res, next) {
  const operation = `${req.method} ${req.path.replace(/\/+$/, '').toLowerCase()}`;
  if (READ_METHODS.has(req.method) || ALLOWED_WRITES.some((pattern) => pattern.test(operation))) {
    return next();
  }
  try {
    const { active, window } = await getMaintenanceStatus();
    if (!active) return next();
    recordExperienceMaintenance(res);
    if (window.endsAt) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((window.endsAt - Date.now()) / 1000))));
    }
    return res.status(503).json({ success: false, code: 'MAINTENANCE_READ_ONLY', message: window.message });
  } catch (error) {
    return next(error);
  }
}
