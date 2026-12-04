import { z } from 'zod';
import {
  bilingualNullable,
  dateField,
  fileField,
  fromDbDate,
  publicFile,
  readBilingual,
  statusField,
  storeFile,
  toDbDate,
  type FileRef,
} from '../common';
import { errors } from '../../lib/errors';
import { urlOfFile } from '../../services/file-cleanup.service';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

const schema = z.object({
  title: bilingualNullable(200),
  body: bilingualNullable(20000),
  categoryId: z
    .string({ invalid_type_error: 'invalid' })
    .trim()
    .min(1, 'required')
    .max(40, 'maxLength')
    .regex(/^[a-z0-9-]+$/, 'invalid')
    .optional(),
  date: dateField,
  attachment: fileField,
  status: statusField,
});

const def: ContentDef = {
  entityType: 'Notice',
  fileUrls: (r: Row) => [urlOfFile(r.attachment)],
  table: 'notices',
  searchColumns: ["title->>'en'", "title->>'bn'", "body->>'en'", "body->>'bn'"], // plan 6.2: title and body
  hasStatus: true,
  model: (c) => c.notice as unknown as Delegate,
  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  schema,
  requiredFields: ['categoryId', 'date'],
  requiredBilingual: ['title'], // the body is optional (frontend config)

  filters: {
    shape: { categoryId: z.string().trim().min(1).max(40).optional() },
    where: (f) => (f.categoryId ? { categoryId: f.categoryId } : {}),
  },

  async checkRefs(tx, input) {
    if (typeof input.categoryId !== 'string') return;
    const found = await tx.noticeCategory.findUnique({ where: { id: input.categoryId } });
    if (!found) throw errors.validation([{ field: 'categoryId', code: 'invalid' }]);
  },

  toApi: (r: Row) => ({
    id: r.id,
    title: readBilingual(r.title as never),
    body: readBilingual(r.body as never),
    categoryId: r.categoryId,
    date: fromDbDate(r.date),
    attachment: publicFile(r.attachment as never),
    status: r.status,
  }),

  toDb(input, existing) {
    const data: Record<string, unknown> = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.body !== undefined) data.body = input.body;
    if (input.categoryId !== undefined) data.categoryId = input.categoryId;
    if (input.date !== undefined) data.date = toDbDate(input.date as string);
    if (input.attachment !== undefined)
      data.attachment = storeFile(
        input.attachment as FileRef | null,
        existing?.attachment as never,
      );
    return data;
  },
};

export const noticesEngine = createContentEngine(def);
