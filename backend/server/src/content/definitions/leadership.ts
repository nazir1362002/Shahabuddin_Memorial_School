import { z } from 'zod';
import { assetUrl, bilingualNullable, intLike, readBilingual, statusField } from '../common';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

const schema = z.object({
  name: bilingualNullable(200),
  designation: bilingualNullable(200),
  message: bilingualNullable(20000),
  photo: assetUrl,
  // The frontend's selects send these as strings ("1".."4", "1".."10"); numbers are accepted too.
  hierarchyLevel: intLike(1, 4),
  displayOrder: intLike(1, 10),
  status: statusField,
});

const def: ContentDef = {
  entityType: 'LeadershipMember',
  fileUrls: (r: Row) => [(r.photo as string | null) ?? null],
  table: 'leadership_members',
  searchColumns: ["name->>'en'", "name->>'bn'", "designation->>'en'", "designation->>'bn'"],
  hasStatus: true,
  model: (c) => c.leadershipMember as unknown as Delegate,
  orderBy: [{ hierarchyLevel: 'asc' }, { displayOrder: 'asc' }, { createdAt: 'asc' }],
  schema,
  requiredFields: ['photo', 'hierarchyLevel', 'displayOrder'],
  requiredBilingual: ['name', 'designation', 'message'],

  toApi: (r: Row) => ({
    id: r.id,
    name: readBilingual(r.name as never),
    designation: readBilingual(r.designation as never),
    message: readBilingual(r.message as never),
    photo: r.photo ?? null,
    hierarchyLevel: String(r.hierarchyLevel), // the frontend's selects use strings
    displayOrder: String(r.displayOrder),
    status: r.status,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    for (const key of [
      'name',
      'designation',
      'message',
      'photo',
      'hierarchyLevel',
      'displayOrder',
    ] as const) {
      if (input[key] !== undefined) data[key] = input[key];
    }
    return data;
  },
};

export const leadershipEngine = createContentEngine(def);
