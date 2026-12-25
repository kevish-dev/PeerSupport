import { z } from 'zod';

// ─── Shared ──────────────────────────────────────────────────────────────────

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const VALID_DURATIONS = [15, 30, 45, 60];

const dayOfWeekSchema = z.enum([
  'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY',
]);

const endAfterStart = (w) => {
  const [startH, startM] = w.startTime.split(':').map(Number);
  const [endH, endM] = w.endTime.split(':').map(Number);
  return endH * 60 + endM > startH * 60 + startM;
};

/** A window is either a one-off (specificDate) or recurring (dayOfWeek) — never both. */
const exactlyOneRecurrenceKey = (w) => Boolean(w.specificDate) !== Boolean(w.dayOfWeek);

// ─── PUT /mentor/services ────────────────────────────────────────────────────

const serviceConfigSchema = z.object({
  serviceId: z.string().uuid('Invalid service ID'),
  price: z.number().positive('Price must be positive'),
  durationMinutes: z.number().refine((v) => VALID_DURATIONS.includes(v), {
    message: `Duration must be one of: ${VALID_DURATIONS.join(', ')}`,
  }),
  bufferMinutes: z.number().int().min(0).max(30).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const upsertMentorServicesSchema = z.object({
  services: z
    .array(serviceConfigSchema)
    .min(1, 'At least one service is required')
    .refine(
      (items) => {
        const ids = items.map((i) => i.serviceId);
        return new Set(ids).size === ids.length;
      },
      { message: 'Duplicate service IDs are not allowed' }
    ),
});

// ─── PUT /mentor/availability ────────────────────────────────────────────────

const windowSchema = z
  .object({
    specificDate: z
      .string()
      .regex(datePattern, 'Date must be YYYY-MM-DD')
      .optional(),
    dayOfWeek: dayOfWeekSchema.optional(),
    startTime: z.string().regex(timePattern, 'Start time must be HH:mm'),
    endTime: z.string().regex(timePattern, 'End time must be HH:mm'),
    timezone: z.string().optional().default('Asia/Kolkata'),
    mentorServiceIds: z
      .array(z.string().uuid())
      .min(1, 'Each window must offer at least one service'),
  })
  .refine(endAfterStart, { message: 'End time must be after start time' })
  .refine(exactlyOneRecurrenceKey, {
    message: 'Provide either a specific date or a day of week, not both',
  });

export const upsertAvailabilitySchema = z.object({
  windows: z.array(windowSchema).min(1, 'At least one availability window is required'),
});

// ─── POST/PATCH /mentor/availability/windows ───────────────────────────────

export const createAvailabilityWindowSchema = z
  .object({
    specificDate: z
      .string()
      .regex(datePattern, 'Date must be YYYY-MM-DD')
      .optional(),
    dayOfWeek: dayOfWeekSchema.optional(),
    startTime: z.string().regex(timePattern, 'Start time must be HH:mm'),
    endTime: z.string().regex(timePattern, 'End time must be HH:mm'),
    timezone: z.string().optional().default('Asia/Kolkata'),
    mentorServiceIds: z
      .array(z.string().uuid())
      .min(1, 'Each window must offer at least one service'),
  })
  .refine(endAfterStart, { message: 'End time must be after start time' })
  .refine(exactlyOneRecurrenceKey, {
    message: 'Provide either a specific date or a day of week, not both',
  });

export const updateAvailabilityWindowSchema = z
  .object({
    specificDate: z
      .string()
      .regex(datePattern, 'Date must be YYYY-MM-DD')
      .optional(),
    dayOfWeek: dayOfWeekSchema.optional(),
    startTime: z.string().regex(timePattern, 'Start time must be HH:mm'),
    endTime: z.string().regex(timePattern, 'End time must be HH:mm'),
    timezone: z.string().optional().default('Asia/Kolkata'),
    mentorServiceIds: z
      .array(z.string().uuid())
      .min(1, 'Each window must offer at least one service'),
  })
  .refine(endAfterStart, { message: 'End time must be after start time' })
  .refine((w) => !(w.specificDate && w.dayOfWeek), {
    message: 'Provide either a specific date or a day of week, not both',
  });

// ─── PUT /mentor/availability/recurring ──────────────────────────────────────

export const replaceRecurringWindowsSchema = z.object({
  windows: z
    .array(
      z
        .object({
          dayOfWeek: dayOfWeekSchema,
          startTime: z.string().regex(timePattern, 'Start time must be HH:mm'),
          endTime: z.string().regex(timePattern, 'End time must be HH:mm'),
          timezone: z.string().optional().default('Asia/Kolkata'),
          mentorServiceIds: z
            .array(z.string().uuid())
            .min(1, 'Each window must offer at least one service'),
        })
        .refine(endAfterStart, { message: 'End time must be after start time' })
    )
    .default([]),
});

// ─── POST /bookings ──────────────────────────────────────────────────────────

export const createBookingSchema = z.object({
  checkoutRequestId: z.uuid().optional(),
  mentorProfileId: z.string().uuid('Invalid mentor profile ID'),
  mentorServiceId: z.string().uuid('Invalid mentor service ID'),
  startTime: z.string().min(1, 'Start time is required'), // IST datetime string
  endTime: z.string().min(1, 'End time is required'),       // IST datetime string
  purposeOfCall: z.string().max(1000).optional(),
  notes: z.string().max(2000).optional(),
  // 3-step form fields
  menteePhone: z.string().trim().min(10, 'Please enter a valid phone number').max(24).optional(),
  menteeEmail: z.string().email('Invalid email address').optional(),
  discussionTopic: z.string().min(10, 'Please describe what you want to discuss (min 10 characters)').max(1000).optional(),
  specificQuestions: z.string().max(2000).optional(),
  /// Resumes/SOPs the mentee attached for the mentor to read beforehand
  sharedDocumentIds: z.array(z.string().uuid()).max(10).optional(),
  /// Earlier session whose feedback the mentee chose to resurface
  sharedFeedbackBookingId: z.string().uuid('Invalid booking ID').optional(),
});

// ─── PATCH /bookings/:id/reschedule ──────────────────────────────────────────

export const rescheduleBookingSchema = z.object({
  startTime: z.string().min(1, 'New start time is required'),
  endTime: z.string().min(1, 'New end time is required'),
});

// ─── PATCH /bookings/:id/cancel ──────────────────────────────────────────────

export const cancelBookingSchema = z.object({
  cancelledReason: z.string().max(500).optional(),
});

// ─── GET /mentors/:id/slots ──────────────────────────────────────────────────

export const slotsQuerySchema = z.object({
  rescheduleBookingId: z.uuid().optional(),
  serviceId: z.string().uuid('Invalid service ID'),
  date: z
    .string()
    .regex(datePattern, 'Date must be YYYY-MM-DD')
    .refine(
      (d) => !isNaN(new Date(d + 'T00:00:00Z').getTime()),
      { message: 'Invalid date' }
    ),
});

// ─── Params ──────────────────────────────────────────────────────────────────

export const mentorIdParamSchema = z.object({
  id: z.string().uuid('Invalid mentor ID'),
});

export const bookingIdParamSchema = z.object({
  id: z.string().uuid('Invalid booking ID'),
});

export const availabilityWindowIdParamSchema = z.object({
  id: z.string().uuid('Invalid availability window ID'),
});

export const availabilityDateParamSchema = z.object({
  date: z
    .string()
    .regex(datePattern, 'Date must be YYYY-MM-DD')
    .refine(
      (d) => !isNaN(new Date(d + 'T00:00:00Z').getTime()),
      { message: 'Invalid date' }
    ),
});

export const replaceDateWindowsSchema = z.object({
  windows: z
    .array(
      z
        .object({
          startTime: z.string().regex(timePattern, 'Start time must be HH:mm'),
          endTime: z.string().regex(timePattern, 'End time must be HH:mm'),
          timezone: z.string().optional().default('Asia/Kolkata'),
          mentorServiceIds: z
            .array(z.string().uuid())
            .min(1, 'Each window must offer at least one service'),
        })
        .refine(
          (w) => {
            const [startH, startM] = w.startTime.split(':').map(Number);
            const [endH, endM] = w.endTime.split(':').map(Number);
            return endH * 60 + endM > startH * 60 + startM;
          },
          { message: 'End time must be after start time' }
        )
    )
    .min(1, 'At least one availability window is required'),
});
