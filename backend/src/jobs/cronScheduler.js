import { runCashfreeWorker } from '../services/cashfree/worker.js';
import { runCloudinaryErasure } from '../services/CloudinaryErasureService.js';
import { deliverOnboardingEvents } from '../observability/posthogOnboarding.js';
import { deliverPerformanceEvents } from '../observability/posthogPerformance.js';
/**
 * Cron Scheduler
 *
 * Automates marketplace operations:
 * 1. Auto-complete sessions after the meeting wrap-up
 * 2. Auto-mark no-shows (15min grace after startTime)
 *
 * Uses simple setInterval-based scheduling (no external cron dependency).
 */

import { prisma } from '../config/database.js';
import meetingService, { MEETING_WRAP_UP_MS } from '../services/MeetingService.js';
import emailService, { sessionEmailSelect } from '../services/EmailService.js';
import notifications from '../services/NotificationService.js';
import payments from '../services/PaymentService.js';
import { sendScheduledMaintenanceNotices } from '../services/MaintenanceService.js';
import { emitSlotUpdate } from '../config/socket.js';
import { utcToIst } from '../utils/timezoneUtils.js';

const INTERVALS = {
  AUTO_COMPLETE: 15_000,             // Fallback when neither browser requests completion
  NO_SHOW_CHECK: 5 * 60 * 1000,      // Every 5 minutes
  PAYMENT_EXPIRY: 5 * 60 * 1000,     // Every 5 minutes
  REMINDERS: 10 * 60 * 1000,         // Every 10 minutes
};

/** Reminder leads, in hours before start. */
const REMINDER_LEADS = [24, 1];

const REMINDER_LOOKBACK_MS = 15 * 60_000;
const FEEDBACK_REMINDER_HOURS = [24, 72];
const HOUR_MS = 60 * 60_000;

class CronScheduler {
  constructor() {
    this._timers = [];
  }

  /**
   * Start all cron jobs.
   */
  start() {
    console.log('⏰ Starting cron scheduler...');

    this._timers.push(
      setInterval(() => this._autoCompleteSessions(), INTERVALS.AUTO_COMPLETE)
    );

    this._timers.push(
      setInterval(() => this._checkNoShows(), INTERVALS.NO_SHOW_CHECK)
    );

    this._timers.push(
      setInterval(() => this._expirePendingPayments(), INTERVALS.PAYMENT_EXPIRY)
    );

    this._timers.push(
      setInterval(() => this._sendReminders(), INTERVALS.REMINDERS)
    );

    this._timers.push(setInterval(() => this._runOperations(), 30_000));
    this._timers.push(setInterval(() => payments.reconcileRecentOrders()
      .catch((error) => console.error('[Cron] payment reconciliation error:', error.message)), 60_000));
    const reconcileCashfree = () => runCashfreeWorker()
      .catch((error) => console.error('[Cron] Cashfree reconciliation error:', error.code || error.statusCode || 'failed'));
    this._timers.push(setInterval(reconcileCashfree, 30_000));
    const eraseUploads = () => runCloudinaryErasure()
      .catch(() => console.error('[Cron] Cloudinary account cleanup failed'));
    this._timers.push(setInterval(eraseUploads, 30_000));
    this._timers.push(setInterval(deliverOnboardingEvents, 30_000));
    this._timers.push(setInterval(deliverPerformanceEvents, 10_000));
    void reconcileCashfree();
    void eraseUploads();
    void this._autoCompleteSessions();
    void this._sendReminders();
    void this._runOperations();

    console.log('⏰ Cron jobs registered: auto-complete, no-show-check, payment-expiry, reminders');
  }

  async _runOperations() {
    if (this._operationsRunning) return;
    this._operationsRunning = true;
    try {
      await sendScheduledMaintenanceNotices();
      await notifications.deliverPending();
    } catch (error) {
      console.error('[Cron] operations error:', error.message);
    } finally {
      this._operationsRunning = false;
    }
  }

  /**
   * Stop all cron jobs.
   */
  stop() {
    for (const timer of this._timers) {
      clearInterval(timer);
    }
    this._timers = [];
    console.log('⏰ Cron scheduler stopped');
  }

  async _autoCompleteSessions() {
    if (this._autoCompletionRunning) return;
    this._autoCompletionRunning = true;
    try {
      await meetingService.completeExpiredSessions();
    } catch (err) {
      console.error('[Cron] auto-complete error:', err.message);
    } finally {
      this._autoCompletionRunning = false;
    }
  }

  /**
   * Check for no-shows once the meeting window closes.
   */
  async _checkNoShows() {
    try {
      const now = Date.now();
      const cutoff = new Date(now - 15 * 60 * 1000);
      const meetingClosedBy = new Date(now - MEETING_WRAP_UP_MS);
      const pastSessions = await prisma.booking.findMany({
        where: {
          status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
          startTime: { lt: cutoff },
          endTime: { lte: meetingClosedBy },
        },
        include: { attendance: true },
      });

      let count = 0;
      for (const session of pastSessions) {
        const attendance = session.attendance;
        const mentorJoined = Boolean(attendance?.mentorJoinedAt);
        const menteeJoined = Boolean(attendance?.menteeJoinedAt);
        if (mentorJoined && menteeJoined) continue;

        // When both are absent the existing business policy treats it as a
        // mentee no-show. If only one attended, assign the no-show accurately.
        const status = menteeJoined && !mentorJoined ? 'NO_SHOW_MENTOR' : 'NO_SHOW_MENTEE';
        count += await prisma.$transaction(async (tx) => {
          const updated = await tx.booking.updateMany({
            where: {
              id: session.id,
              endTime: session.endTime,
              status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
              attendance: { is: attendance ? {
                mentorJoinedAt: attendance.mentorJoinedAt,
                menteeJoinedAt: attendance.menteeJoinedAt,
              } : null },
            },
            data: { status },
          });
          if (updated.count) {
            await tx.payment.updateMany({
              where: { bookingId: session.id, provider: 'CASHFREE', earningPendingMinor: { gt: 0 } },
              data: { needsRefundReview: true },
            });
          }
          return updated.count;
        });
      }

      if (count > 0) {
        console.log(`[Cron] Marked ${count} session(s) as no-show`);
      }
    } catch (err) {
      console.error('[Cron] no-show-check error:', err.message);
    }
  }

  async _sendReminders() {
    if (this._remindersRunning) return;
    this._remindersRunning = true;
    const now = Date.now();
    try {
      await this._sendSessionReminders(now);
      await this._sendFeedbackReminders(now);
    } finally {
      this._remindersRunning = false;
    }
  }

  async _sendSessionReminders(now) {
    try {
      for (const hoursBefore of REMINDER_LEADS) {
        const target = now + hoursBefore * HOUR_MS;
        const sessions = await prisma.booking.findMany({
          where: {
            status: 'CONFIRMED',
            startTime: { gte: new Date(target - REMINDER_LOOKBACK_MS), lte: new Date(target) },
          },
          select: sessionEmailSelect,
        });
        for (const session of sessions) await emailService.sendSessionReminders(session, hoursBefore);
      }
    } catch (error) {
      console.error('[Cron] session reminder error:', error.message);
    }
  }

  async _sendFeedbackReminders(now) {
    try {
      for (const hoursAfter of FEEDBACK_REMINDER_HOURS) {
        const due = now - hoursAfter * HOUR_MS;
        const sessions = await prisma.booking.findMany({
          where: {
            status: 'COMPLETED',
            feedback: { is: null },
            endTime: { gt: new Date(due - 24 * HOUR_MS), lte: new Date(due) },
          },
          select: sessionEmailSelect,
        });
        for (const session of sessions) await emailService.sendFeedbackReminder(session, hoursAfter);
      }
    } catch (error) {
      console.error('[Cron] feedback reminder error:', error.message);
    }
  }

  /** Release abandoned checkout holds so a single unfinished payment cannot block a slot indefinitely. */
  async _expirePendingPayments() {
    try {
      const cutoff = new Date(Date.now() - 15 * 60 * 1000);
      const stale = await prisma.booking.findMany({
        where: {
          status: 'PAYMENT_PENDING',
          createdAt: { lt: cutoff },
          payment: { provider: 'RAZORPAY', paymentStatus: 'PENDING' },
        },
        select: { id: true, mentorProfileId: true, mentorServiceId: true, startTime: true, endTime: true, payment: { select: { id: true, razorpayOrderId: true } } },
      });

      for (const booking of stale) {
        if (booking.payment.razorpayOrderId) {
          try {
            await payments.reconcileOrder(booking.payment.razorpayOrderId);
          } catch (error) {
            console.error('[Cron] checkout expiry deferred until provider check succeeds:', error.message);
            continue;
          }
        }
        const updated = await prisma.$transaction(async (tx) => {
          const bookingResult = await tx.booking.updateMany({
            where: { id: booking.id, status: 'PAYMENT_PENDING' },
            data: { status: 'CANCELLED_BY_MENTEE' },
          });
          if (!bookingResult.count) return false;
          const paymentResult = await tx.payment.updateMany({
            where: { id: booking.payment.id, paymentStatus: 'PENDING' },
            data: { paymentStatus: 'FAILED' },
          });
          if (!paymentResult.count) throw new Error('Payment was processed while expiring checkout');
          return true;
        }, { isolationLevel: 'Serializable' });

        if (updated) {
          emitSlotUpdate(booking.mentorProfileId, {
            startTime: utcToIst(booking.startTime),
            endTime: utcToIst(booking.endTime),
            serviceId: booking.mentorServiceId,
            action: 'released',
          });
        }
      }
    } catch (err) {
      console.error('[Cron] payment expiry error:', err.message);
    }
  }
}

export default new CronScheduler();
