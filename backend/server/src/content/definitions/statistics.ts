import { z } from 'zod';
import {
  bilingualNullable,
  clean,
  duplicate,
  intLike,
  readBilingual,
  statusField,
} from '../common';
import { errors, type ErrorDetail } from '../../lib/errors';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

const UNION_INVALID = { errorMap: () => ({ message: 'invalid' }) };

/* ---------- achievements (the home-page statistics strip) ---------- */

const suffixField = z
  .union([z.string({ invalid_type_error: 'invalid' }).max(8, 'maxLength'), z.null()], UNION_INVALID)
  .transform((v) => (v === null ? null : clean(v) || null))
  .optional();

const achievementDef: ContentDef = {
  entityType: 'SchoolAchievement',
  table: 'achievements',
  searchColumns: ["title->>'en'", "title->>'bn'"],
  hasStatus: true,
  model: (c) => c.achievement as unknown as Delegate,
  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  schema: z.object({
    title: bilingualNullable(100),
    value: intLike(0, 1_000_000_000),
    suffix: suffixField,
    icon: z
      .enum(['users', 'check-circle', 'graduation-cap', 'trophy', 'user-round', 'award'], {
        errorMap: () => ({ message: 'invalid' }),
      })
      .optional(),
    sortOrder: intLike(1, 999),
    status: statusField,
  }),
  requiredFields: ['value', 'icon', 'sortOrder'],
  requiredBilingual: ['title'],

  toApi: (r: Row) => ({
    id: r.id,
    title: readBilingual(r.title as never),
    value: r.value,
    suffix: r.suffix ?? '',
    icon: r.icon,
    sortOrder: r.sortOrder,
    status: r.status,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    for (const key of ['title', 'value', 'suffix', 'icon', 'sortOrder'] as const) {
      if (input[key] !== undefined) data[key] = input[key];
    }
    return data;
  },
};

/* ---------- academic performance (SSC / HSC results by year) ---------- */

const count = intLike(0, 100000);

const performanceDef: ContentDef = {
  entityType: 'AcademicPerformance',
  table: 'academic_performance',
  searchColumns: ['"year"::text', 'exam'],
  hasStatus: true,
  model: (c) => c.academicPerformance as unknown as Delegate,
  orderBy: [{ year: 'asc' }, { exam: 'asc' }],
  schema: z.object({
    year: intLike(1990, 2100),
    exam: z.enum(['SSC', 'HSC'], { errorMap: () => ({ message: 'invalid' }) }).optional(),
    totalStudents: count,
    passedStudents: count,
    gpa5Students: count,
    status: statusField,
  }),
  requiredFields: ['year', 'exam', 'totalStudents', 'passedStudents', 'gpa5Students'],
  requiredBilingual: [],

  filters: {
    shape: {
      year: z.coerce.number().int().min(1990).max(2100).optional(),
      exam: z.enum(['SSC', 'HSC'], { errorMap: () => ({ message: 'invalid' }) }).optional(),
    },
    where: (f) => ({
      ...(f.year ? { year: f.year } : {}),
      ...(f.exam ? { exam: f.exam } : {}),
    }),
  },

  // The database CHECKs say the same; this gives a field error instead of a constraint failure.
  validate(state) {
    const total = Number(state.totalStudents);
    const details: ErrorDetail[] = [];
    if (Number(state.passedStudents) > total)
      details.push({ field: 'passedStudents', code: 'exceedsTotal' });
    if (Number(state.gpa5Students) > total)
      details.push({ field: 'gpa5Students', code: 'exceedsTotal' });
    if (details.length > 0) throw errors.validation(details);
  },

  // One record per exam and year.
  async checkRefs(tx, input, existing) {
    if (input.year === undefined && input.exam === undefined) return;
    const year = (input.year as number | undefined) ?? (existing?.year as number | undefined);
    const exam = (input.exam as string | undefined) ?? (existing?.exam as string | undefined);
    const clash = await tx.academicPerformance.findFirst({
      where: { year, exam, ...(existing ? { NOT: { id: existing.id } } : {}) },
    });
    if (clash) throw duplicate(['year', 'exam'], 'A record for this exam and year already exists.');
  },

  toApi: (r: Row) => ({
    id: r.id,
    year: r.year,
    exam: r.exam,
    totalStudents: r.totalStudents,
    passedStudents: r.passedStudents,
    gpa5Students: r.gpa5Students,
    status: r.status,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    for (const key of [
      'year',
      'exam',
      'totalStudents',
      'passedStudents',
      'gpa5Students',
    ] as const) {
      if (input[key] !== undefined) data[key] = input[key];
    }
    return data;
  },
};

export const achievementsEngine = createContentEngine(achievementDef);
export const performanceEngine = createContentEngine(performanceDef);
