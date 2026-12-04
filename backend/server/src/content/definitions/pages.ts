import { z } from 'zod';
import {
  bilingualNullable,
  bilingualOrNull,
  duplicate,
  readBilingual,
  statusField,
} from '../common';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

/** The six institutional pages (plan 5.3). The key decides where the text appears on the site. */
export const PAGE_SLUGS = [
  'history',
  'mission',
  'vision',
  'headteacher-message',
  'admission-info',
  'facilities',
] as const;

const def: ContentDef = {
  entityType: 'Page',
  table: 'pages',
  searchColumns: ["title->>'en'", "title->>'bn'", 'slug'],
  hasStatus: true,
  model: (c) => c.page as unknown as Delegate,
  orderBy: [{ slug: 'asc' }],
  schema: z.object({
    slug: z.enum(PAGE_SLUGS, { errorMap: () => ({ message: 'invalid' }) }).optional(),
    title: bilingualNullable(200),
    body: bilingualNullable(50000),
    author: bilingualNullable(200),
    status: statusField,
  }),
  requiredFields: ['slug'],
  requiredBilingual: ['title', 'body'],

  async checkRefs(tx, input, existing) {
    if (typeof input.slug !== 'string') return;
    const clash = await tx.page.findFirst({
      where: { slug: input.slug, ...(existing ? { NOT: { id: existing.id } } : {}) },
    });
    if (clash) throw duplicate(['slug'], 'A page with this key already exists.');
  },

  toApi: (r: Row) => ({
    id: r.id,
    slug: r.slug,
    title: readBilingual(r.title as never),
    body: readBilingual(r.body as never),
    author: readBilingual(r.author as never),
    status: r.status,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    if (input.slug !== undefined) data.slug = input.slug;
    if (input.title !== undefined) data.title = input.title;
    if (input.body !== undefined) data.body = input.body;
    if (input.author !== undefined)
      data.author = bilingualOrNull(input.author as { en: string; bn: string });
    return data;
  },
};

export const pagesEngine = createContentEngine(def);
