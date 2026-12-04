import { z } from 'zod';
import { MIN_PASSWORD_LENGTH } from './password';
import { errors } from './errors';

/**
 * Shared Zod building blocks. Error messages ARE the field codes the frontend already knows
 * (required, email, ...); the error handler passes them through as `details[].code`.
 */
const REQUIRED = { required_error: 'required', invalid_type_error: 'required' };

/** Trimmed text with < and > removed (NFR-006, same transform as the frontend's sanitize()). */
export const text = (max: number) =>
  z
    .string(REQUIRED)
    .transform((s) => s.replace(/[<>]/g, '').trim())
    .pipe(z.string().min(1, 'required').max(max, 'maxLength'));

export const emailField = z
  .string(REQUIRED)
  .transform((s) => s.trim().toLowerCase())
  .pipe(z.string().min(1, 'required').max(254, 'maxLength').email('email'));

/** Passwords are never trimmed or sanitised. 72 is bcrypt's byte limit. */
export const newPassword = z
  .string(REQUIRED)
  .min(MIN_PASSWORD_LENGTH, 'passwordTooShort')
  .max(72, 'maxLength');

export const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(100),
};

const UUID = z.string().uuid();

/** A malformed id can never match a row: answer 404 instead of letting the database fail. */
export function parseId(value: unknown): string {
  const parsed = UUID.safeParse(value);
  if (!parsed.success) throw errors.notFound();
  return parsed.data;
}
