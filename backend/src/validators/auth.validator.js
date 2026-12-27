import { z } from 'zod';

// Common email schema
const emailSchema = z
  .string({ required_error: 'Email is required' })
  .email('Invalid email format')
  .transform((email) => email.toLowerCase());

// Common password schema
const passwordSchema = z
  .string({ required_error: 'Password is required' })
  .min(6, 'Password must be at least 6 characters long');

// Register validation schema
export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().min(1, 'Name is required'),
  role: z.enum(['MENTEE', 'MENTOR']),
});

// Login validation schema
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ required_error: 'Password is required' }).min(6, 'Password must be at least 6 characters long'),
});

const newPasswordSchema = z.string().min(12, 'Use at least 12 characters')
  .refine(password => Buffer.byteLength(password, 'utf8') <= 72, 'Choose a password no longer than 72 bytes');

export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This reset link is invalid or has expired'),
  password: newPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'Current password is required' }).min(6, 'Current password must be at least 6 characters long'),
  newPassword: newPasswordSchema,
});

// Validate function helper
export const validateAuth = {
  register: (data) => registerSchema.parse(data),
  login: (data) => loginSchema.parse(data),
  changePassword: (data) => changePasswordSchema.parse(data),
};

export default {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  validateAuth,
};
