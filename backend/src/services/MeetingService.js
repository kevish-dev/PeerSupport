/**
 * Meeting Service
 *
 * Generates Agora RTC tokens for video sessions.
 * Uses the booking ID as the channel name (guaranteed unique per session).
 */

import agoraToken from 'agora-token';
const { RtcTokenBuilder, RtcRole } = agoraToken;
import { prisma } from '../config/database.js';
import emailService from '../services/EmailService.js';
import attendanceService, { MINIMUM_SHARED_ATTENDANCE_MINUTES } from '../services/AttendanceService.js';
import walletService from '../services/WalletService.js';
import crypto from 'crypto';

const AGORA_APP_ID = process.env.AGORA_APP_ID;
const AGORA_APP_CERTIFICATE = process.env.AGORA_APP_CERTIFICATE;

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Convert a UUID/string userId into a 32-bit unsigned int for Agora UID.
 * Agora requires numeric UIDs when using token auth.
 */
function userIdToUid(userId) {
  const hash = crypto.createHash('md5').update(userId).digest();
  // Read first 4 bytes as unsigned 32-bit integer
  return hash.readUInt32BE(0);
}

export const MEETING_WRAP_UP_MS = 3 * 60 * 1000;
const ACTIVE_STATUSES = ['CONFIRMED', 'IN_PROGRESS'];

const getMeetingWindow = (booking) => ({
  opensAt: new Date(booking.startTime.getTime() - 5 * 60 * 1000),
  closesAt: new Date(booking.endTime.getTime() + MEETING_WRAP_UP_MS),
});

const participantRole = (booking, userId) => {
  if (!booking) throw createServiceError(404, 'Booking not found');
  if (booking.menteeId === userId) return 'mentee';
  if (booking.mentorProfile?.userId === userId) return 'mentor';
  throw createServiceError(403, 'You are not a participant of this session');
};

class MeetingService {
  async getState(userId, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { status: true, menteeId: true, mentorProfile: { select: { userId: true } } },
    });
    participantRole(booking, userId);
    return { status: booking.status };
  }

  async getStatus(userId, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        mentee: { select: { name: true, profilePicture: true } },
        mentorProfile: {
          select: { userId: true, user: { select: { name: true, profilePicture: true } } },
        },
        mentorService: { select: { title: true, durationMinutes: true } },
      },
    });

    return {
      role: participantRole(booking, userId),
      status: booking.status,
      serverTime: Date.now(),
      booking: {
        id: booking.id,
        startTime: booking.startTime,
        endTime: booking.endTime,
        ...getMeetingWindow(booking),
        serviceName: booking.mentorService?.title || 'Session',
        durationMinutes: booking.mentorService?.durationMinutes || 30,
        mentor: booking.mentorProfile?.user,
        mentee: booking.mentee,
      },
    };
  }

  assertJoinWindow(status, { opensAt, closesAt }, now) {
    if (!ACTIVE_STATUSES.includes(status)) {
      throw createServiceError(400, `Cannot join session — booking status is ${status}`);
    }
    if (now < opensAt.getTime()) {
      const minutes = Math.ceil((opensAt.getTime() - now) / 60_000);
      throw createServiceError(400, `Meeting room opens in ${minutes} minutes`);
    }
    if (now >= closesAt.getTime()) {
      throw createServiceError(400, 'Meeting window has expired');
    }
  }

  async getToken(userId, bookingId) {
    if (!AGORA_APP_ID || !AGORA_APP_CERTIFICATE) {
      throw createServiceError(500, 'Agora credentials not configured');
    }

    const room = await this.getStatus(userId, bookingId);
    const now = Date.now();
    this.assertJoinWindow(room.status, room.booking, now);

    // Agora AccessToken2 takes lifetimes in seconds. Zero means the RTC
    // privileges would not expire, so reject joins with less than a second left.
    const lifetime = Math.floor(room.booking.closesAt.getTime() / 1000) - Math.floor(now / 1000);
    if (lifetime < 1) throw createServiceError(400, 'Meeting window has expired');

    const uid = userIdToUid(userId);
    const token = RtcTokenBuilder.buildTokenWithUid(
      AGORA_APP_ID,
      AGORA_APP_CERTIFICATE,
      bookingId,
      uid,
      RtcRole.PUBLISHER,
      lifetime,
      lifetime,
    );

    return { ...room, appId: AGORA_APP_ID, channel: bookingId, uid, token };
  }

  async joinMeeting(userId, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        status: true, startTime: true, endTime: true, menteeId: true,
        mentorProfile: { select: { userId: true } },
      },
    });
    const role = participantRole(booking, userId);
    this.assertJoinWindow(booking.status, getMeetingWindow(booking), Date.now());
    const attendance = await attendanceService.recordJoin(bookingId, userId, role === 'mentor' ? 'MENTOR' : 'MENTEE');
    if (!attendance) throw createServiceError(503, 'Could not record meeting attendance. Please reconnect.');
    if (attendance.mentorJoinedAt && attendance.menteeJoinedAt) {
      await prisma.booking.updateMany({
        where: { id: bookingId, endTime: booking.endTime, status: 'CONFIRMED' },
        data: { status: 'IN_PROGRESS' },
      });
    }
  }

  async completeBooking(booking, mentorFinishedAt) {
    const completed = await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: booking.id, endTime: booking.endTime, status: { in: ACTIVE_STATUSES } },
        data: { status: 'COMPLETED' },
      });
      if (updated.count && mentorFinishedAt) {
        await tx.sessionAttendance.updateMany({
          where: { bookingId: booking.id },
          data: { mentorFinishedAt },
        });
      }
      return Boolean(updated.count);
    });
    if (completed) await walletService.releaseEarningsForCompletedBooking(booking.id);
    return completed;
  }

  async completeExpiredBooking(booking) {
    const { closesAt } = getMeetingWindow(booking);
    if (!attendanceService.hasMinimumSharedAttendance(
      booking.attendance, MINIMUM_SHARED_ATTENDANCE_MINUTES, closesAt.getTime(),
    )) return false;

    return this.completeBooking(booking);
  }

  async completeExpiredSessions() {
    const cutoff = new Date(Date.now() - MEETING_WRAP_UP_MS);
    const latestJoinOffset = MEETING_WRAP_UP_MS - MINIMUM_SHARED_ATTENDANCE_MINUTES * 60_000;
    const sessions = await prisma.$queryRaw`
      SELECT booking.id, booking."endTime"
      FROM "Booking" AS booking
      JOIN "SessionAttendance" AS attendance ON attendance."bookingId" = booking.id
      WHERE booking.status IN ('CONFIRMED', 'IN_PROGRESS')
        AND booking."endTime" <= ${cutoff}
        AND attendance."mentorJoinedAt" IS NOT NULL AND attendance."menteeJoinedAt" IS NOT NULL
        AND GREATEST(attendance."mentorJoinedAt", attendance."menteeJoinedAt")
          <= booking."endTime" + (${latestJoinOffset}::integer * interval '1 millisecond')
      ORDER BY booking."endTime", booking.id
      LIMIT 100
    `;

    for (const session of sessions) {
      await this.completeBooking(session);
    }
  }

  async closeExpiredMeeting(userId, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true, status: true, startTime: true, endTime: true, menteeId: true,
        mentorProfile: { select: { userId: true } },
        attendance: true,
      },
    });
    participantRole(booking, userId);

    if (booking.status === 'COMPLETED') {
      return { completed: true, message: 'Session is already completed' };
    }
    if (Date.now() < getMeetingWindow(booking).closesAt.getTime()) {
      throw createServiceError(409, 'The meeting window is still open');
    }

    const completed = ACTIVE_STATUSES.includes(booking.status) && await this.completeExpiredBooking(booking);
    const current = completed ? { status: 'COMPLETED' } : await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { status: true },
    });
    return current?.status === 'COMPLETED'
      ? { completed: true, message: 'The session ended after the three-minute wrap-up.' }
      : { completed: false, message: 'The meeting window closed. Check your sessions for the booking status.' };
  }

  /** Complete the booking on the mentor's confirmation. */
  async finishMeeting(userId, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        mentorProfile: {
          select: { userId: true, user: { select: { name: true, email: true } } },
        },
        attendance: true,
        mentee: { select: { name: true, email: true } },
        mentorService: { select: { title: true } },
      },
    });

    if (participantRole(booking, userId) !== 'mentor') {
      throw createServiceError(403, 'Only the mentor can finish this session');
    }
    if (booking.status === 'COMPLETED') {
      return { completed: true, message: 'Session is already completed' };
    }
    if (!ACTIVE_STATUSES.includes(booking.status)) {
      throw createServiceError(409, `Cannot finish session — booking status is ${booking.status}`);
    }

    const now = Date.now();
    if (now < booking.startTime.getTime()) {
      throw createServiceError(400, 'A session cannot be completed before its scheduled start time');
    }
    const { closesAt } = getMeetingWindow(booking);
    if (!attendanceService.hasMinimumSharedAttendance(
      booking.attendance, MINIMUM_SHARED_ATTENDANCE_MINUTES, Math.min(now, closesAt.getTime()),
    )) {
      throw createServiceError(400, `Both participants must attend for at least ${MINIMUM_SHARED_ATTENDANCE_MINUTES} minutes before completion.`);
    }

    if (!(await this.completeBooking(booking, new Date(now)))) {
      const current = await prisma.booking.findUnique({ where: { id: bookingId }, select: { status: true } });
      if (current?.status === 'COMPLETED') {
        return { completed: true, message: 'Session is already completed' };
      }
      throw createServiceError(409, 'The booking changed. Check your sessions for the latest status.');
    }

    await attendanceService.recordLeave(bookingId, userId);

    const menteeEmail = booking.mentee?.email;
    const mentorEmail = booking.mentorProfile?.user?.email;
    if (menteeEmail || mentorEmail) {
      void emailService.sendSessionCompletedEmails({
        menteeEmail,
        menteeName: booking.mentee?.name || 'Mentee',
        mentorEmail,
        mentorName: booking.mentorProfile?.user?.name || 'Mentor',
        serviceName: booking.mentorService?.title || 'Mentoring Session',
        startTime: booking.startTime,
        bookingId: booking.id,
      }).catch((error) => console.error('[MeetingService] completion email failed:', error.message));
    }

    return { completed: true, message: 'You ended the session for both participants.' };
  }
}

export default new MeetingService();
