import { z } from 'zod';
import { bilingualNullable, readBilingual } from '../common';
import { createContentEngine, inUse, type ContentDef, type Delegate, type Row } from '../engine';

// Always-public lookup (no status): both languages are required on every save.
const schema = z.object({
  id: z
    .string({ invalid_type_error: 'invalid' })
    .trim()
    .max(40, 'maxLength')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'invalid')
    .optional(),
  name: bilingualNullable(100),
});

// The public notice filter shows the categories in this order; anything new follows A to Z.
const PREFERRED = ['general', 'exam', 'admission', 'holiday', 'event'];
const rank = (id: string): number => {
  const i = PREFERRED.indexOf(id);
  return i === -1 ? PREFERRED.length : i;
};

const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');

const def: ContentDef = {
  entityType: 'NoticeCategory',
  async checkDelete(tx, id) {
    if ((await tx.notice.count({ where: { categoryId: id } })) > 0) throw inUse();
  },
  table: 'notice_categories',
  searchColumns: ["name->>'en'", "name->>'bn'"],
  hasStatus: false,
  idKind: 'slug',
  model: (c) => c.noticeCategory as unknown as Delegate,
  orderBy: [{ id: 'asc' }],
  schema,
  requiredFields: [],
  requiredBilingual: ['name'],
  sort: (rows) => [...rows].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id)),

  newId: (input) =>
    (input.id as string | undefined) ??
    (slugify((input.name as { en: string } | undefined)?.en ?? '') || undefined),

  toApi: (r: Row) => ({ id: r.id, name: readBilingual(r.name as never) }),

  toDb(input) {
    // The id is the slug the frontend filters by; it never changes after creation.
    return input.name !== undefined ? { name: input.name } : {};
  },
};

export const noticeCategoriesEngine = createContentEngine(def);
