import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { AppError, errors, type ErrorDetail } from '../lib/errors';
import { prisma } from '../lib/prisma';

/**
 * Building blocks shared by every content definition (notices, news, events, teachers,
 * leadership, and the later phases). Zod messages ARE the frontend's field codes, the error
 * handler passes them straight through as `details[].code`.
 */

export interface Bilingual {
  en: string;
  bn: string;
}

export const emptyBilingual = (): Bilingual => ({ en: '', bn: '' });

/** Strip < and > (NFR-006, the same transform the frontend applies) and trim. */
export const clean = (s: string): string => s.replace(/[<>]/g, '').trim();

const INVALID = { invalid_type_error: 'invalid' };
// A wrong-typed value in a "thing or null" union reports the frontend-style code, not "Invalid input".
const UNION_INVALID = { errorMap: () => ({ message: 'invalid' }) };

/**
 * A {en, bn} object. Missing or blank parts become ''. Every bilingual field is optional at the
 * schema level; whether a field is REQUIRED (and in how many languages) depends on the status,
 * so the engine decides (see checkBilingual).
 */
export const bilingual = (max: number) =>
  z
    .object(
      {
        en: z.string(INVALID).max(max, 'maxLength').optional(),
        bn: z.string(INVALID).max(max, 'maxLength').optional(),
      },
      INVALID,
    )
    .transform((v): Bilingual => ({ en: clean(v.en ?? ''), bn: clean(v.bn ?? '') }))
    .optional();

/** Same, but null is accepted and means "empty". */
export const bilingualNullable = (max: number) =>
  z
    .union([bilingual(max), z.null()], UNION_INVALID)
    .transform((v) => (v === null ? emptyBilingual() : v));

export const statusField = z
  .enum(['DRAFT', 'PUBLISHED'], { errorMap: () => ({ message: 'invalid' }) })
  .optional();

/* ---------- dates ---------- */

const isRealDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** YYYY-MM-DD, exactly what the frontend's <input type="date"> sends and the mock stores. */
export const dateField = z
  .string(INVALID)
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'invalid')
  .refine(isRealDate, 'invalid')
  .optional();

export const toDbDate = (s: string): Date => new Date(`${s}T00:00:00.000Z`);
export const fromDbDate = (d: unknown): string =>
  d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? '').slice(0, 10);

/* ---------- urls and files ---------- */

// https://..., http://..., or a root-relative path (/assets/x.jpg). Never javascript:, data:, //host.
const URL_RE = /^(?:https?:\/\/[^\s<>"']+|\/(?!\/)[^\s<>"']*)$/;

/** An image/file URL stored as a plain string. '' and null both mean "none" (stored as NULL). */
export const assetUrl = z
  .union(
    [
      z
        .string(INVALID)
        .trim()
        .max(2048, 'maxLength')
        .refine((v) => v === '' || URL_RE.test(v), 'invalid'),
      z.null(),
    ],
    UNION_INVALID,
  )
  .transform((v) => (v === null || v === '' ? null : v))
  .optional();

const MAX_FILE_BYTES = 50 * 1024 * 1024;

export interface FileRef {
  name: string;
  url: string;
  size: number;
}

/**
 * A file value {name, url, size}, or null for "no file". publicId is deliberately NOT accepted
 * from clients: it decides which Cloudinary object gets deleted, so only the server may set it.
 */
export const fileField = z
  .union(
    [
      z.object(
        {
          name: z
            .string({ required_error: 'required', invalid_type_error: 'invalid' })
            .transform(clean)
            .pipe(z.string().min(1, 'required').max(200, 'maxLength')),
          url: z
            .string({ required_error: 'required', invalid_type_error: 'invalid' })
            .trim()
            .min(1, 'required')
            .max(2048, 'maxLength')
            .refine((v) => URL_RE.test(v), 'invalid'),
          size: z
            .number({ required_error: 'required', invalid_type_error: 'invalid' })
            .int('invalid')
            .min(0, 'invalid')
            .max(MAX_FILE_BYTES, 'invalid'),
        },
        INVALID,
      ),
      z.null(),
    ],
    UNION_INVALID,
  )
  .optional();

/** The stored file object (with publicId) as the API shows it: {name, url, size}. */
export function publicFile(value: Prisma.JsonValue | null | undefined): FileRef | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const f = value as Record<string, unknown>;
  return { name: String(f.name ?? ''), url: String(f.url ?? ''), size: Number(f.size ?? 0) };
}

/** Keep the stored publicId only while the URL is unchanged. */
export function storeFile(
  incoming: FileRef | null,
  existing: Prisma.JsonValue | null | undefined,
): Prisma.InputJsonObject | typeof Prisma.DbNull {
  if (incoming === null) return Prisma.DbNull;
  const prev =
    existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : null;
  const prevRec = prev as Record<string, unknown> | null;
  const publicId =
    prevRec && prevRec.url === incoming.url && typeof prevRec.publicId === 'string'
      ? prevRec.publicId
      : undefined;
  return { ...incoming, ...(publicId ? { publicId } : {}) };
}

/* ---------- numbers ---------- */

/** An integer sent as a number or a numeric string ("3"), range-checked. */
export const intLike = (min: number, max: number) =>
  z
    .union([z.number(), z.string().trim().regex(/^\d+$/, 'invalid')], {
      errorMap: () => ({ message: 'invalid' }),
    })
    .transform((v) => Number(v))
    .refine((n) => Number.isInteger(n) && n >= min && n <= max, 'invalid')
    .optional();

/* ---------- reading stored JSON ---------- */

/** Stored {en, bn} JSON -> a complete {en, bn} object (null/garbage -> both empty). */
export function readBilingual(value: Prisma.JsonValue | null | undefined): Bilingual {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyBilingual();
  const v = value as Record<string, unknown>;
  return { en: typeof v.en === 'string' ? v.en : '', bn: typeof v.bn === 'string' ? v.bn : '' };
}

/** For nullable JSON columns: a fully empty {en, bn} is stored as SQL NULL. */
export const bilingualOrNull = (v: Bilingual): Bilingual | typeof Prisma.DbNull =>
  v.en || v.bn ? v : Prisma.DbNull;

/* ---------- the bilingual rule (plan 7.2) ---------- */

/**
 * Publishing needs BOTH languages in every required bilingual field (422, one detail per missing
 * language, code bothLanguages). A draft needs at least one language (400, code required, on the
 * `.en` path like the frontend's own validator).
 */
export function checkBilingual(
  values: Record<string, Bilingual | undefined>,
  required: readonly string[],
  publish: boolean,
): void {
  const details: ErrorDetail[] = [];
  for (const field of required) {
    const v = values[field] ?? emptyBilingual();
    if (publish) {
      if (!v.en) details.push({ field: `${field}.en`, code: 'bothLanguages' });
      if (!v.bn) details.push({ field: `${field}.bn`, code: 'bothLanguages' });
    } else if (!v.en && !v.bn) {
      details.push({ field: `${field}.en`, code: 'required' });
    }
  }
  if (details.length > 0)
    throw publish ? errors.unprocessable(details) : errors.validation(details);
}

/* ---------- list queries ---------- */

export const listBase = {
  q: z.string(INVALID).trim().max(100, 'maxLength').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(200),
};

/**
 * Ids whose text columns contain `q` (case-insensitive). `table` and `columns` are code
 * constants (never user input); `q` is bound as a parameter and its LIKE wildcards are escaped.
 */
export async function searchIds(
  table: string,
  columns: readonly string[],
  q: string,
): Promise<string[]> {
  const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const conditions = columns.map((c) => Prisma.sql`${Prisma.raw(c)} ILIKE ${pattern}`);
  const rows = await prisma.$queryRaw<Array<{ id: string }>>(
    Prisma.sql`SELECT id::text AS id FROM ${Prisma.raw(`"${table}"`)} WHERE ${Prisma.join(conditions, ' OR ')}`,
  );
  return rows.map((r) => r.id);
}

/** 409 for a value that must be unique (a page slug, a year + exam pair). */
export const duplicate = (fields: string[], message = 'This item already exists.'): AppError =>
  new AppError(
    409,
    'CONFLICT',
    message,
    fields.map((field) => ({ field, code: 'duplicate' })),
  );
