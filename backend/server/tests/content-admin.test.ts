import request from 'supertest';
import { ASSIGNABLE_MODULES } from '../src/config/modules';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';
import { truncateAll } from './helpers/db';
import { bi, makeNotice, seedCategories } from './helpers/content';

const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });
const NOT_A_ROW = '99999999-9999-4999-8999-999999999999';

let superAuth: Record<string, string>;

beforeEach(async () => {
  await truncateAll();
  await seedCategories();
  const sup = await makeAdmin({
    email: 'super@test.example',
    name: 'Super Admin',
    role: 'SUPER_ADMIN',
    modules: ['*'],
  });
  superAuth = bearer(tokenFor(sup));
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

const actionsFor = async (entityId: string): Promise<string[]> =>
  (await prisma.auditLog.findMany({ where: { entityId }, orderBy: { id: 'asc' } })).map(
    (a) => a.action,
  );

/* ------------------------------------------------------------------------------------------
 * The module matrix (plan 6.6): a Content Admin without the module gets 403 on every route.
 * ---------------------------------------------------------------------------------------- */

const ROUTES: Array<[segment: string, module: string]> = [
  ['notices', 'notices'],
  ['notice-categories', 'notices'],
  ['news', 'news'],
  ['events', 'news'],
  ['teachers', 'teachers'],
  ['leadership-members', 'leadership'],
];

describe.each(ROUTES)('module protection of /api/admin/%s (module "%s")', (segment, module) => {
  const base = `/api/admin/${segment}`;
  const everyCall = (auth: Record<string, string>) => [
    request(app).get(base).set(auth),
    request(app).post(base).set(auth).send({}),
    request(app).get(`${base}/${NOT_A_ROW}`).set(auth),
    request(app).patch(`${base}/${NOT_A_ROW}`).set(auth).send({}),
    request(app).delete(`${base}/${NOT_A_ROW}`).set(auth),
    request(app).post(`${base}/${NOT_A_ROW}/publish`).set(auth).send({}),
    request(app).post(`${base}/${NOT_A_ROW}/unpublish`).set(auth).send({}),
  ];

  it('401 without a token on every method', async () => {
    for (const res of await Promise.all(everyCall({}))) expect(res.status).toBe(401);
  });

  it('403 on every method for a Content Admin who has every OTHER module', async () => {
    const others = ASSIGNABLE_MODULES.filter((k) => k !== module);
    const admin = await makeAdmin({ email: 'others@test.example', modules: [...others] });
    for (const res of await Promise.all(everyCall(bearer(tokenFor(admin))))) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    expect(await prisma.auditLog.count()).toBe(0); // a refused call never writes
  });

  it('403 for a Content Admin with no modules', async () => {
    const admin = await makeAdmin({ email: 'none@test.example', modules: [] });
    expect(
      (
        await request(app)
          .get(base)
          .set(bearer(tokenFor(admin)))
      ).status,
    ).toBe(403);
  });

  it('lets a Content Admin with exactly this module read the list', async () => {
    const admin = await makeAdmin({ email: 'exact@test.example', modules: [module] });
    expect(
      (
        await request(app)
          .get(base)
          .set(bearer(tokenFor(admin)))
      ).status,
    ).toBe(200);
  });
});

/* ------------------------------------------------------------------------------------------
 * The shared rules, run against every status-bearing content type.
 * ---------------------------------------------------------------------------------------- */

interface Case {
  name: string;
  admin: string;
  pub: string;
  entity: string;
  /** Required bilingual fields (publishing needs both languages in each). */
  bilingualRequired: string[];
  /** A complete, valid payload (both languages everywhere). */
  full: () => Record<string, unknown>;
  /** A harmless change to a non-required field. */
  edit: Record<string, unknown>;
}

const CASES: Case[] = [
  {
    name: 'notices',
    admin: '/api/admin/notices',
    pub: '/api/notices',
    entity: 'Notice',
    bilingualRequired: ['title'],
    full: () => ({
      title: bi('Exam routine', 'পরীক্ষার রুটিন'),
      categoryId: 'exam',
      date: '2026-11-10',
    }),
    edit: { date: '2026-11-11' },
  },
  {
    name: 'news',
    admin: '/api/admin/news',
    pub: '/api/news',
    entity: 'News',
    bilingualRequired: ['title'],
    full: () => ({ title: bi('Science fair', 'বিজ্ঞান মেলা'), date: '2026-11-06' }),
    edit: { summary: bi('Short', 'সংক্ষেপে') },
  },
  {
    name: 'events',
    admin: '/api/admin/events',
    pub: '/api/events',
    entity: 'Event',
    bilingualRequired: ['title'],
    full: () => ({ title: bi('Sports day', 'ক্রীড়া দিবস'), eventDate: '2026-12-16' }),
    edit: { location: bi('Ground', 'মাঠ') },
  },
  {
    name: 'teachers',
    admin: '/api/admin/teachers',
    pub: '/api/teachers',
    entity: 'Teacher',
    bilingualRequired: ['name', 'designation'],
    full: () => ({
      name: bi('Abdul Karim', 'আব্দুল করিম'),
      designation: bi('Assistant Teacher', 'সহকারী শিক্ষক'),
      position: 'teacher',
    }),
    edit: { bio: bi('Bio', 'পরিচিতি') },
  },
  {
    name: 'leadership-members',
    admin: '/api/admin/leadership-members',
    pub: '/api/leadership-members',
    entity: 'LeadershipMember',
    bilingualRequired: ['name', 'designation', 'message'],
    full: () => ({
      name: bi('Chairman', 'চেয়ারম্যান'),
      designation: bi('Chairman of the board', 'পরিচালনা পর্ষদের চেয়ারম্যান'),
      message: bi('Welcome', 'স্বাগতম'),
      photo: '/assets/chairman.jpg',
      hierarchyLevel: '1',
      displayOrder: '1',
    }),
    edit: { displayOrder: '4' },
  },
];

/** The payload with every required bilingual field reduced to English only. */
const englishOnly = (c: Case, extra: Record<string, unknown> = {}): Record<string, unknown> => {
  const body = c.full();
  for (const f of c.bilingualRequired) body[f] = { en: (body[f] as { en: string }).en, bn: '' };
  return { ...body, ...extra };
};

describe.each(CASES)('shared content rules: $name', (c) => {
  const create = (body: Record<string, unknown>) =>
    request(app).post(c.admin).set(superAuth).send(body);

  it('saves a draft that has only one language, and records a CREATE audit row', async () => {
    const res = await create(englishOnly(c));
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('DRAFT');

    const audit = await prisma.auditLog.findFirst({ where: { entityId: res.body.id } });
    expect(audit).toMatchObject({
      action: 'CREATE',
      entityType: c.entity,
      adminName: 'Super Admin',
    });

    // Admins can read their draft; the public cannot (NFR-008).
    expect((await request(app).get(`${c.admin}/${res.body.id}`).set(superAuth)).status).toBe(200);
    expect((await request(app).get(`${c.pub}/${res.body.id}`)).status).toBe(404);
  });

  it('rejects a draft with no text at all in a required field (400 required)', async () => {
    const body = c.full();
    for (const f of c.bilingualRequired) body[f] = { en: '', bn: '' };
    const res = await create(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining(
        c.bilingualRequired.map((f) => ({ field: `${f}.en`, code: 'required' })),
      ),
    );
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('refuses to create a PUBLISHED item that lacks Bangla: 422, nothing stored, no audit row', async () => {
    const res = await create(englishOnly(c, { status: 'PUBLISHED' }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining(
        c.bilingualRequired.map((f) => ({ field: `${f}.bn`, code: 'bothLanguages' })),
      ),
    );
    expect((await request(app).get(c.admin).set(superAuth)).body).toEqual([]);
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('creates a complete PUBLISHED item: PUBLISH audit row and visible publicly', async () => {
    const res = await create({ ...c.full(), status: 'PUBLISHED' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('PUBLISHED');
    expect(await actionsFor(res.body.id)).toEqual(['PUBLISH']);

    const pub = await request(app).get(`${c.pub}/${res.body.id}`);
    expect(pub.status).toBe(200);
    expect((await request(app).get(c.pub)).body.map((x: { id: string }) => x.id)).toContain(
      res.body.id,
    );
  });

  it('POST /:id/publish is blocked until both languages exist, then publishes', async () => {
    const id = (await create(englishOnly(c))).body.id as string;

    const blocked = await request(app).post(`${c.admin}/${id}/publish`).set(superAuth);
    expect(blocked.status).toBe(422);
    expect(
      blocked.body.error.details.every((d: { code: string }) => d.code === 'bothLanguages'),
    ).toBe(true);
    expect((await request(app).get(`${c.admin}/${id}`).set(superAuth)).body.status).toBe('DRAFT');
    expect((await request(app).get(`${c.pub}/${id}`)).status).toBe(404);

    // Add the Bangla through a normal edit (status stays DRAFT), then publish.
    const full = c.full();
    const patch = Object.fromEntries(c.bilingualRequired.map((f) => [f, full[f]]));
    expect(
      (await request(app).patch(`${c.admin}/${id}`).set(superAuth).send(patch)).body.status,
    ).toBe('DRAFT');

    const ok = await request(app).post(`${c.admin}/${id}/publish`).set(superAuth);
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('PUBLISHED');
    expect((await request(app).get(`${c.pub}/${id}`)).status).toBe(200);
    expect(await actionsFor(id)).toEqual(['CREATE', 'UPDATE', 'PUBLISH']);
  });

  it('PATCH with status PUBLISHED is blocked the same way', async () => {
    const id = (await create(englishOnly(c))).body.id as string;
    const res = await request(app)
      .patch(`${c.admin}/${id}`)
      .set(superAuth)
      .send({ status: 'PUBLISHED' });
    expect(res.status).toBe(422);
    expect((await request(app).get(`${c.pub}/${id}`)).status).toBe(404);
  });

  it('unpublishes through PATCH and through /unpublish: UNPUBLISH audit rows, public 404', async () => {
    const a = (await create({ ...c.full(), status: 'PUBLISHED' })).body.id as string;
    const viaPatch = await request(app)
      .patch(`${c.admin}/${a}`)
      .set(superAuth)
      .send({ status: 'DRAFT' });
    expect(viaPatch.body.status).toBe('DRAFT');
    expect((await request(app).get(`${c.pub}/${a}`)).status).toBe(404);
    expect(await actionsFor(a)).toEqual(['PUBLISH', 'UNPUBLISH']);

    const b = (await create({ ...c.full(), status: 'PUBLISHED' })).body.id as string;
    const viaRoute = await request(app).post(`${c.admin}/${b}/unpublish`).set(superAuth);
    expect(viaRoute.body.status).toBe('DRAFT');
    expect(await actionsFor(b)).toEqual(['PUBLISH', 'UNPUBLISH']);

    // Repeating a status change is a no-op: no write, no new audit row.
    await request(app).post(`${c.admin}/${b}/unpublish`).set(superAuth);
    expect(await actionsFor(b)).toEqual(['PUBLISH', 'UNPUBLISH']);
  });

  it('keeps a published item complete: removing a language from it is a 422', async () => {
    const id = (await create({ ...c.full(), status: 'PUBLISHED' })).body.id as string;
    const field = c.bilingualRequired[0];
    const res = await request(app)
      .patch(`${c.admin}/${id}`)
      .set(superAuth)
      .send({ [field]: { en: 'Only English now', bn: '' } });
    expect(res.status).toBe(422);
    expect((await request(app).get(`${c.pub}/${id}`)).body[field].bn).not.toBe('');
  });

  it('updates fields, logs UPDATE, and ignores keys it does not know (the id cannot be changed)', async () => {
    const id = (await create(c.full())).body.id as string;
    const res = await request(app)
      .patch(`${c.admin}/${id}`)
      .set(superAuth)
      .send({ ...c.edit, id: NOT_A_ROW, createdAt: '2000-01-01', somethingElse: 1 });
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
    expect(res.body).toMatchObject(c.edit);
    expect(await actionsFor(id)).toEqual(['CREATE', 'UPDATE']);
  });

  it('deletes the item, logs DELETE, and the id is gone everywhere', async () => {
    const id = (await create({ ...c.full(), status: 'PUBLISHED' })).body.id as string;
    const res = await request(app).delete(`${c.admin}/${id}`).set(superAuth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });

    expect(await actionsFor(id)).toEqual(['PUBLISH', 'DELETE']);
    expect((await request(app).get(`${c.admin}/${id}`).set(superAuth)).status).toBe(404);
    expect((await request(app).get(`${c.pub}/${id}`)).status).toBe(404);
    expect((await request(app).delete(`${c.admin}/${id}`).set(superAuth)).status).toBe(404);
  });

  it('404 for unknown and malformed ids on every id route', async () => {
    for (const id of [NOT_A_ROW, 'not-a-uuid']) {
      expect((await request(app).get(`${c.admin}/${id}`).set(superAuth)).status).toBe(404);
      expect((await request(app).patch(`${c.admin}/${id}`).set(superAuth).send({})).status).toBe(
        404,
      );
      expect((await request(app).delete(`${c.admin}/${id}`).set(superAuth)).status).toBe(404);
      expect((await request(app).post(`${c.admin}/${id}/publish`).set(superAuth)).status).toBe(404);
    }
  });

  it('strips < and > from text before storing it (NFR-006)', async () => {
    const body = c.full();
    const field = c.bilingualRequired[0];
    body[field] = { en: '<script>alert(1)</script>Safe', bn: '<b>নিরাপদ</b>' };
    const res = await create(body);
    expect(res.status).toBe(201);
    expect(res.body[field].en).toBe('scriptalert(1)/scriptSafe');
    expect(res.body[field].bn).toBe('bনিরাপদ/b');
  });

  it('lists drafts and published rows for admins, with status filter, search, paging and a total', async () => {
    const field = c.bilingualRequired[0];
    const withTitle = (en: string, bn: string, status: string) => {
      const body = c.full();
      body[field] = { en, bn };
      return create({ ...body, status });
    };
    await withTitle('Alpha item', 'আলফা', 'PUBLISHED');
    await withTitle('Beta item', 'বিটা', 'DRAFT');
    await withTitle('Gamma item', 'গামা', 'PUBLISHED');

    const all = await request(app).get(c.admin).set(superAuth);
    expect(all.body).toHaveLength(3);
    expect(all.headers['x-total-count']).toBe('3');

    const drafts = await request(app).get(`${c.admin}?status=DRAFT`).set(superAuth);
    expect(drafts.body).toHaveLength(1);
    expect(drafts.body[0][field].en).toBe('Beta item');

    const search = await request(app).get(c.admin).query({ q: 'আলফা' }).set(superAuth);
    expect(search.body).toHaveLength(1);

    const paged = await request(app).get(`${c.admin}?limit=2&page=2`).set(superAuth);
    expect(paged.body).toHaveLength(1);
    expect(paged.headers['x-total-count']).toBe('3');

    expect((await request(app).get(`${c.admin}?status=LIVE`).set(superAuth)).status).toBe(400);
  });
});

/* ------------------------------------------------------------------------------------------
 * Notices: category, date, attachment
 * ---------------------------------------------------------------------------------------- */

describe('notices', () => {
  const base = '/api/admin/notices';
  const valid = () => ({ title: bi('Routine', 'রুটিন'), categoryId: 'exam', date: '2026-11-10' });

  it('requires a category and a date', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ title: bi('Routine', 'রুটিন') });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'categoryId', code: 'required' },
        { field: 'date', code: 'required' },
      ]),
    );
  });

  it('rejects an unknown category and an impossible date', async () => {
    const category = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...valid(), categoryId: 'nope' });
    expect(category.status).toBe(400);
    expect(category.body.error.details).toEqual([{ field: 'categoryId', code: 'invalid' }]);

    const date = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...valid(), date: '2026-02-30' });
    expect(date.status).toBe(400);
    expect(date.body.error.details).toEqual([{ field: 'date', code: 'invalid' }]);
  });

  it('filters the admin list by category', async () => {
    await makeNotice({ categoryId: 'exam' });
    await makeNotice({ categoryId: 'holiday' });
    const res = await request(app).get(`${base}?categoryId=holiday`).set(superAuth);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].categoryId).toBe('holiday');
  });

  describe('attachment', () => {
    const file = {
      name: 'routine.pdf',
      url: 'https://res.cloudinary.com/demo/raw/upload/routine.pdf',
      size: 2048,
    };
    const stored = async (id: string) =>
      (await prisma.notice.findUniqueOrThrow({ where: { id } })).attachment as Record<
        string,
        unknown
      > | null;

    it('stores {name, url, size}, returns the same three fields, and ignores a client publicId', async () => {
      const res = await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...valid(), attachment: { ...file, publicId: 'someone-elses/file' } });
      expect(res.status).toBe(201);
      expect(res.body.attachment).toEqual(file);
      expect(await stored(res.body.id)).toEqual(file); // no publicId was accepted
    });

    it('keeps the server-side publicId while the url is unchanged, drops it when the file changes', async () => {
      const id = (
        await request(app)
          .post(base)
          .set(superAuth)
          .send({ ...valid(), attachment: file })
      ).body.id as string;
      await prisma.notice.update({
        where: { id },
        data: { attachment: { ...file, publicId: 'smsc/notices/routine' } },
      });

      const renamed = await request(app)
        .patch(`${base}/${id}`)
        .set(superAuth)
        .send({ attachment: { ...file, name: 'renamed.pdf' } });
      expect(renamed.body.attachment.name).toBe('renamed.pdf');
      expect((await stored(id))?.publicId).toBe('smsc/notices/routine');

      const replaced = {
        name: 'new.pdf',
        url: 'https://res.cloudinary.com/demo/raw/upload/new.pdf',
        size: 10,
      };
      await request(app).patch(`${base}/${id}`).set(superAuth).send({ attachment: replaced });
      expect(await stored(id)).toEqual(replaced);
    });

    it('removes the attachment with null', async () => {
      const id = (
        await request(app)
          .post(base)
          .set(superAuth)
          .send({ ...valid(), attachment: file })
      ).body.id as string;
      const res = await request(app)
        .patch(`${base}/${id}`)
        .set(superAuth)
        .send({ attachment: null });
      expect(res.body.attachment).toBeNull();
      expect(await stored(id)).toBeNull();
    });

    it('rejects non-http(s) urls and malformed file objects', async () => {
      for (const url of [
        'javascript:alert(1)',
        'data:text/html;base64,AAAA',
        '//evil.example/x.pdf',
        'ftp://x/y.pdf',
      ]) {
        const res = await request(app)
          .post(base)
          .set(superAuth)
          .send({ ...valid(), attachment: { ...file, url } });
        expect(res.status).toBe(400);
        expect(res.body.error.details).toEqual([{ field: 'attachment.url', code: 'invalid' }]);
      }
      const blankName = await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...valid(), attachment: { name: '', url: file.url, size: 1 } });
      expect(blankName.status).toBe(400);
      expect(blankName.body.error.details).toEqual([
        { field: 'attachment.name', code: 'required' },
      ]);

      const noSize = await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...valid(), attachment: { name: 'a.pdf', url: file.url, size: -5 } });
      expect(noSize.status).toBe(400);
      expect(noSize.body.error.details).toEqual([{ field: 'attachment.size', code: 'invalid' }]);

      const notObject = await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...valid(), attachment: 'file.pdf' });
      expect(notObject.status).toBe(400);
      expect(notObject.body.error.details).toEqual([{ field: 'attachment', code: 'invalid' }]);
    });
  });
});

/* ------------------------------------------------------------------------------------------
 * Notice categories (always public lookups: no draft state, both languages always required)
 * ---------------------------------------------------------------------------------------- */

describe('notice categories', () => {
  const base = '/api/admin/notice-categories';

  it('creates a category with a slug id taken from the English name, and audits it', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: bi('Sports Day', 'ক্রীড়া দিবস') });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 'sports-day', name: { en: 'Sports Day', bn: 'ক্রীড়া দিবস' } });
    expect(await actionsFor('sports-day')).toEqual(['CREATE']);
    expect((await request(app).get('/api/notice-categories/sports-day')).status).toBe(200);
  });

  it('accepts an explicit slug id and rejects a bad one', async () => {
    const ok = await request(app)
      .post(base)
      .set(superAuth)
      .send({ id: 'results', name: bi('Results', 'ফলাফল') });
    expect(ok.body.id).toBe('results');

    const bad = await request(app)
      .post(base)
      .set(superAuth)
      .send({ id: 'Bad Id!', name: bi('X', 'এক্স') });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details).toEqual([{ field: 'id', code: 'invalid' }]);
  });

  it('needs both languages every time (422 bothLanguages)', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: bi('Only English', '') });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([{ field: 'name.bn', code: 'bothLanguages' }]);
  });

  it('409 on a duplicate id; the slug cannot be derived from a name without letters', async () => {
    const dup = await request(app)
      .post(base)
      .set(superAuth)
      .send({ id: 'exam', name: bi('Exam again', 'আবার') });
    expect(dup.status).toBe(409);
    expect(dup.body.error.details).toEqual([{ field: 'id', code: 'duplicate' }]);

    const noSlug = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: bi('!!!', '!!!') });
    expect(noSlug.status).toBe(400);
    expect(noSlug.body.error.details).toEqual([{ field: 'id', code: 'required' }]);
  });

  it('renames a category but never changes its id', async () => {
    const res = await request(app)
      .patch(`${base}/holiday`)
      .set(superAuth)
      .send({ id: 'other', name: bi('Holidays', 'ছুটির দিন') });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'holiday', name: { en: 'Holidays', bn: 'ছুটির দিন' } });
    expect(await actionsFor('holiday')).toEqual(['UPDATE']);
  });

  it('refuses to delete a category that notices still use (409 inUse), and deletes an unused one', async () => {
    await makeNotice({ categoryId: 'general' });
    const inUse = await request(app).delete(`${base}/general`).set(superAuth);
    expect(inUse.status).toBe(409);
    expect(inUse.body.error.details).toEqual([{ field: 'id', code: 'inUse' }]);
    expect(await prisma.noticeCategory.count({ where: { id: 'general' } })).toBe(1);

    const free = await request(app).delete(`${base}/event`).set(superAuth);
    expect(free.status).toBe(200);
    expect(await actionsFor('event')).toEqual(['DELETE']);
    expect((await request(app).get('/api/notice-categories/event')).status).toBe(404);
  });

  it('has no publish route (lookups have no status)', async () => {
    expect((await request(app).post(`${base}/general/publish`).set(superAuth)).status).toBe(404);
  });
});

/* ------------------------------------------------------------------------------------------
 * Teachers and leadership specifics
 * ---------------------------------------------------------------------------------------- */

describe('teachers', () => {
  const base = '/api/admin/teachers';
  const person = () => ({ name: bi('Karim', 'করিম'), designation: bi('Clerk', 'কেরানি') });

  it('derives position from a legacy `type` and returns both fields', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...person(), type: 'staff' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: 'staff',
      position: 'staff',
      photo: null,
      bio: { en: '', bn: '' },
    });
  });

  it('lets position win when both are sent, and defaults to teacher', async () => {
    const both = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...person(), type: 'teacher', position: 'headmaster' });
    expect(both.body).toMatchObject({ position: 'headmaster', type: 'teacher' });

    const neither = await request(app).post(base).set(superAuth).send(person());
    expect(neither.body.position).toBe('teacher');
  });

  it('rejects an unknown position and a javascript: photo', async () => {
    const position = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...person(), position: 'principal' });
    expect(position.body.error.details).toEqual([{ field: 'position', code: 'invalid' }]);

    const photo = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...person(), photo: 'javascript:alert(1)' });
    expect(photo.body.error.details).toEqual([{ field: 'photo', code: 'invalid' }]);
  });

  it('accepts a root-relative or https photo and clears it with an empty string', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...person(), photo: '/assets/placeholder.jpg' });
    expect(res.body.photo).toBe('/assets/placeholder.jpg');
    const cleared = await request(app)
      .patch(`${base}/${res.body.id}`)
      .set(superAuth)
      .send({ photo: '' });
    expect(cleared.body.photo).toBeNull();
  });
});

describe('leadership members', () => {
  const base = '/api/admin/leadership-members';
  const leader = () => ({
    name: bi('Chair', 'চেয়ার'),
    designation: bi('Chairman', 'চেয়ারম্যান'),
    message: bi('Hello', 'হ্যালো'),
    photo: '/assets/chair.jpg',
  });

  it('accepts level and order as strings or numbers and always returns strings', async () => {
    const asStrings = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...leader(), hierarchyLevel: '3', displayOrder: '10' });
    expect(asStrings.body).toMatchObject({ hierarchyLevel: '3', displayOrder: '10' });

    const asNumbers = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...leader(), hierarchyLevel: 2, displayOrder: 4 });
    expect(asNumbers.body).toMatchObject({ hierarchyLevel: '2', displayOrder: '4' });
  });

  it('range-checks level (1-4) and order (1-10)', async () => {
    for (const [hierarchyLevel, displayOrder] of [
      ['5', '1'],
      ['0', '1'],
      ['1', '11'],
      ['1', '0'],
      ['x', '1'],
    ]) {
      const res = await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...leader(), hierarchyLevel, displayOrder });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].code).toBe('invalid');
    }
  });

  it('requires a photo, level and order', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: leader().name, designation: leader().designation, message: leader().message });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'photo', code: 'required' },
        { field: 'hierarchyLevel', code: 'required' },
        { field: 'displayOrder', code: 'required' },
      ]),
    );

    const emptyPhoto = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...leader(), photo: '', hierarchyLevel: '1', displayOrder: '1' });
    expect(emptyPhoto.body.error.details).toEqual([{ field: 'photo', code: 'required' }]);
  });

  it('cannot clear the photo of an existing member', async () => {
    const id = (
      await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...leader(), hierarchyLevel: '1', displayOrder: '1' })
    ).body.id;
    const res = await request(app).patch(`${base}/${id}`).set(superAuth).send({ photo: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'photo', code: 'required' }]);
  });
});

describe('news and events images', () => {
  it('accepts https and root-relative images and rejects data:, protocol-relative and javascript: urls', async () => {
    const make = (image: string) =>
      request(app)
        .post('/api/admin/news')
        .set(superAuth)
        .send({ title: bi('N', 'এন'), date: '2026-11-06', image });

    expect((await make('/assets/placeholder.jpg')).status).toBe(201);
    expect((await make('https://res.cloudinary.com/demo/image/upload/a.jpg')).status).toBe(201);
    for (const bad of [
      'data:image/png;base64,AAAA',
      '//evil.example/a.jpg',
      'javascript:alert(1)',
    ]) {
      const res = await make(bad);
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ field: 'image', code: 'invalid' }]);
    }
  });
});
