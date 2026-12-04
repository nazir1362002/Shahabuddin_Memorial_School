import { z } from 'zod';
import {
  assetUrl,
  bilingualNullable,
  bilingualOrNull,
  dateField,
  fromDbDate,
  readBilingual,
  statusField,
  toDbDate,
  type Bilingual,
} from '../common';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

const newsSchema = z.object({
  title: bilingualNullable(200),
  summary: bilingualNullable(1000),
  body: bilingualNullable(20000),
  image: assetUrl,
  date: dateField,
  status: statusField,
});

const eventSchema = z.object({
  title: bilingualNullable(200),
  summary: bilingualNullable(1000),
  body: bilingualNullable(20000),
  image: assetUrl,
  eventDate: dateField,
  location: bilingualNullable(200),
  status: statusField,
});

/** Columns both tables share. */
function commonToDb(input: Record<string, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.summary !== undefined) data.summary = bilingualOrNull(input.summary as Bilingual);
  if (input.body !== undefined) data.body = bilingualOrNull(input.body as Bilingual);
  if (input.image !== undefined) data.image = input.image;
  return data;
}

const newsDef: ContentDef = {
  entityType: 'News',
  fileUrls: (r: Row) => [(r.image as string | null) ?? null],
  table: 'news',
  searchColumns: [
    "title->>'en'",
    "title->>'bn'",
    "summary->>'en'",
    "summary->>'bn'",
    "body->>'en'",
    "body->>'bn'",
  ],
  hasStatus: true,
  model: (c) => c.news as unknown as Delegate,
  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  schema: newsSchema,
  requiredFields: ['date'],
  requiredBilingual: ['title'],

  toApi: (r: Row) => ({
    id: r.id,
    title: readBilingual(r.title as never),
    summary: readBilingual(r.summary as never),
    body: readBilingual(r.body as never),
    image: r.image ?? null,
    date: fromDbDate(r.date),
    status: r.status,
  }),

  toDb(input) {
    const data = commonToDb(input);
    if (input.date !== undefined) data.date = toDbDate(input.date as string);
    return data;
  },
};

const eventDef: ContentDef = {
  entityType: 'Event',
  fileUrls: (r: Row) => [(r.image as string | null) ?? null],
  table: 'events',
  searchColumns: [
    "title->>'en'",
    "title->>'bn'",
    "summary->>'en'",
    "summary->>'bn'",
    "body->>'en'",
    "body->>'bn'",
    "location->>'en'",
    "location->>'bn'",
  ],
  hasStatus: true,
  model: (c) => c.event as unknown as Delegate,
  orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
  schema: eventSchema,
  requiredFields: ['eventDate'],
  requiredBilingual: ['title'],

  toApi: (r: Row) => ({
    id: r.id,
    title: readBilingual(r.title as never),
    summary: readBilingual(r.summary as never),
    body: readBilingual(r.body as never),
    image: r.image ?? null,
    eventDate: fromDbDate(r.eventDate),
    location: readBilingual(r.location as never),
    status: r.status,
  }),

  toDb(input) {
    const data = commonToDb(input);
    if (input.eventDate !== undefined) data.eventDate = toDbDate(input.eventDate as string);
    if (input.location !== undefined) data.location = bilingualOrNull(input.location as Bilingual);
    return data;
  },
};

export const newsEngine = createContentEngine(newsDef);
export const eventsEngine = createContentEngine(eventDef);
