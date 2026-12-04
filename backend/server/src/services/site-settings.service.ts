import { Prisma, type SiteSettings } from '@prisma/client';
import { z } from 'zod';
import {
  assetUrl,
  bilingualNullable,
  bilingualOrNull,
  clean,
  emptyBilingual,
  readBilingual,
  type Bilingual,
} from '../content/common';
import { errors, type ErrorDetail } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { recordAudit, type Actor } from './audit.service';
import { releaseFiles } from './file-cleanup.service';

/**
 * The singleton site settings (FR-033, plan 5.3 / 6.2 / 6.3). One row, id fixed at 1.
 *
 * Public GET never fails on an empty table: it answers the same safe defaults the frontend's
 * SettingsContext falls back to. PUT merges what it receives onto the stored row (the mock does
 * `{ ...settings, ...data }`), so a partial body leaves the other fields alone. The rules the admin
 * form applies are repeated here (NFR-006): school name in both languages, phone and email present,
 * email well formed.
 */

export interface SettingsApi {
  schoolName: Bilingual;
  tagline: Bilingual;
  logo: string;
  address: Bilingual;
  phone: string;
  email: string;
  officeHours: Bilingual;
  mapEmbedUrl: string;
  social: { facebook?: string; youtube?: string };
}

export const DEFAULT_LOGO = '/assets/school_logo.jpg';

export const DEFAULT_SETTINGS: SettingsApi = {
  schoolName: {
    en: 'Shahabuddin Memorial School and College',
    bn: 'শাহাবুদ্দিন মেমোরিয়াল স্কুল এন্ড কলেজ',
  },
  tagline: emptyBilingual(),
  logo: DEFAULT_LOGO,
  address: emptyBilingual(),
  phone: '',
  email: '',
  officeHours: emptyBilingual(),
  mapEmbedUrl: '',
  social: {},
};

const INVALID = { invalid_type_error: 'invalid' };
const HTTP_RE = /^https?:\/\/[^\s<>"']+$/;
const HTTPS_RE = /^https:\/\/[^\s<>"']+$/;

/** '' clears the value; anything else must match `re`. */
const urlField = (re: RegExp) =>
  z
    .string(INVALID)
    .trim()
    .max(2048, 'maxLength')
    .refine((v) => v === '' || re.test(v), 'invalid')
    .optional();

const looksLikeEmail = (v: string): boolean => z.string().email().safeParse(v).success;

export const settingsSchema = z.object({
  schoolName: bilingualNullable(200),
  tagline: bilingualNullable(200),
  logo: assetUrl,
  address: bilingualNullable(500),
  phone: z.string(INVALID).transform(clean).pipe(z.string().max(20, 'maxLength')).optional(),
  email: z
    .string(INVALID)
    .transform((s) => s.trim().toLowerCase())
    .pipe(
      z
        .string()
        .max(254, 'maxLength')
        .refine((v) => v === '' || looksLikeEmail(v), 'email'),
    )
    .optional(),
  officeHours: bilingualNullable(200),
  // Goes into an <iframe src>, so https only.
  mapEmbedUrl: urlField(HTTPS_RE),
  social: z.object({ facebook: urlField(HTTP_RE), youtube: urlField(HTTP_RE) }, INVALID).optional(),
});

export type SettingsInput = z.infer<typeof settingsSchema>;

/* ---------- row <-> API ---------- */

function social(row: SiteSettings['social']): SettingsApi['social'] {
  const out: SettingsApi['social'] = {};
  if (row && typeof row === 'object' && !Array.isArray(row)) {
    const r = row as Record<string, unknown>;
    if (typeof r.facebook === 'string' && r.facebook) out.facebook = r.facebook;
    if (typeof r.youtube === 'string' && r.youtube) out.youtube = r.youtube;
  }
  return out;
}

export function toApi(row: SiteSettings | null): SettingsApi {
  if (!row) return structuredClone(DEFAULT_SETTINGS);
  return {
    schoolName: readBilingual(row.schoolName),
    tagline: readBilingual(row.tagline),
    logo: row.logo ?? DEFAULT_LOGO,
    address: readBilingual(row.address),
    phone: row.phone ?? '',
    email: row.email ?? '',
    officeHours: readBilingual(row.officeHours),
    mapEmbedUrl: row.mapEmbedUrl ?? '',
    social: social(row.social),
  };
}

export async function getSettings(): Promise<SettingsApi> {
  return toApi(await prisma.siteSettings.findUnique({ where: { id: 1 } }));
}

/* ---------- update ---------- */

function mergeSocial(
  current: SettingsApi['social'],
  incoming: SettingsInput['social'],
): SettingsApi['social'] {
  if (!incoming) return current;
  const next = { ...current };
  for (const key of ['facebook', 'youtube'] as const) {
    const value = incoming[key];
    if (value === undefined) continue;
    if (value === '') delete next[key];
    else next[key] = value;
  }
  return next;
}

/** The rules on the merged result, so a partial update cannot leave the row invalid. */
function checkMerged(state: SettingsApi): void {
  const details: ErrorDetail[] = [];
  if (!state.schoolName.en) details.push({ field: 'schoolName.en', code: 'bothLanguages' });
  if (!state.schoolName.bn) details.push({ field: 'schoolName.bn', code: 'bothLanguages' });
  const both = details.length > 0;
  if (!state.phone) details.push({ field: 'phone', code: 'required' });
  if (!state.email) details.push({ field: 'email', code: 'required' });
  if (details.length === 0) return;
  // 422 when the bilingual rule is among the failures, like a publish; 400 otherwise.
  throw both ? errors.unprocessable(details) : errors.validation(details);
}

const json = (v: unknown): Prisma.InputJsonValue => v as Prisma.InputJsonValue;

/** A fully empty {en, bn} is stored as SQL NULL. */
function nullableJson(v: Bilingual): Prisma.InputJsonValue | typeof Prisma.DbNull {
  const out = bilingualOrNull(v);
  return out === Prisma.DbNull ? Prisma.DbNull : json(out);
}

export async function updateSettings(input: SettingsInput, actor: Actor): Promise<SettingsApi> {
  const stored = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  const current = toApi(stored);

  const next: SettingsApi = {
    schoolName: input.schoolName ?? current.schoolName,
    tagline: input.tagline ?? current.tagline,
    logo: input.logo === undefined ? current.logo : (input.logo ?? DEFAULT_LOGO),
    address: input.address ?? current.address,
    phone: input.phone ?? current.phone,
    email: input.email ?? current.email,
    officeHours: input.officeHours ?? current.officeHours,
    mapEmbedUrl: input.mapEmbedUrl ?? current.mapEmbedUrl,
    social: mergeSocial(current.social, input.social),
  };
  checkMerged(next);

  const data = {
    schoolName: json(next.schoolName),
    tagline: nullableJson(next.tagline),
    logo: next.logo,
    address: nullableJson(next.address),
    phone: next.phone,
    email: next.email,
    officeHours: nullableJson(next.officeHours),
    mapEmbedUrl: next.mapEmbedUrl || null,
    social: json(next.social),
  };

  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.siteSettings.upsert({
      where: { id: 1 },
      create: { id: 1, ...data },
      update: data,
    });
    await recordAudit(tx, actor, 'UPDATE', 'SiteSettings', '1');
    return saved;
  });
  // A replaced logo is released once the change has committed.
  if (current.logo !== next.logo) await releaseFiles([current.logo]);
  return toApi(row);
}
