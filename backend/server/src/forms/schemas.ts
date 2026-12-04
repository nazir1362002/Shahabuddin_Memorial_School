import { z } from 'zod';
import { isBdMobile, normalizePhone } from '../lib/phone';

/**
 * Public form schemas (plan 7.3, NFR-006). The error codes are exactly the ones the frontend's
 * validators use and its i18n has messages for: required, email, phone, minLen, maxLen, so the
 * forms can show a server error under the right field with no translation layer.
 *
 * Text is cleaned like the frontend's sanitize(): control characters (a NUL byte would make
 * PostgreSQL fail) and < > are removed, then the value is trimmed.
 */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const LINE_SEPARATORS = new RegExp(
  `${String.fromCharCode(0x2028)}|${String.fromCharCode(0x2029)}`,
  'g',
);
const scrub = (s: string): string =>
  s.replace(LINE_SEPARATORS, ' ').replace(CONTROL, '').replace(/[<>]/g, '').trim();
const oneLine = (s: string): string => scrub(s.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' '));

const isEmail = (v: string): boolean => z.string().email().safeParse(v).success;

interface Bounds {
  min?: number;
  max: number;
}

/** Required text: '' -> required, too short -> minLen, too long -> maxLen (one code per field). */
const requiredText = (b: Bounds, multiline = false) =>
  z
    .string({ required_error: 'required', invalid_type_error: 'required' })
    .transform(multiline ? scrub : oneLine)
    .superRefine((v, ctx) => {
      const code = !v
        ? 'required'
        : b.min && v.length < b.min
          ? 'minLen'
          : v.length > b.max
            ? 'maxLen'
            : null;
      if (code) ctx.addIssue({ code: z.ZodIssueCode.custom, message: code });
    });

/** Optional text: missing, null or '' -> ''. */
const optionalText = (max: number, multiline = false) =>
  z
    .string({ invalid_type_error: 'invalid' })
    .nullish()
    .transform((v) => (v == null ? '' : multiline ? scrub(v) : oneLine(v)))
    .superRefine((v, ctx) => {
      if (v.length > max) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'maxLen' });
    });

const emailValue = (required: boolean) =>
  z
    .string(
      required
        ? { required_error: 'required', invalid_type_error: 'required' }
        : { invalid_type_error: 'invalid' },
    )
    .nullish()
    .transform((v) => (v == null ? '' : oneLine(v).toLowerCase()))
    .superRefine((v, ctx) => {
      const code = !v
        ? required
          ? 'required'
          : null
        : v.length > 254
          ? 'maxLen'
          : !isEmail(v)
            ? 'email'
            : null;
      if (code) ctx.addIssue({ code: z.ZodIssueCode.custom, message: code });
    });

const phoneValue = (required: boolean) =>
  z
    .string(
      required
        ? { required_error: 'required', invalid_type_error: 'required' }
        : { invalid_type_error: 'invalid' },
    )
    .nullish()
    .transform((v) => (v == null ? '' : normalizePhone(oneLine(v))))
    .superRefine((v, ctx) => {
      const code = !v ? (required ? 'required' : null) : !isBdMobile(v) ? 'phone' : null;
      if (code) ctx.addIssue({ code: z.ZodIssueCode.custom, message: code });
    });

/** Fields of the hidden honeypot input: a person never fills it, a form-filling bot usually does. */
export const HONEYPOT_FIELD = 'website';

/** FR-013: name, guardianName, phone, email, classApplied, message. */
export const admissionSchema = z.object({
  name: requiredText({ min: 2, max: 100 }),
  guardianName: requiredText({ min: 2, max: 100 }),
  phone: phoneValue(true),
  email: emailValue(false),
  classApplied: z
    .string({ required_error: 'required', invalid_type_error: 'required' })
    .transform((v) => v.trim())
    .superRefine((v, ctx) => {
      // It must name a class; whether that class exists is checked against the database.
      if (!v) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'required' });
      else if (!z.string().uuid().safeParse(v).success)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'invalid' });
    }),
  message: optionalText(1000, true),
});

/** FR-017: name, email, phone, subject, message. */
export const contactSchema = z.object({
  name: requiredText({ min: 2, max: 100 }),
  email: emailValue(true),
  phone: phoneValue(false),
  subject: requiredText({ min: 3, max: 150 }),
  message: requiredText({ min: 10, max: 1000 }, true),
});

export type AdmissionInput = z.infer<typeof admissionSchema>;
export type ContactInput = z.infer<typeof contactSchema>;

/** Status flow of the Enquiries module (FR-029). */
export const ENQUIRY_STATUSES = ['NEW', 'REVIEWED', 'CLOSED'] as const;
export const statusBody = z.object({
  status: z.enum(ENQUIRY_STATUSES, {
    errorMap: (issue) => ({
      message:
        issue.code === 'invalid_type' && issue.received === 'undefined' ? 'required' : 'invalid',
    }),
  }),
});
