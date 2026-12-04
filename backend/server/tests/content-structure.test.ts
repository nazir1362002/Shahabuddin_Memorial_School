import request from 'supertest';
import { ASSIGNABLE_MODULES } from '../src/config/modules';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';
import { truncateAll } from './helpers/db';
import {
  bi,
  day,
  makeAchievement,
  makeClass,
  makePage,
  makePerformance,
  makeSection,
  makeSubject,
} from './helpers/content';

const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });
const NOT_A_ROW = '99999999-9999-4999-8999-999999999999';

let superAuth: Record<string, string>;

beforeEach(async () => {
  await truncateAll();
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

const detailsOf = (res: request.Response): Array<{ field: string; code: string }> =>
  res.body.error?.details ?? [];

/* ------------------------------------------------------------------------------------------
 * Module matrix (plan 6.6)
 * ---------------------------------------------------------------------------------------- */

const ROUTES: Array<[segment: string, module: string]> = [
  ['academic-sections', 'academics'],
  ['classes', 'academics'],
  ['subjects', 'academics'],
  ['achievements', 'statistics'],
  ['academic-performance', 'statistics'],
  ['pages', 'content'],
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
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('lets a Content Admin with exactly this module read the list', async () => {
    const admin = await makeAdmin({ email: 'exact@test.example', modules: [module] });
    const res = await request(app)
      .get(base)
      .set(bearer(tokenFor(admin)));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

describe('site settings admin routes are Super Admin only', () => {
  it('401 without a token, 403 for a Content Admin holding every module', async () => {
    const admin = await makeAdmin({
      email: 'all@test.example',
      modules: [...ASSIGNABLE_MODULES],
    });
    const auth = bearer(tokenFor(admin));
    expect((await request(app).get('/api/admin/site-settings')).status).toBe(401);
    expect((await request(app).put('/api/admin/site-settings').send({})).status).toBe(401);
    expect((await request(app).get('/api/admin/site-settings').set(auth)).status).toBe(403);
    const put = await request(app).put('/api/admin/site-settings').set(auth).send({ phone: '1' });
    expect(put.status).toBe(403);
    expect(await prisma.siteSettings.count()).toBe(0);
    expect(await prisma.auditLog.count()).toBe(0);
  });
});

/* ------------------------------------------------------------------------------------------
 * Public reads
 * ---------------------------------------------------------------------------------------- */

describe('public: academic sections', () => {
  it('lists published sections only, A to Z by English name; a draft id is 404', async () => {
    const secondary = await makeSection({ name: bi('Secondary', 'মাধ্যমিক') });
    await makeSection({ name: bi('Primary', 'প্রাথমিক') });
    const draft = await makeSection({ name: bi('Hidden', 'গোপন'), status: 'DRAFT' });

    const list = await request(app).get('/api/academic-sections');
    expect(list.status).toBe(200);
    expect(list.body.map((s: { name: { en: string } }) => s.name.en)).toEqual([
      'Primary',
      'Secondary',
    ]);
    expect(list.headers['x-total-count']).toBe('2');
    expect(list.body[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        name: { en: 'Primary', bn: 'প্রাথমিক' },
        description: expect.any(Object),
        status: 'PUBLISHED',
      }),
    );

    expect((await request(app).get(`/api/academic-sections/${secondary.id}`)).status).toBe(200);
    const hidden = await request(app).get(`/api/academic-sections/${draft.id}`);
    expect(hidden.status).toBe(404);
    expect(hidden.body.error.code).toBe('NOT_FOUND');
  });
});

describe('public: classes and subjects (always public, no status)', () => {
  it('classes come back by `order` and filter by sectionId', async () => {
    const primary = await makeSection();
    const secondary = await makeSection({ name: bi('Secondary', 'মাধ্যমিক') });
    await makeClass(primary.id, { name: bi('Class Two', 'দ্বিতীয় শ্রেণি'), sortOrder: 2 });
    await makeClass(primary.id, { name: bi('Class One', 'প্রথম শ্রেণি'), sortOrder: 1 });
    await makeClass(secondary.id, { name: bi('Class Six', 'ষষ্ঠ শ্রেণি'), sortOrder: 6 });

    const all = await request(app).get('/api/classes');
    expect(all.body.map((c: { order: number }) => c.order)).toEqual([1, 2, 6]);
    expect(all.body[0]).toEqual({
      id: expect.any(String),
      name: { en: 'Class One', bn: 'প্রথম শ্রেণি' },
      sectionId: primary.id,
      order: 1,
    });

    const only = await request(app).get('/api/classes').query({ sectionId: primary.id });
    expect(only.body).toHaveLength(2);
    expect(only.body.every((c: { sectionId: string }) => c.sectionId === primary.id)).toBe(true);

    const bad = await request(app).get('/api/classes').query({ sectionId: 'nope' });
    expect(bad.status).toBe(400);
  });

  it('subjects filter by sectionId', async () => {
    const primary = await makeSection();
    const secondary = await makeSection({ name: bi('Secondary', 'মাধ্যমিক') });
    await makeSubject(primary.id, { name: bi('Bangla', 'বাংলা') });
    await makeSubject(primary.id, { name: bi('English', 'ইংরেজি') });
    await makeSubject(secondary.id, { name: bi('Physics', 'পদার্থবিজ্ঞান') });

    const res = await request(app).get('/api/subjects').query({ sectionId: primary.id });
    expect(res.status).toBe(200);
    expect(res.body.map((s: { name: { en: string } }) => s.name.en)).toEqual(['Bangla', 'English']);
    expect(res.body[0]).toEqual({
      id: expect.any(String),
      name: { en: 'Bangla', bn: 'বাংলা' },
      sectionId: primary.id,
    });
  });
});

describe('public: pages by slug', () => {
  it('serves a published page by key; drafts and unknown keys are 404', async () => {
    await makePage({ slug: 'history' });
    await makePage({ slug: 'mission', status: 'DRAFT' });

    const ok = await request(app).get('/api/pages/history');
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({
      id: expect.any(String),
      slug: 'history',
      title: { en: 'Our History', bn: 'আমাদের ইতিহাস' },
      body: { en: 'Founded long ago.', bn: 'বহু আগে প্রতিষ্ঠিত।' },
      author: { en: '', bn: '' },
      status: 'PUBLISHED',
    });

    expect((await request(app).get('/api/pages/mission')).status).toBe(404); // draft
    expect((await request(app).get('/api/pages/vision')).status).toBe(404); // not created
    expect((await request(app).get('/api/pages/not-a-page')).status).toBe(404); // not a key
  });

  it('the list holds published pages only', async () => {
    await makePage({ slug: 'history' });
    await makePage({ slug: 'mission', status: 'DRAFT' });
    const res = await request(app).get('/api/pages');
    expect(res.body.map((p: { slug: string }) => p.slug)).toEqual(['history']);
  });
});

describe('public: achievements and academic performance', () => {
  it('achievements: published only, by sortOrder, empty suffix as ""', async () => {
    await makeAchievement({ title: bi('Second', 'দ্বিতীয়'), sortOrder: 2, suffix: null });
    await makeAchievement({ title: bi('First', 'প্রথম'), sortOrder: 1 });
    await makeAchievement({ title: bi('Draft', 'খসড়া'), sortOrder: 3, status: 'DRAFT' });

    const res = await request(app).get('/api/achievements');
    expect(res.body.map((a: { title: { en: string } }) => a.title.en)).toEqual(['First', 'Second']);
    expect(res.body[0]).toEqual({
      id: expect.any(String),
      title: { en: 'First', bn: 'প্রথম' },
      value: 1200,
      suffix: '+',
      icon: 'users',
      sortOrder: 1,
      status: 'PUBLISHED',
    });
    expect(res.body[1].suffix).toBe('');
  });

  it('performance: published only, filters by year and exam, oldest year first', async () => {
    await makePerformance({ year: 2025, exam: 'SSC' });
    await makePerformance({ year: 2024, exam: 'HSC' });
    await makePerformance({ year: 2024, exam: 'SSC' });
    await makePerformance({ year: 2023, exam: 'SSC', status: 'DRAFT' });

    const all = await request(app).get('/api/academic-performance');
    expect(all.body.map((r: { year: number; exam: string }) => `${r.year}-${r.exam}`)).toEqual([
      '2024-HSC',
      '2024-SSC',
      '2025-SSC',
    ]);
    expect(all.body[0]).toEqual({
      id: expect.any(String),
      year: 2024,
      exam: 'HSC',
      totalStudents: 100,
      passedStudents: 95,
      gpa5Students: 40,
      status: 'PUBLISHED',
    });

    const byYear = await request(app).get('/api/academic-performance').query({ year: 2024 });
    expect(byYear.body).toHaveLength(2);
    const byExam = await request(app).get('/api/academic-performance').query({ exam: 'SSC' });
    expect(byExam.body).toHaveLength(2);
    const both = await request(app)
      .get('/api/academic-performance')
      .query({ year: 2024, exam: 'SSC' });
    expect(both.body).toHaveLength(1);
    expect(
      (await request(app).get('/api/academic-performance').query({ exam: 'JSC' })).status,
    ).toBe(400);
  });
});

describe('public: site settings', () => {
  it('answers safe defaults while nothing is stored', async () => {
    const res = await request(app).get('/api/site-settings');
    expect(res.status).toBe(200);
    expect(res.body.schoolName.en).toBe('Shahabuddin Memorial School and College');
    expect(res.body.schoolName.bn).toBeTruthy();
    expect(res.body).toEqual(
      expect.objectContaining({
        tagline: { en: '', bn: '' },
        logo: '/assets/school_logo.jpg',
        phone: '',
        email: '',
        social: {},
      }),
    );
  });
});

/* ------------------------------------------------------------------------------------------
 * Admin: academic sections
 * ---------------------------------------------------------------------------------------- */

describe('admin: academic sections', () => {
  const base = '/api/admin/academic-sections';

  it('saves a draft with one language; publishing needs both (422 bothLanguages)', async () => {
    const created = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: { en: 'Primary' } });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('DRAFT');
    expect(created.body.name).toEqual({ en: 'Primary', bn: '' });

    const blocked = await request(app).post(`${base}/${created.body.id}/publish`).set(superAuth);
    expect(blocked.status).toBe(422);
    expect(detailsOf(blocked)).toEqual([{ field: 'name.bn', code: 'bothLanguages' }]);

    const patched = await request(app)
      .patch(`${base}/${created.body.id}`)
      .set(superAuth)
      .send({ name: { en: 'Primary', bn: 'প্রাথমিক' } });
    expect(patched.status).toBe(200);
    const published = await request(app).post(`${base}/${created.body.id}/publish`).set(superAuth);
    expect(published.status).toBe(200);
    expect(published.body.status).toBe('PUBLISHED');
    expect(await actionsFor(created.body.id)).toEqual(['CREATE', 'UPDATE', 'PUBLISH']);
    expect((await request(app).get(`/api/academic-sections/${created.body.id}`)).status).toBe(200);
  });

  it('a name in neither language is 400 required', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ description: { en: 'x' } });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual([{ field: 'name.en', code: 'required' }]);
  });

  it('deleting a section removes its classes and subjects, and is audited', async () => {
    const section = await makeSection();
    await makeClass(section.id);
    await makeSubject(section.id);
    const res = await request(app).delete(`${base}/${section.id}`).set(superAuth);
    expect(res.status).toBe(200);
    expect(await prisma.schoolClass.count()).toBe(0);
    expect(await prisma.subject.count()).toBe(0);
    expect(await actionsFor(section.id)).toEqual(['DELETE']);
  });
});

/* ------------------------------------------------------------------------------------------
 * Admin: classes and subjects
 * ---------------------------------------------------------------------------------------- */

describe('admin: classes', () => {
  const base = '/api/admin/classes';
  const good = (sectionId: string) => ({
    name: { en: 'Class Three', bn: 'তৃতীয় শ্রেণি' },
    sectionId,
    order: 3,
  });

  it('creates, updates the order, and audits', async () => {
    const section = await makeSection();
    const created = await request(app).post(base).set(superAuth).send(good(section.id));
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      name: { en: 'Class Three', bn: 'তৃতীয় শ্রেণি' },
      sectionId: section.id,
      order: 3,
    });
    expect(created.body.status).toBeUndefined(); // lookups carry no status

    const patched = await request(app)
      .patch(`${base}/${created.body.id}`)
      .set(superAuth)
      .send({ order: '4' });
    expect(patched.body.order).toBe(4);
    expect(
      (await prisma.schoolClass.findUnique({ where: { id: created.body.id } }))?.sortOrder,
    ).toBe(4);
    expect(await actionsFor(created.body.id)).toEqual(['CREATE', 'UPDATE']);
  });

  it('requires sectionId and order on create (400 required)', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: { en: 'Class', bn: 'শ্রেণি' } });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual(
      expect.arrayContaining([
        { field: 'sectionId', code: 'required' },
        { field: 'order', code: 'required' },
      ]),
    );
  });

  it('a class is public at once, so both languages are always required (422)', async () => {
    const section = await makeSection();
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good(section.id), name: { en: 'Class Three' } });
    expect(res.status).toBe(422);
    expect(detailsOf(res)).toEqual([{ field: 'name.bn', code: 'bothLanguages' }]);
    expect(await prisma.schoolClass.count()).toBe(0);
  });

  it('rejects an unknown or malformed section and an out-of-range order', async () => {
    const section = await makeSection();
    const unknown = await request(app).post(base).set(superAuth).send(good(NOT_A_ROW));
    expect(unknown.status).toBe(400);
    expect(detailsOf(unknown)).toEqual([{ field: 'sectionId', code: 'invalid' }]);

    const malformed = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good(section.id), sectionId: 'abc' });
    expect(malformed.status).toBe(400);
    expect(detailsOf(malformed)[0]).toEqual({ field: 'sectionId', code: 'invalid' });

    for (const order of [0, 11, -1, 'x', 2.5]) {
      const res = await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...good(section.id), order });
      expect(res.status).toBe(400);
      expect(detailsOf(res)[0].field).toBe('order');
    }
    expect(await prisma.schoolClass.count()).toBe(0);
  });

  it('cannot be deleted while a result document uses it (409 inUse)', async () => {
    const section = await makeSection();
    const cls = await makeClass(section.id);
    await prisma.schoolDocument.create({
      data: {
        kind: 'result',
        title: bi('Result', 'ফলাফল'),
        year: 2025,
        exam: 'annual',
        classId: cls.id,
        file: { name: 'r.pdf', url: 'https://res.cloudinary.com/x/r.pdf', size: 10 },
        date: day('2026-01-01'),
        status: 'PUBLISHED',
      },
    });
    const res = await request(app).delete(`${base}/${cls.id}`).set(superAuth);
    expect(res.status).toBe(409);
    expect(detailsOf(res)).toEqual([{ field: 'id', code: 'inUse' }]);
    expect(await prisma.schoolClass.count()).toBe(1);
    expect(await actionsFor(cls.id)).toEqual([]);
  });
});

describe('admin: subjects', () => {
  const base = '/api/admin/subjects';

  it('creates with a valid section; both languages and sectionId are required', async () => {
    const section = await makeSection();
    const ok = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: { en: 'Science', bn: 'বিজ্ঞান' }, sectionId: section.id });
    expect(ok.status).toBe(201);
    expect(ok.body).toEqual({
      id: expect.any(String),
      name: { en: 'Science', bn: 'বিজ্ঞান' },
      sectionId: section.id,
    });

    const missing = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: { en: 'Science', bn: 'বিজ্ঞান' } });
    expect(missing.status).toBe(400);
    expect(detailsOf(missing)).toEqual([{ field: 'sectionId', code: 'required' }]);

    const oneLang = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: { bn: 'বিজ্ঞান' }, sectionId: section.id });
    expect(oneLang.status).toBe(422);
    expect(detailsOf(oneLang)).toEqual([{ field: 'name.en', code: 'bothLanguages' }]);

    const unknown = await request(app)
      .post(base)
      .set(superAuth)
      .send({ name: { en: 'Art', bn: 'শিল্প' }, sectionId: NOT_A_ROW });
    expect(unknown.status).toBe(400);
    expect(detailsOf(unknown)).toEqual([{ field: 'sectionId', code: 'invalid' }]);
  });

  it('moving a subject to a section that does not exist is refused', async () => {
    const section = await makeSection();
    const subject = await makeSubject(section.id);
    const res = await request(app)
      .patch(`${base}/${subject.id}`)
      .set(superAuth)
      .send({ sectionId: NOT_A_ROW });
    expect(res.status).toBe(400);
    expect((await prisma.subject.findUnique({ where: { id: subject.id } }))?.sectionId).toBe(
      section.id,
    );
  });
});

/* ------------------------------------------------------------------------------------------
 * Admin: pages
 * ---------------------------------------------------------------------------------------- */

describe('admin: pages', () => {
  const base = '/api/admin/pages';
  const body = {
    slug: 'history',
    title: { en: 'Our History', bn: 'আমাদের ইতিহাস' },
    body: { en: 'Founded long ago.', bn: 'বহু আগে প্রতিষ্ঠিত।' },
  };

  it('creates a draft that is hidden publicly until published', async () => {
    const created = await request(app).post(base).set(superAuth).send(body);
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('DRAFT');
    expect((await request(app).get('/api/pages/history')).status).toBe(404);

    await request(app).post(`${base}/${created.body.id}/publish`).set(superAuth).expect(200);
    const pub = await request(app).get('/api/pages/history');
    expect(pub.status).toBe(200);
    expect(pub.body.title.en).toBe('Our History');

    await request(app).post(`${base}/${created.body.id}/unpublish`).set(superAuth).expect(200);
    expect((await request(app).get('/api/pages/history')).status).toBe(404);
    expect(await actionsFor(created.body.id)).toEqual(['CREATE', 'PUBLISH', 'UNPUBLISH']);
  });

  it('only the six known keys are accepted', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...body, slug: 'contact' });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual([{ field: 'slug', code: 'invalid' }]);

    const missing = await request(app)
      .post(base)
      .set(superAuth)
      .send({ title: body.title, body: body.body });
    expect(detailsOf(missing)).toEqual([{ field: 'slug', code: 'required' }]);
  });

  it('a key can be used once: 409 duplicate on create and on a PATCH that moves onto it', async () => {
    await makePage({ slug: 'history' });
    const other = await makePage({ slug: 'mission' });

    const dup = await request(app).post(base).set(superAuth).send(body);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    expect(detailsOf(dup)).toEqual([{ field: 'slug', code: 'duplicate' }]);
    expect(await prisma.page.count()).toBe(2);

    const move = await request(app)
      .patch(`${base}/${other.id}`)
      .set(superAuth)
      .send({ slug: 'history' });
    expect(move.status).toBe(409);

    // Re-sending its own key is not a clash.
    const same = await request(app)
      .patch(`${base}/${other.id}`)
      .set(superAuth)
      .send({ slug: 'mission', author: { en: 'Head', bn: 'প্রধান' } });
    expect(same.status).toBe(200);
    expect(same.body.author).toEqual({ en: 'Head', bn: 'প্রধান' });
  });

  it('publishing needs title and body in both languages; a draft needs one', async () => {
    const draft = await request(app)
      .post(base)
      .set(superAuth)
      .send({ slug: 'vision', title: { en: 'Vision' }, body: { en: 'Text' } });
    expect(draft.status).toBe(201);

    const blocked = await request(app).post(`${base}/${draft.body.id}/publish`).set(superAuth);
    expect(blocked.status).toBe(422);
    expect(detailsOf(blocked)).toEqual(
      expect.arrayContaining([
        { field: 'title.bn', code: 'bothLanguages' },
        { field: 'body.bn', code: 'bothLanguages' },
      ]),
    );

    const none = await request(app)
      .post(base)
      .set(superAuth)
      .send({ slug: 'facilities', title: {}, body: { en: 'x' } });
    expect(none.status).toBe(400);
    expect(detailsOf(none)).toEqual([{ field: 'title.en', code: 'required' }]);

    const direct = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...body, slug: 'facilities', status: 'PUBLISHED', title: { en: 'Only' } });
    expect(direct.status).toBe(422);
  });

  it('strips angle brackets from text (NFR-006)', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...body, body: { en: '<b>Bold</b> text', bn: 'লেখা' } });
    expect(res.body.body.en).toBe('bBold/b text');
  });
});

/* ------------------------------------------------------------------------------------------
 * Admin: achievements
 * ---------------------------------------------------------------------------------------- */

describe('admin: achievements', () => {
  const base = '/api/admin/achievements';
  const good = {
    title: { en: 'Students', bn: 'শিক্ষার্থী' },
    value: 1500,
    suffix: '+',
    icon: 'users',
    sortOrder: 1,
  };

  it('creates, accepts numeric strings, and audits', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, value: '1500', sortOrder: '2' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      title: { en: 'Students', bn: 'শিক্ষার্থী' },
      value: 1500,
      suffix: '+',
      icon: 'users',
      sortOrder: 2,
      status: 'DRAFT',
    });
    expect(await actionsFor(res.body.id)).toEqual(['CREATE']);
  });

  it('requires value, icon and sortOrder', async () => {
    const res = await request(app).post(base).set(superAuth).send({ title: good.title });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual(
      expect.arrayContaining([
        { field: 'value', code: 'required' },
        { field: 'icon', code: 'required' },
        { field: 'sortOrder', code: 'required' },
      ]),
    );
  });

  it('range-checks the numbers and the icon', async () => {
    for (const patch of [
      { value: -1 },
      { value: 'abc' },
      { value: 1.5 },
      { sortOrder: 0 },
      { sortOrder: 1000 },
      { icon: 'rocket' },
    ]) {
      const res = await request(app)
        .post(base)
        .set(superAuth)
        .send({ ...good, ...patch });
      expect(res.status).toBe(400);
      expect(detailsOf(res)[0].code).toBe('invalid');
    }
    expect(await prisma.achievement.count()).toBe(0);
  });

  it('zero is a valid value', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, value: 0 });
    expect(res.status).toBe(201);
    expect(res.body.value).toBe(0);
  });

  it('the suffix is sanitised, may be empty or null, and is capped at 8 characters', async () => {
    const stripped = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, suffix: ' <%> ' });
    expect(stripped.body.suffix).toBe('%');

    const empty = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, suffix: '' });
    expect(empty.body.suffix).toBe('');
    const nulled = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, suffix: null });
    expect(nulled.body.suffix).toBe('');

    const long = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, suffix: '123456789' });
    expect(long.status).toBe(400);
    expect(detailsOf(long)).toEqual([{ field: 'suffix', code: 'maxLength' }]);
  });

  it('publish needs the title in both languages', async () => {
    const draft = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, title: { en: 'Students' } });
    expect(draft.status).toBe(201);
    const blocked = await request(app).post(`${base}/${draft.body.id}/publish`).set(superAuth);
    expect(blocked.status).toBe(422);
    expect(detailsOf(blocked)).toEqual([{ field: 'title.bn', code: 'bothLanguages' }]);
  });
});

/* ------------------------------------------------------------------------------------------
 * Admin: academic performance
 * ---------------------------------------------------------------------------------------- */

describe('admin: academic performance', () => {
  const base = '/api/admin/academic-performance';
  const good = {
    year: 2025,
    exam: 'SSC',
    totalStudents: 100,
    passedStudents: 95,
    gpa5Students: 40,
  };

  it('creates, publishes and audits', async () => {
    const created = await request(app).post(base).set(superAuth).send(good);
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(String), ...good, status: 'DRAFT' });
    await request(app).post(`${base}/${created.body.id}/publish`).set(superAuth).expect(200);
    expect(await actionsFor(created.body.id)).toEqual(['CREATE', 'PUBLISH']);
    expect((await request(app).get('/api/academic-performance')).body).toHaveLength(1);
  });

  it('one record per exam and year: 409 duplicate; the other exam of that year is fine', async () => {
    await makePerformance({ year: 2025, exam: 'SSC' });
    const dup = await request(app).post(base).set(superAuth).send(good);
    expect(dup.status).toBe(409);
    expect(detailsOf(dup)).toEqual([
      { field: 'year', code: 'duplicate' },
      { field: 'exam', code: 'duplicate' },
    ]);
    const other = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, exam: 'HSC' });
    expect(other.status).toBe(201);
    expect(await prisma.academicPerformance.count()).toBe(2);
  });

  it('a PATCH onto an existing year and exam is refused; its own pair is not a clash', async () => {
    await makePerformance({ year: 2024, exam: 'SSC' });
    const mine = await makePerformance({ year: 2025, exam: 'SSC' });

    const clash = await request(app)
      .patch(`${base}/${mine.id}`)
      .set(superAuth)
      .send({ year: 2024 });
    expect(clash.status).toBe(409);

    const ok = await request(app)
      .patch(`${base}/${mine.id}`)
      .set(superAuth)
      .send({ year: 2025, exam: 'SSC', gpa5Students: 50 });
    expect(ok.status).toBe(200);
    expect(ok.body.gpa5Students).toBe(50);
  });

  it('passed and GPA-5 students can never exceed the total (400 exceedsTotal)', async () => {
    const passed = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, passedStudents: 101 });
    expect(passed.status).toBe(400);
    expect(detailsOf(passed)).toEqual([{ field: 'passedStudents', code: 'exceedsTotal' }]);

    const gpa = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, gpa5Students: 101 });
    expect(detailsOf(gpa)).toEqual([{ field: 'gpa5Students', code: 'exceedsTotal' }]);

    const both = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, passedStudents: 200, gpa5Students: 200 });
    expect(detailsOf(both)).toHaveLength(2);

    // Equal to the total is allowed.
    const edge = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, passedStudents: 100, gpa5Students: 100 });
    expect(edge.status).toBe(201);
    expect(await prisma.academicPerformance.count()).toBe(1);
  });

  it('lowering the total below the stored counts is refused on update', async () => {
    const row = await makePerformance({ totalStudents: 100, passedStudents: 95 });
    const res = await request(app)
      .patch(`${base}/${row.id}`)
      .set(superAuth)
      .send({ totalStudents: 50 });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual(
      expect.arrayContaining([{ field: 'passedStudents', code: 'exceedsTotal' }]),
    );
    expect(
      (await prisma.academicPerformance.findUnique({ where: { id: row.id } }))?.totalStudents,
    ).toBe(100);
  });

  it('rejects an unknown exam, an out-of-range year and missing fields', async () => {
    const exam = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, exam: 'JSC' });
    expect(detailsOf(exam)).toEqual([{ field: 'exam', code: 'invalid' }]);

    const year = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...good, year: 1800 });
    expect(detailsOf(year)).toEqual([{ field: 'year', code: 'invalid' }]);

    const missing = await request(app).post(base).set(superAuth).send({});
    expect(missing.status).toBe(400);
    expect(detailsOf(missing).map((d) => d.field)).toEqual(
      expect.arrayContaining(['year', 'exam', 'totalStudents', 'passedStudents', 'gpa5Students']),
    );
  });

  it('the admin list filters by year, exam and status', async () => {
    await makePerformance({ year: 2024, exam: 'SSC' });
    await makePerformance({ year: 2025, exam: 'SSC', status: 'DRAFT' });
    const drafts = await request(app).get(base).set(superAuth).query({ status: 'DRAFT' });
    expect(drafts.body).toHaveLength(1);
    const y = await request(app).get(base).set(superAuth).query({ year: 2024 });
    expect(y.body).toHaveLength(1);
    const q = await request(app).get(base).set(superAuth).query({ q: '2025' });
    expect(q.body).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------------------------------
 * Admin: site settings
 * ---------------------------------------------------------------------------------------- */

describe('admin: site settings', () => {
  const base = '/api/admin/site-settings';
  const full = {
    schoolName: { en: 'SMSC', bn: 'এসএমএসসি' },
    tagline: { en: 'Learn', bn: 'শেখো' },
    logo: '/assets/school_logo.jpg',
    address: { en: 'Jamalpur', bn: 'জামালপুর' },
    phone: '01919-047760',
    email: 'Info@SMSCJP.com',
    officeHours: { en: 'Sat-Thu', bn: 'শনি-বৃহ' },
    mapEmbedUrl: 'https://www.google.com/maps?q=24.89,89.94&output=embed',
    social: { facebook: 'https://facebook.com/smsc', youtube: 'https://youtube.com/smsc' },
  };

  it('GET returns the defaults before anything is saved', async () => {
    const res = await request(app).get(base).set(superAuth);
    expect(res.status).toBe(200);
    expect(res.body.schoolName.en).toBe('Shahabuddin Memorial School and College');
  });

  it('PUT stores everything, lower-cases the email, shows publicly and audits once', async () => {
    const res = await request(app).put(base).set(superAuth).send(full);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...full, email: 'info@smscjp.com' });

    const pub = await request(app).get('/api/site-settings');
    expect(pub.body).toEqual({ ...full, email: 'info@smscjp.com' });

    const logs = await prisma.auditLog.findMany();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toEqual(
      expect.objectContaining({
        action: 'UPDATE',
        entityType: 'SiteSettings',
        entityId: '1',
        adminName: 'Super Admin',
      }),
    );
    expect(await prisma.siteSettings.count()).toBe(1);
  });

  it('PUT again updates the same single row', async () => {
    await request(app).put(base).set(superAuth).send(full).expect(200);
    await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, phone: '01711-000000' })
      .expect(200);
    expect(await prisma.siteSettings.count()).toBe(1);
    expect((await request(app).get('/api/site-settings')).body.phone).toBe('01711-000000');
    expect(await prisma.auditLog.count()).toBe(2);
  });

  it('a partial body only changes what it names (merge)', async () => {
    await request(app).put(base).set(superAuth).send(full).expect(200);
    const res = await request(app)
      .put(base)
      .set(superAuth)
      .send({ tagline: { en: 'New', bn: 'নতুন' } });
    expect(res.status).toBe(200);
    expect(res.body.tagline).toEqual({ en: 'New', bn: 'নতুন' });
    expect(res.body.schoolName).toEqual(full.schoolName);
    expect(res.body.phone).toBe(full.phone);
    expect(res.body.social).toEqual(full.social);
  });

  it('social links merge key by key and "" removes a link', async () => {
    await request(app).put(base).set(superAuth).send(full).expect(200);
    const one = await request(app)
      .put(base)
      .set(superAuth)
      .send({ social: { facebook: 'https://facebook.com/new' } });
    expect(one.body.social).toEqual({
      facebook: 'https://facebook.com/new',
      youtube: 'https://youtube.com/smsc',
    });
    const removed = await request(app)
      .put(base)
      .set(superAuth)
      .send({ social: { youtube: '' } });
    expect(removed.body.social).toEqual({ facebook: 'https://facebook.com/new' });
  });

  it('optional fields can be cleared with empty values', async () => {
    await request(app).put(base).set(superAuth).send(full).expect(200);
    const res = await request(app)
      .put(base)
      .set(superAuth)
      .send({
        tagline: { en: '', bn: '' },
        officeHours: null,
        mapEmbedUrl: '',
        address: { en: '', bn: '' },
      });
    expect(res.status).toBe(200);
    expect(res.body.tagline).toEqual({ en: '', bn: '' });
    expect(res.body.officeHours).toEqual({ en: '', bn: '' });
    expect(res.body.mapEmbedUrl).toBe('');
    const row = await prisma.siteSettings.findUnique({ where: { id: 1 } });
    expect(row?.tagline).toBeNull();
    expect(row?.mapEmbedUrl).toBeNull();
  });

  it('the school name is needed in both languages (422 bothLanguages)', async () => {
    const res = await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, schoolName: { en: 'SMSC', bn: '  ' } });
    expect(res.status).toBe(422);
    expect(detailsOf(res)).toEqual([{ field: 'schoolName.bn', code: 'bothLanguages' }]);
    expect(await prisma.siteSettings.count()).toBe(0);
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('phone and email are required, email must be well formed', async () => {
    const noPhone = await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, phone: '' });
    expect(noPhone.status).toBe(400);
    expect(detailsOf(noPhone)).toEqual([{ field: 'phone', code: 'required' }]);

    const noEmail = await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, email: '' });
    expect(detailsOf(noEmail)).toEqual([{ field: 'email', code: 'required' }]);

    const badEmail = await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, email: 'not-an-email' });
    expect(badEmail.status).toBe(400);
    expect(detailsOf(badEmail)).toEqual([{ field: 'email', code: 'email' }]);

    // The very first save must supply phone and email: there is nothing stored to merge with.
    const first = await request(app)
      .put(base)
      .set(superAuth)
      .send({ tagline: { en: 'x', bn: 'y' } });
    expect(first.status).toBe(400);
    expect(detailsOf(first)).toEqual(
      expect.arrayContaining([
        { field: 'phone', code: 'required' },
        { field: 'email', code: 'required' },
      ]),
    );
    expect(await prisma.siteSettings.count()).toBe(0);
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('validates URLs: the map must be https, social links http(s), the logo a safe URL', async () => {
    for (const patch of [
      { mapEmbedUrl: 'http://maps.example/embed' },
      { mapEmbedUrl: 'javascript:alert(1)' },
      { social: { facebook: 'javascript:alert(1)' } },
      { social: { youtube: 'ftp://x.example' } },
      { logo: 'javascript:alert(1)' },
    ]) {
      const res = await request(app)
        .put(base)
        .set(superAuth)
        .send({ ...full, ...patch });
      expect(res.status).toBe(400);
      expect(detailsOf(res)[0].code).toBe('invalid');
    }
    expect(await prisma.siteSettings.count()).toBe(0);
  });

  it('caps the phone length and strips angle brackets', async () => {
    const long = await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, phone: '0'.repeat(21) });
    expect(long.status).toBe(400);
    expect(detailsOf(long)).toEqual([{ field: 'phone', code: 'maxLength' }]);

    const res = await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, phone: '<01919>' });
    expect(res.body.phone).toBe('01919');
  });

  it('ignores keys it does not know (no id, no updatedAt from the client)', async () => {
    const res = await request(app)
      .put(base)
      .set(superAuth)
      .send({ ...full, id: 5, updatedAt: '2000-01-01', extra: 'x' });
    expect(res.status).toBe(200);
    expect(res.body.extra).toBeUndefined();
    expect((await prisma.siteSettings.findUnique({ where: { id: 1 } }))?.id).toBe(1);
  });
});
