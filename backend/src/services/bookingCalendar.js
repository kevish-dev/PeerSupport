import { emitSlotUpdate } from '../config/socket.js';
import { utcToIst } from '../utils/timezoneUtils.js';
import emailService from './EmailService.js';

export const bookingParticipants = {
  mentee: { select: { name: true, email: true } },
  mentorProfile: { select: { userId: true, user: { select: { name: true, email: true } } } },
  mentorService: { select: { title: true } },
};

export async function getCalendarRevision(tx, booking) {
  if (!booking.parentBookingId) return { inviteBookingId: booking.id, sequence: 1 };
  const history = await tx.$queryRaw`
    WITH RECURSIVE history AS (
      SELECT id, "parentBookingId", "createdAt", 0 AS depth FROM "Booking" WHERE id = ${booking.id}
      UNION ALL
      SELECT parent.id, parent."parentBookingId", parent."createdAt", history.depth + 1
      FROM "Booking" parent JOIN history ON parent.id = history."parentBookingId"
    )
    SELECT id, "createdAt", depth FROM history ORDER BY depth
  `;
  // Old unpaid bookings could be moved before their first confirmation invite.
  const paidAt = booking.payment?.paidAt;
  const original = (paidAt && history.find(({ createdAt }) => createdAt <= paidAt)) || history.at(-1);
  return { inviteBookingId: original.id, sequence: original.depth + 1 };
}

export function notifyBookingSlot(booking, action) {
  emitSlotUpdate(booking.mentorProfileId, {
    startTime: utcToIst(booking.startTime), endTime: utcToIst(booking.endTime),
    serviceId: booking.mentorServiceId, action,
  });
}

export async function queueCancellationEmail(tx, booking, cancelledByRole, cancelledReason) {
  const hasInvite = ['CONFIRMED', 'RESCHEDULE_REQUESTED', 'IN_PROGRESS'].includes(booking.status);
  await emailService.sendBookingCancelledEmails({
    ...(hasInvite && await getCalendarRevision(tx, booking)),
    hasInvite,
    bookingId: booking.id,
    menteeEmail: booking.menteeEmail || booking.mentee?.email,
    menteeName: booking.mentee?.name,
    mentorEmail: booking.mentorProfile?.user?.email,
    mentorName: booking.mentorProfile?.user?.name,
    serviceName: booking.mentorService?.title,
    startTime: booking.startTime,
    endTime: booking.endTime,
    cancelledByRole,
    cancelledReason,
  }, tx);
}
