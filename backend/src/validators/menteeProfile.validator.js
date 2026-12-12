import { z } from 'zod';

const normalizeOptionalText = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (typeof value === 'undefined') return undefined;
    if (value === null) return null;

    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  });

const dateOfBirthSchema = z
  .coerce
  .date({
    required_error: 'Date of birth is required',
    invalid_type_error: 'Date of birth must be a valid date',
  })
  .refine((value) => value <= new Date(), 'Date of birth cannot be in the future');

const contactNumberSchema = z
  .string({ required_error: 'Contact number is required' })
  .trim()
  .min(7, 'Contact number must be at least 7 characters long')
  .max(20, 'Contact number must be at most 20 characters long')
  .refine((value) => /^[+0-9()\-\s]+$/.test(value), 'Contact number can only include digits and +()- characters');

const otherMbaTestSchema = z.preprocess(
  (value) => {
    if (!value) return undefined;
    if (typeof value === 'string') {
      try { return JSON.parse(value); } catch(e) { return undefined; }
    }
    return value;
  },
  z.object({
    testName: z.string().min(1, 'Test name is required').trim(),
    score: z.coerce.number({ invalid_type_error: 'Score must be a number' }).min(0)
  }).nullable()
).optional();

const parseExamJson = (value) => {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
};

const examNumber = z.union([z.number(), z.string().trim().min(1)]);
const percentile = examNumber.pipe(z.coerce.number().finite().min(0).max(100)).optional();

const catHistorySchema = z.preprocess(parseExamJson, z.object({
  overall: percentile,
  LRDI: percentile,
  VARC: percentile,
  Quants: percentile,
}).nullable()).optional();

const otherMbaTestsSchema = z.preprocess(parseExamJson, z.array(z.object({
  testName: z.string().trim().min(1, 'Exam name is required'),
  score: examNumber.pipe(z.coerce.number().finite().min(0)).optional(),
  percentile,
}).refine(({ score, percentile: result }) => score !== undefined || result !== undefined, {
  message: 'Enter a score or overall percentile for each exam',
  path: ['score'],
}))).optional();

const professionalExperienceSchema = z.preprocess(parseExamJson, z.array(z.object({
  company: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(120),
  sector: z.string().trim().max(120).optional(),
  duration: examNumber.pipe(z.coerce.number().finite().min(0)),
  durationUnit: z.enum(['years', 'months']),
}).refine(({ duration, durationUnit }) => (
  durationUnit === 'years' ? duration <= 60 : Number.isInteger(duration) && duration <= 720
), { message: 'Enter up to 60 years or 720 whole months', path: ['duration'] }))).optional();

const optionalResumePathSchema = z
  .union([z.string().trim(), z.null()])
  .optional()
  .refine(
    (value) => {
      if (typeof value === 'undefined' || value === null) {
        return true;
      }

      return value.startsWith('/uploads/') || /^https?:\/\//i.test(value);
    },
    'Resume must be a valid URL or uploaded file path'
  );

const optionalUrlSchema = z
  .union([z.string().trim(), z.null()])
  .optional()
  .transform((value) => {
    if (typeof value === 'undefined' || value === null) return undefined;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  });

const skillsetsSchema = z.preprocess(
  (value) => {
    if (typeof value === 'undefined' || value === null || value === '') {
      return [];
    }

    if (Array.isArray(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed.length) {
        return [];
      }

      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      } catch (_error) {
        // Fall back to comma-separated parsing.
      }

      return trimmed.split(',').map((item) => item.trim());
    }

    return value;
  },
  z.array(z.string().trim().min(1, 'Skill cannot be empty')).max(100, 'Too many skills provided')
);

const updateSkillsetsSchema = z.preprocess(
  (value) => {
    if (typeof value === 'undefined') {
      return undefined;
    }

    if (value === null || value === '') {
      return [];
    }

    if (Array.isArray(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed.length) {
        return [];
      }

      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      } catch (_error) {
        // Fall back to comma-separated parsing.
      }

      return trimmed.split(',').map((item) => item.trim());
    }

    return value;
  },
  z.array(z.string().trim().min(1, 'Skill cannot be empty')).max(100, 'Too many skills provided').optional()
);

export const createMenteeProfileSchema = z.object({
  name: z.string().min(1, 'Full name is required').trim(),
  dateOfBirth: dateOfBirthSchema,
  contactNumber: contactNumberSchema,
  education: z.preprocess(
    (value) => (typeof value === 'string' ? JSON.parse(value) : value),
    z.array(z.object({
      type: z.enum(['10th', '12th', 'Graduation', 'Post Graduation']),
      institutionName: z.string().min(1, "Institution name is required"),
      fromYear: z.coerce.number().min(1900).max(new Date().getFullYear()),
      toYear: z.coerce.number().min(1900).max(new Date().getFullYear() + 10),
      score: z.coerce.number().min(0).max(100),
    }))
  ).default([]),
  otherMbaTest: otherMbaTestSchema,
  otherMbaTests: otherMbaTestsSchema,
  workExperience: normalizeOptionalText,
  professionalExperience: professionalExperienceSchema,
  certifications: normalizeOptionalText,
  catHistory: catHistorySchema,
  resumeUrl: optionalResumePathSchema,
  profilePhotoUrl: optionalUrlSchema,
});

export const updateMenteeProfileSchema = z.object({
  name: z.string().min(1, 'Full name is required').trim().optional(),
  dateOfBirth: dateOfBirthSchema.optional(),
  contactNumber: contactNumberSchema.optional(),
  education: z.preprocess(
    (value) => (typeof value === 'string' ? JSON.parse(value) : value),
    z.array(z.object({
      type: z.enum(['10th', '12th', 'Graduation', 'Post Graduation']),
      institutionName: z.string().min(1, "Institution name is required"),
      fromYear: z.coerce.number().min(1900).max(new Date().getFullYear()),
      toYear: z.coerce.number().min(1900).max(new Date().getFullYear() + 10),
      score: z.coerce.number().min(0).max(100),
    }))
  ).optional(),
  otherMbaTest: otherMbaTestSchema,
  otherMbaTests: otherMbaTestsSchema,
  workExperience: normalizeOptionalText,
  professionalExperience: professionalExperienceSchema,
  certifications: normalizeOptionalText,
  expectations: normalizeOptionalText,
  linkedInUrl: normalizeOptionalText,
  catHistory: catHistorySchema,
  resumeUrl: optionalResumePathSchema,
  profilePhotoUrl: optionalUrlSchema,
});

export default {
  createMenteeProfileSchema,
  updateMenteeProfileSchema,
};
