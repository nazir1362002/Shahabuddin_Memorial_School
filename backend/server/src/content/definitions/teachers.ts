import { z } from 'zod';
import {
  assetUrl,
  bilingualNullable,
  bilingualOrNull,
  readBilingual,
  statusField,
  type Bilingual,
} from '../common';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

const schema = z.object({
  name: bilingualNullable(200),
  designation: bilingualNullable(200),
  bio: bilingualNullable(2000),
  photo: assetUrl,
  position: z
    .enum(['headmaster', 'teacher', 'staff'], { errorMap: () => ({ message: 'invalid' }) })
    .optional(),
  // The mock also carries `type` (teacher | staff); it is derived from `position`, but older
  // payloads that only send `type` are still understood.
  type: z.enum(['teacher', 'staff'], { errorMap: () => ({ message: 'invalid' }) }).optional(),
  status: statusField,
});

// Headmaster first, then teachers, then staff; A to Z by English name inside each group.
const RANK: Record<string, number> = { headmaster: 0, teacher: 1, staff: 2 };

const def: ContentDef = {
  entityType: 'Teacher',
  fileUrls: (r: Row) => [(r.photo as string | null) ?? null],
  table: 'teachers',
  searchColumns: ["name->>'en'", "name->>'bn'", "designation->>'en'", "designation->>'bn'"],
  hasStatus: true,
  model: (c) => c.teacher as unknown as Delegate,
  orderBy: [{ createdAt: 'asc' }],
  schema,
  requiredFields: [],
  requiredBilingual: ['name', 'designation'],

  filters: {
    shape: {
      type: z.enum(['teacher', 'staff'], { errorMap: () => ({ message: 'invalid' }) }).optional(),
    },
    where: (f) =>
      f.type === 'staff'
        ? { position: 'staff' }
        : f.type === 'teacher'
          ? { position: { in: ['headmaster', 'teacher'] } }
          : {},
  },

  sort: (rows) =>
    [...rows].sort(
      (a, b) =>
        (RANK[a.position as string] ?? 9) - (RANK[b.position as string] ?? 9) ||
        readBilingual(a.name as never).en.localeCompare(readBilingual(b.name as never).en),
    ),

  toApi: (r: Row) => ({
    id: r.id,
    type: r.position === 'staff' ? 'staff' : 'teacher',
    position: r.position,
    name: readBilingual(r.name as never),
    designation: readBilingual(r.designation as never),
    bio: readBilingual(r.bio as never),
    photo: r.photo ?? null,
    status: r.status,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.designation !== undefined) data.designation = input.designation;
    if (input.bio !== undefined) data.bio = bilingualOrNull(input.bio as Bilingual);
    if (input.photo !== undefined) data.photo = input.photo;
    const position =
      (input.position as string | undefined) ??
      (input.type === 'staff' ? 'staff' : input.type === 'teacher' ? 'teacher' : undefined);
    if (position !== undefined) data.position = position;
    return data;
  },
};

export const teachersEngine = createContentEngine(def);
