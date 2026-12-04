import { z } from 'zod';
import { bilingualNullable, bilingualOrNull, intLike, readBilingual, statusField } from '../common';
import { errors } from '../../lib/errors';
import { createContentEngine, inUse, type ContentDef, type Delegate, type Row } from '../engine';

const byEnglishName = (rows: Row[]): Row[] =>
  [...rows].sort((a, b) =>
    readBilingual(a.name as never).en.localeCompare(readBilingual(b.name as never).en),
  );

const sectionIdField = z.string({ invalid_type_error: 'invalid' }).uuid('invalid').optional();

/** The section a class or subject belongs to must exist. */
async function sectionExists(
  tx: Parameters<NonNullable<ContentDef['checkRefs']>>[0],
  input: Record<string, unknown>,
): Promise<void> {
  if (typeof input.sectionId !== 'string') return;
  const found = await tx.academicSection.findUnique({ where: { id: input.sectionId } });
  if (!found) throw errors.validation([{ field: 'sectionId', code: 'invalid' }]);
}

const sectionFilter = {
  shape: { sectionId: z.string().uuid('invalid').optional() },
  where: (f: Record<string, unknown>) => (f.sectionId ? { sectionId: f.sectionId } : {}),
};

/* ---------- sections (draft / publish) ---------- */

const sectionDef: ContentDef = {
  entityType: 'AcademicSection',
  table: 'academic_sections',
  searchColumns: ["name->>'en'", "name->>'bn'", "description->>'en'", "description->>'bn'"],
  hasStatus: true,
  model: (c) => c.academicSection as unknown as Delegate,
  orderBy: [{ createdAt: 'asc' }],
  schema: z.object({
    name: bilingualNullable(200),
    description: bilingualNullable(2000),
    status: statusField,
  }),
  requiredFields: [],
  requiredBilingual: ['name'],
  sort: byEnglishName, // no order column: A to Z by English name keeps the list stable

  toApi: (r: Row) => ({
    id: r.id,
    name: readBilingual(r.name as never),
    description: readBilingual(r.description as never),
    status: r.status,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined)
      data.description = bilingualOrNull(input.description as { en: string; bn: string });
    return data;
  },
};

/* ---------- classes (no status: always public, so both languages are always required) ---------- */

const classDef: ContentDef = {
  entityType: 'Class',
  async checkDelete(tx, id) {
    if ((await tx.schoolDocument.count({ where: { classId: id } })) > 0) throw inUse();
  },
  table: 'classes',
  searchColumns: ["name->>'en'", "name->>'bn'"],
  hasStatus: false,
  model: (c) => c.schoolClass as unknown as Delegate,
  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  schema: z.object({
    name: bilingualNullable(100),
    sectionId: sectionIdField,
    order: intLike(1, 10), // the API calls the column sort_order "order"
  }),
  requiredFields: ['sectionId', 'order'],
  requiredBilingual: ['name'],
  filters: sectionFilter,
  checkRefs: sectionExists,

  toApi: (r: Row) => ({
    id: r.id,
    name: readBilingual(r.name as never),
    sectionId: r.sectionId,
    order: r.sortOrder,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.sectionId !== undefined) data.sectionId = input.sectionId;
    if (input.order !== undefined) data.sortOrder = input.order;
    return data;
  },
};

/* ---------- subjects ---------- */

const subjectDef: ContentDef = {
  entityType: 'Subject',
  table: 'subjects',
  searchColumns: ["name->>'en'", "name->>'bn'"],
  hasStatus: false,
  model: (c) => c.subject as unknown as Delegate,
  orderBy: [{ createdAt: 'asc' }],
  schema: z.object({ name: bilingualNullable(100), sectionId: sectionIdField }),
  requiredFields: ['sectionId'],
  requiredBilingual: ['name'],
  filters: sectionFilter,
  checkRefs: sectionExists,
  sort: byEnglishName,

  toApi: (r: Row) => ({
    id: r.id,
    name: readBilingual(r.name as never),
    sectionId: r.sectionId,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.sectionId !== undefined) data.sectionId = input.sectionId;
    return data;
  },
};

export const sectionsEngine = createContentEngine(sectionDef);
export const classesEngine = createContentEngine(classDef);
export const subjectsEngine = createContentEngine(subjectDef);
