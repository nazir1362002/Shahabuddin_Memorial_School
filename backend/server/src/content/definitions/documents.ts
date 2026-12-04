import { z } from 'zod';
import {
  bilingualNullable,
  dateField,
  fileField,
  fromDbDate,
  intLike,
  publicFile,
  readBilingual,
  statusField,
  storeFile,
  toDbDate,
  type FileRef,
} from '../common';
import { errors, type ErrorDetail } from '../../lib/errors';
import { urlOfFile } from '../../services/file-cleanup.service';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

/** Result documents (module `results`) and downloadable resources (module `downloads`). */
export const DOCUMENT_KINDS = ['result', 'resource'] as const;
export const EXAMS = ['half-yearly', 'annual', 'model-test'] as const;
export const RESOURCE_CATEGORIES = ['syllabus', 'routine', 'calendar', 'form', 'other'] as const;

const invalid = { errorMap: () => ({ message: 'invalid' }) };
const missing = (v: unknown): boolean =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

const def: ContentDef = {
  entityType: 'Document',
  fileUrls: (r: Row) => [urlOfFile(r.file)],
  table: 'documents',
  searchColumns: ["title->>'en'", "title->>'bn'"],
  hasStatus: true,
  model: (c) => c.schoolDocument as unknown as Delegate,
  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  schema: z.object({
    kind: z.enum(DOCUMENT_KINDS, invalid).optional(),
    title: bilingualNullable(200),
    year: intLike(1990, 2100), // the frontend's select sends a string such as "2026"
    exam: z.enum(EXAMS, invalid).optional(),
    classId: z.string({ invalid_type_error: 'invalid' }).uuid('invalid').optional(),
    category: z.enum(RESOURCE_CATEGORIES, invalid).optional(),
    file: fileField,
    date: dateField,
    status: statusField,
  }),
  requiredFields: ['kind', 'date', 'file'],
  requiredBilingual: ['title'],

  filters: {
    shape: {
      kind: z.enum(DOCUMENT_KINDS, invalid).optional(),
      year: z.coerce.number().int().min(1990).max(2100).optional(),
      exam: z.enum(EXAMS, invalid).optional(),
      classId: z.string().uuid('invalid').optional(),
      category: z.enum(RESOURCE_CATEGORIES, invalid).optional(),
    },
    where: (f) => ({
      ...(f.kind ? { kind: f.kind } : {}),
      ...(f.year ? { year: f.year } : {}),
      ...(f.exam ? { exam: f.exam } : {}),
      ...(f.classId ? { classId: f.classId } : {}),
      ...(f.category ? { category: f.category } : {}),
    }),
  },

  // What each kind must carry (the database CHECK says the same: plan 5.3, group 7).
  validate(state) {
    const details: ErrorDetail[] = [];
    const need = state.kind === 'result' ? ['year', 'exam', 'classId'] : ['category'];
    for (const field of need) if (missing(state[field])) details.push({ field, code: 'required' });
    if (details.length > 0) throw errors.validation(details);
  },

  async checkRefs(tx, input, existing) {
    if (existing && input.kind !== undefined && input.kind !== existing.kind)
      throw errors.validation([{ field: 'kind', code: 'invalid' }]); // a result cannot become a download
    if (typeof input.classId === 'string') {
      const found = await tx.schoolClass.findUnique({ where: { id: input.classId } });
      if (!found) throw errors.validation([{ field: 'classId', code: 'invalid' }]);
    }
  },

  toApi(r: Row) {
    const common = {
      id: r.id,
      kind: r.kind,
      title: readBilingual(r.title as never),
      file: publicFile(r.file as never),
      date: fromDbDate(r.date),
      status: r.status,
    };
    // Same shapes as the mock: a result has year/exam/classId, a download has a category.
    return r.kind === 'result'
      ? { ...common, year: String(r.year), exam: r.exam, classId: r.classId }
      : { ...common, category: r.category };
  },

  toDb(input, existing) {
    const data: Record<string, unknown> = {};
    const kind = (input.kind ?? existing?.kind) as string;
    if (input.kind !== undefined) data.kind = input.kind;
    if (input.title !== undefined) data.title = input.title;
    if (input.date !== undefined) data.date = toDbDate(input.date as string);
    if (input.file !== undefined)
      data.file = storeFile(input.file as FileRef | null, existing?.file as never);
    if (kind === 'result') {
      for (const key of ['year', 'exam', 'classId'] as const)
        if (input[key] !== undefined) data[key] = input[key];
      data.category = null;
    } else {
      if (input.category !== undefined) data.category = input.category;
      data.year = null;
      data.exam = null;
      data.classId = null;
    }
    return data;
  },
};

export const documentsEngine = createContentEngine(def);
