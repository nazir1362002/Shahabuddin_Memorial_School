import request from 'supertest';
import { ASSIGNABLE_MODULES } from '../src/config/modules';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { MemoryDriver } from '../src/storage/memory.driver';
import { setStorage } from '../src/storage/storage';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';
import { truncateAll } from './helpers/db';
import {
  bi,
  day,
  makeAlbum,
  makeClass,
  makeImage,
  makeResource,
  makeResult,
  makeSection,
} from './helpers/content';

setStorage(new MemoryDriver());
const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });
const NOT_A_ROW = '99999999-9999-4999-8999-999999999999';

let superAuth: Record<string, string>;
let classId: string;
const authFor = async (email: string, modules: string[]) =>
  bearer(tokenFor(await makeAdmin({ email, modules })));

beforeEach(async () => {
  await truncateAll();
  superAuth = bearer(
    tokenFor(
      await makeAdmin({
        email: 'super@test.example',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        modules: ['*'],
      }),
    ),
  );
  classId = (await makeClass((await makeSection()).id)).id;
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

const file = { name: 'result.pdf', url: '/assets/sample.pdf', size: 1000 };
const resultBody = () => ({
  kind: 'result',
  title: bi('Annual Result', 'বার্ষিক ফলাফল'),
  year: '2026',
  exam: 'annual',
  classId,
  file,
  date: '2026-10-30',
});
const resourceBody = () => ({
  kind: 'resource',
  title: bi('Syllabus', 'সিলেবাস'),
  category: 'syllabus',
  file,
  date: '2026-01-05',
});

/* ------------------------------------------------------------------------------------------
 * Documents: public
 * ---------------------------------------------------------------------------------------- */

describe('public: documents', () => {
  it('lists published documents only, newest date first, in the mock shapes', async () => {
    await makeResult(classId, { date: day('2026-07-20'), exam: 'half-yearly' });
    await makeResult(classId, { date: day('2026-10-30') });
    await makeResource();
    await makeResult(classId, { status: 'DRAFT' });
    await makeResource({ status: 'DRAFT' });

    const res = await request(app).get('/api/documents');
    expect(res.status).toBe(200);
    expect(res.headers['x-total-count']).toBe('3');
    expect(res.body.map((d: { date: string }) => d.date)).toEqual([
      '2026-10-30',
      '2026-07-20',
      '2026-01-05',
    ]);

    const result = res.body[0];
    expect(result).toEqual({
      id: expect.any(String),
      kind: 'result',
      title: { en: 'Annual Result', bn: 'বার্ষিক ফলাফল' },
      year: '2026', // a string, like the mock
      exam: 'annual',
      classId,
      file: { name: 'result.pdf', url: '/assets/sample.pdf', size: 1000 },
      date: '2026-10-30',
      status: 'PUBLISHED',
    });
    const resource = res.body[2];
    expect(resource).toEqual({
      id: expect.any(String),
      kind: 'resource',
      title: { en: 'Syllabus', bn: 'সিলেবাস' },
      category: 'syllabus',
      file: { name: 'syllabus.pdf', url: '/assets/sample.pdf', size: 1000 },
      date: '2026-01-05',
      status: 'PUBLISHED',
    });
  });

  it('filters by kind, year, exam, classId and category', async () => {
    const other = (await makeClass((await makeSection({ name: bi('Sec', 'বিভাগ') })).id)).id;
    await makeResult(classId, { year: 2026, exam: 'annual' });
    await makeResult(classId, { year: 2025, exam: 'annual' });
    await makeResult(other, { year: 2026, exam: 'half-yearly' });
    await makeResource({ category: 'syllabus' });
    await makeResource({ category: 'form' });

    const get = async (query: Record<string, string>) =>
      (await request(app).get('/api/documents').query(query)).body;
    expect(await get({ kind: 'result' })).toHaveLength(3);
    expect(await get({ kind: 'resource' })).toHaveLength(2);
    expect(await get({ kind: 'result', year: '2026' })).toHaveLength(2);
    expect(await get({ kind: 'result', exam: 'half-yearly' })).toHaveLength(1);
    expect(await get({ kind: 'result', classId: other })).toHaveLength(1);
    expect(await get({ kind: 'result', year: '2026', exam: 'annual', classId })).toHaveLength(1);
    expect(await get({ kind: 'resource', category: 'form' })).toHaveLength(1);
    expect((await request(app).get('/api/documents').query({ kind: 'other' })).status).toBe(400);
    expect((await request(app).get('/api/documents').query({ classId: 'x' })).status).toBe(400);
  });

  it('a draft id is 404', async () => {
    const draft = await makeResource({ status: 'DRAFT' });
    const live = await makeResource();
    expect((await request(app).get(`/api/documents/${draft.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/documents/${live.id}`)).status).toBe(200);
  });
});

/* ------------------------------------------------------------------------------------------
 * Documents: the results / downloads module split
 * ---------------------------------------------------------------------------------------- */

describe('admin: documents module protection (results vs downloads)', () => {
  const base = '/api/admin/documents';

  it('401 without a token; 403 for an admin with neither module', async () => {
    expect((await request(app).get(base)).status).toBe(401);
    expect((await request(app).post(base).send({})).status).toBe(401);

    const none = await authFor(
      'none@test.example',
      ASSIGNABLE_MODULES.filter((m) => m !== 'results' && m !== 'downloads'),
    );
    const doc = await makeResource();
    const calls = [
      request(app).get(base).set(none),
      request(app).get(`${base}/${doc.id}`).set(none),
      request(app).post(base).set(none).send(resourceBody()),
      request(app).patch(`${base}/${doc.id}`).set(none).send({}),
      request(app).delete(`${base}/${doc.id}`).set(none),
      request(app).post(`${base}/${doc.id}/publish`).set(none),
      request(app).post(`${base}/${doc.id}/unpublish`).set(none),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(403);
    expect(await prisma.schoolDocument.count()).toBe(1);
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('a `results` admin handles results only', async () => {
    const auth = await authFor('results@test.example', ['results']);
    const result = await makeResult(classId);
    const resource = await makeResource();

    // The list defaults to what they may see; asking for the other kind is refused.
    const list = await request(app).get(base).set(auth);
    expect(list.status).toBe(200);
    expect(list.body.map((d: { id: string }) => d.id)).toEqual([result.id]);
    expect((await request(app).get(base).query({ kind: 'resource' }).set(auth)).status).toBe(403);
    expect((await request(app).get(base).query({ kind: 'result' }).set(auth)).status).toBe(200);

    expect((await request(app).get(`${base}/${result.id}`).set(auth)).status).toBe(200);
    for (const res of await Promise.all([
      request(app).get(`${base}/${resource.id}`).set(auth),
      request(app).patch(`${base}/${resource.id}`).set(auth).send({ date: '2026-02-02' }),
      request(app).delete(`${base}/${resource.id}`).set(auth),
      request(app).post(`${base}/${resource.id}/publish`).set(auth),
      request(app).post(`${base}/${resource.id}/unpublish`).set(auth),
      request(app).post(base).set(auth).send(resourceBody()),
    ])) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    expect(await prisma.schoolDocument.count()).toBe(2);
    expect(await prisma.auditLog.count()).toBe(0);

    const created = await request(app).post(base).set(auth).send(resultBody());
    expect(created.status).toBe(201);
  });

  it('a `downloads` admin handles downloads only', async () => {
    const auth = await authFor('downloads@test.example', ['downloads']);
    const result = await makeResult(classId);
    const resource = await makeResource();

    const list = await request(app).get(base).set(auth);
    expect(list.body.map((d: { id: string }) => d.id)).toEqual([resource.id]);
    expect((await request(app).get(`${base}/${result.id}`).set(auth)).status).toBe(403);
    expect((await request(app).post(base).set(auth).send(resultBody())).status).toBe(403);
    expect((await request(app).delete(`${base}/${result.id}`).set(auth)).status).toBe(403);
    expect((await request(app).post(base).set(auth).send(resourceBody())).status).toBe(201);
  });

  it('an admin with both modules and the Super Admin see everything', async () => {
    await makeResult(classId);
    await makeResource();
    const both = await authFor('both@test.example', ['results', 'downloads']);
    expect((await request(app).get(base).set(both)).body).toHaveLength(2);
    expect((await request(app).get(base).set(superAuth)).body).toHaveLength(2);
  });
});

/* ------------------------------------------------------------------------------------------
 * Documents: rules
 * ---------------------------------------------------------------------------------------- */

describe('admin: documents rules', () => {
  const base = '/api/admin/documents';

  it('creates a result and a download as drafts, publishes, audits', async () => {
    const result = await request(app).post(base).set(superAuth).send(resultBody());
    expect(result.status).toBe(201);
    expect(result.body).toEqual(
      expect.objectContaining({
        kind: 'result',
        year: '2026',
        exam: 'annual',
        classId,
        status: 'DRAFT',
      }),
    );
    expect(result.body.category).toBeUndefined();
    const stored = await prisma.schoolDocument.findUnique({ where: { id: result.body.id } });
    expect(stored).toEqual(expect.objectContaining({ year: 2026, category: null }));

    const resource = await request(app).post(base).set(superAuth).send(resourceBody());
    expect(resource.status).toBe(201);
    expect(resource.body.year).toBeUndefined();
    const stored2 = await prisma.schoolDocument.findUnique({ where: { id: resource.body.id } });
    expect(stored2).toEqual(
      expect.objectContaining({ year: null, exam: null, classId: null, category: 'syllabus' }),
    );

    await request(app).post(`${base}/${result.body.id}/publish`).set(superAuth).expect(200);
    expect((await request(app).get(`/api/documents/${result.body.id}`)).status).toBe(200);
    await request(app).post(`${base}/${result.body.id}/unpublish`).set(superAuth).expect(200);
    expect((await request(app).get(`/api/documents/${result.body.id}`)).status).toBe(404);
    expect(await actionsFor(result.body.id)).toEqual(['CREATE', 'PUBLISH', 'UNPUBLISH']);
  });

  it('a result needs year, exam and class; a download needs a category (400 required)', async () => {
    const { year, exam, classId: _c, ...rest } = resultBody();
    void year;
    void exam;
    void _c;
    const result = await request(app).post(base).set(superAuth).send(rest);
    expect(result.status).toBe(400);
    expect(detailsOf(result)).toEqual(
      expect.arrayContaining([
        { field: 'year', code: 'required' },
        { field: 'exam', code: 'required' },
        { field: 'classId', code: 'required' },
      ]),
    );

    const { category, ...noCategory } = resourceBody();
    void category;
    const resource = await request(app).post(base).set(superAuth).send(noCategory);
    expect(detailsOf(resource)).toEqual([{ field: 'category', code: 'required' }]);
    expect(await prisma.schoolDocument.count()).toBe(0);
  });

  it('kind, date and file are required (a file is needed even for a draft)', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ title: bi('x', 'ক') });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual(
      expect.arrayContaining([
        { field: 'kind', code: 'required' },
        { field: 'date', code: 'required' },
        { field: 'file', code: 'required' },
      ]),
    );
    const nullFile = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...resourceBody(), file: null });
    expect(detailsOf(nullFile)).toEqual([{ field: 'file', code: 'required' }]);
  });

  it('title: one language for a draft, both to publish (422 bothLanguages)', async () => {
    const draft = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...resourceBody(), title: { en: 'Only English' } });
    expect(draft.status).toBe(201);
    const blocked = await request(app).post(`${base}/${draft.body.id}/publish`).set(superAuth);
    expect(blocked.status).toBe(422);
    expect(detailsOf(blocked)).toEqual([{ field: 'title.bn', code: 'bothLanguages' }]);

    const direct = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...resourceBody(), title: { en: 'x' }, status: 'PUBLISHED' });
    expect(direct.status).toBe(422);
  });

  it('rejects unknown classes, exams, categories, kinds and years', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...resultBody(), classId: NOT_A_ROW }, 'classId'],
      [{ ...resultBody(), classId: 'abc' }, 'classId'],
      [{ ...resultBody(), exam: 'weekly' }, 'exam'],
      [{ ...resultBody(), year: 'abcd' }, 'year'],
      [{ ...resultBody(), year: 1800 }, 'year'],
      [{ ...resourceBody(), category: 'memes' }, 'category'],
      [{ ...resourceBody(), kind: 'poster' }, 'kind'],
      [
        { ...resourceBody(), file: { name: 'a.pdf', url: 'javascript:alert(1)', size: 1 } },
        'file.url',
      ],
    ];
    for (const [body, field] of cases) {
      const res = await request(app).post(base).set(superAuth).send(body);
      expect(res.status).toBe(400);
      expect(detailsOf(res).map((d) => d.field)).toContain(field);
    }
    expect(await prisma.schoolDocument.count()).toBe(0);
  });

  it('the year may be a number or a numeric string; the API always answers a string', async () => {
    const a = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...resultBody(), year: 2025 });
    expect(a.body.year).toBe('2025');
    const b = await request(app)
      .post(base)
      .set(superAuth)
      .send({ ...resultBody(), year: '2024' });
    expect(b.body.year).toBe('2024');
  });

  it('a document cannot change kind', async () => {
    const doc = await makeResource();
    const res = await request(app)
      .patch(`${base}/${doc.id}`)
      .set(superAuth)
      .send({ kind: 'result' });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual([{ field: 'kind', code: 'invalid' }]);
    // Sending its own kind again (the frontend sends the whole object) is fine.
    expect(
      (await request(app).patch(`${base}/${doc.id}`).set(superAuth).send({ kind: 'resource' }))
        .status,
    ).toBe(200);
  });

  it('PATCH changes only what it names, and the file can be replaced', async () => {
    const doc = await makeResult(classId);
    const res = await request(app)
      .patch(`${base}/${doc.id}`)
      .set(superAuth)
      .send({ exam: 'model-test', file: { name: 'new.pdf', url: '/assets/new.pdf', size: 5 } });
    expect(res.status).toBe(200);
    expect(res.body.exam).toBe('model-test');
    expect(res.body.year).toBe('2026');
    expect(res.body.file).toEqual({ name: 'new.pdf', url: '/assets/new.pdf', size: 5 });
  });

  it('admin list: filters by status, kind and q; delete is audited', async () => {
    await makeResource({ title: bi('Exam Routine', 'পরীক্ষার রুটিন'), category: 'routine' });
    const draft = await makeResource({
      status: 'DRAFT',
      title: bi('Old Form', 'পুরনো ফর্ম'),
      category: 'form',
    });
    expect(
      (await request(app).get(base).query({ status: 'DRAFT' }).set(superAuth)).body,
    ).toHaveLength(1);
    expect((await request(app).get(base).query({ q: 'routine' }).set(superAuth)).body).toHaveLength(
      1,
    );
    expect(
      (await request(app).get(base).query({ kind: 'result' }).set(superAuth)).body,
    ).toHaveLength(0);
    expect((await request(app).delete(`${base}/${draft.id}`).set(superAuth)).status).toBe(200);
    expect(await actionsFor(draft.id)).toEqual(['DELETE']);
  });
});

/* ------------------------------------------------------------------------------------------
 * Gallery: public
 * ---------------------------------------------------------------------------------------- */

describe('public: gallery', () => {
  it('lists published albums only, filters by category, honours limit', async () => {
    await makeAlbum({ title: bi('Sports', 'খেলা'), category: 'sports' });
    await makeAlbum({ title: bi('Campus', 'ক্যাম্পাস'), category: 'campus' });
    await makeAlbum({ title: bi('Hidden', 'গোপন'), status: 'DRAFT' });

    const all = await request(app).get('/api/gallery/albums');
    expect(all.status).toBe(200);
    expect(all.body).toHaveLength(2);
    expect(all.body[0]).toEqual({
      id: expect.any(String),
      title: { en: 'Sports', bn: 'খেলা' },
      category: 'sports',
      cover: '/assets/placeholder.jpg',
      status: 'PUBLISHED',
    });
    expect(
      (await request(app).get('/api/gallery/albums').query({ category: 'campus' })).body,
    ).toHaveLength(1);
    expect((await request(app).get('/api/gallery/albums').query({ limit: 1 })).body).toHaveLength(
      1,
    );
    expect((await request(app).get('/api/gallery/albums').query({ category: 'zoo' })).status).toBe(
      400,
    );
  });

  it('an album page carries its images; a draft album is 404', async () => {
    const album = await makeAlbum();
    await makeImage(album.id, { caption: bi('One', 'এক'), src: '/assets/1.jpg' });
    await makeImage(album.id, { caption: bi('Two', 'দুই'), src: '/assets/2.jpg' });
    const draft = await makeAlbum({ status: 'DRAFT' });
    await makeImage(draft.id);

    const res = await request(app).get(`/api/gallery/albums/${album.id}`);
    expect(res.status).toBe(200);
    expect(res.body.title.en).toBe('Sports Day');
    expect(res.body.images).toEqual([
      {
        id: expect.any(String),
        albumId: album.id,
        caption: { en: 'One', bn: 'এক' },
        src: '/assets/1.jpg',
      },
      {
        id: expect.any(String),
        albumId: album.id,
        caption: { en: 'Two', bn: 'দুই' },
        src: '/assets/2.jpg',
      },
    ]);
    expect((await request(app).get(`/api/gallery/albums/${draft.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/gallery/albums/${NOT_A_ROW}`)).status).toBe(404);
  });

  it('images are public only while their album is published', async () => {
    const live = await makeAlbum();
    const hidden = await makeAlbum({ status: 'DRAFT' });
    const shown = await makeImage(live.id);
    const secret = await makeImage(hidden.id);

    const list = await request(app).get('/api/gallery/images');
    expect(list.body.map((i: { id: string }) => i.id)).toEqual([shown.id]);
    expect((await request(app).get(`/api/gallery/images/${secret.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/gallery/images/${shown.id}`)).status).toBe(200);

    // Publishing the album is the single switch that exposes its images.
    await request(app)
      .post(`/api/admin/gallery/albums/${hidden.id}/publish`)
      .set(superAuth)
      .expect(200);
    expect((await request(app).get('/api/gallery/images')).body).toHaveLength(2);
    await request(app)
      .post(`/api/admin/gallery/albums/${live.id}/unpublish`)
      .set(superAuth)
      .expect(200);
    expect(
      (await request(app).get('/api/gallery/images')).body.map((i: { id: string }) => i.id),
    ).toEqual([secret.id]);
  });
});

/* ------------------------------------------------------------------------------------------
 * Gallery: admin
 * ---------------------------------------------------------------------------------------- */

describe('admin: gallery module protection', () => {
  for (const segment of ['gallery/albums', 'gallery/images']) {
    const base = `/api/admin/${segment}`;
    it(`${segment}: 401 without a token, 403 without the gallery module`, async () => {
      const others = await authFor(
        `others-${segment.replace('/', '-')}@test.example`,
        ASSIGNABLE_MODULES.filter((m) => m !== 'gallery'),
      );
      const calls = (auth: Record<string, string>) => [
        request(app).get(base).set(auth),
        request(app).post(base).set(auth).send({}),
        request(app).get(`${base}/${NOT_A_ROW}`).set(auth),
        request(app).patch(`${base}/${NOT_A_ROW}`).set(auth).send({}),
        request(app).delete(`${base}/${NOT_A_ROW}`).set(auth),
      ];
      for (const res of await Promise.all(calls({}))) expect(res.status).toBe(401);
      for (const res of await Promise.all(calls(others))) expect(res.status).toBe(403);
      const ok = await authFor(`gallery-${segment.replace('/', '-')}@test.example`, ['gallery']);
      expect((await request(app).get(base).set(ok)).status).toBe(200);
      expect(await prisma.auditLog.count()).toBe(0);
    });
  }
});

describe('admin: gallery albums', () => {
  const base = '/api/admin/gallery/albums';

  it('creates a draft, needs both languages to publish, audits', async () => {
    const created = await request(app)
      .post(base)
      .set(superAuth)
      .send({
        title: { en: 'Annual Sports' },
        category: 'sports',
        cover: '/assets/placeholder.jpg',
      });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('DRAFT');

    const blocked = await request(app).post(`${base}/${created.body.id}/publish`).set(superAuth);
    expect(blocked.status).toBe(422);
    expect(detailsOf(blocked)).toEqual([{ field: 'title.bn', code: 'bothLanguages' }]);

    await request(app)
      .patch(`${base}/${created.body.id}`)
      .set(superAuth)
      .send({ title: { en: 'Annual Sports', bn: 'বার্ষিক ক্রীড়া' } })
      .expect(200);
    await request(app).post(`${base}/${created.body.id}/publish`).set(superAuth).expect(200);
    expect(await actionsFor(created.body.id)).toEqual(['CREATE', 'UPDATE', 'PUBLISH']);
  });

  it('needs a known category; a title in at least one language', async () => {
    const noCategory = await request(app)
      .post(base)
      .set(superAuth)
      .send({ title: bi('a', 'ক') });
    expect(detailsOf(noCategory)).toEqual([{ field: 'category', code: 'required' }]);
    const bad = await request(app)
      .post(base)
      .set(superAuth)
      .send({ title: bi('a', 'ক'), category: 'zoo' });
    expect(detailsOf(bad)).toEqual([{ field: 'category', code: 'invalid' }]);
    const noTitle = await request(app).post(base).set(superAuth).send({ category: 'sports' });
    expect(detailsOf(noTitle)).toEqual([{ field: 'title.en', code: 'required' }]);
  });

  it('refuses unsafe cover URLs', async () => {
    const res = await request(app)
      .post(base)
      .set(superAuth)
      .send({ title: bi('a', 'ক'), category: 'sports', cover: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    expect(detailsOf(res)).toEqual([{ field: 'cover', code: 'invalid' }]);
  });

  it('deleting an album deletes its images', async () => {
    const album = await makeAlbum();
    await makeImage(album.id);
    await makeImage(album.id);
    await request(app).delete(`${base}/${album.id}`).set(superAuth).expect(200);
    expect(await prisma.galleryImage.count()).toBe(0);
    expect(await actionsFor(album.id)).toEqual(['DELETE']);
  });
});

describe('admin: gallery images', () => {
  const base = '/api/admin/gallery/images';

  it('adds an image to an album (a draft album too), edits it, deletes it', async () => {
    const album = await makeAlbum({ status: 'DRAFT' });
    const created = await request(app)
      .post(base)
      .set(superAuth)
      .send({ albumId: album.id, caption: bi('Race', 'দৌড়'), src: '/assets/race.jpg' });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      albumId: album.id,
      caption: { en: 'Race', bn: 'দৌড়' },
      src: '/assets/race.jpg',
    });
    expect(created.body.status).toBeUndefined(); // images have no status of their own

    const list = await request(app).get(base).query({ albumId: album.id }).set(superAuth);
    expect(list.body).toHaveLength(1); // the admin sees images of a draft album

    const patched = await request(app)
      .patch(`${base}/${created.body.id}`)
      .set(superAuth)
      .send({ caption: bi('Relay', 'রিলে') });
    expect(patched.body.caption.en).toBe('Relay');
    expect((await request(app).delete(`${base}/${created.body.id}`).set(superAuth)).status).toBe(
      200,
    );
    expect(await actionsFor(created.body.id)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
  });

  it('needs an existing album and a file; the caption is optional', async () => {
    const album = await makeAlbum();
    const none = await request(app).post(base).set(superAuth).send({});
    expect(detailsOf(none)).toEqual(
      expect.arrayContaining([
        { field: 'albumId', code: 'required' },
        { field: 'src', code: 'required' },
      ]),
    );
    const unknown = await request(app)
      .post(base)
      .set(superAuth)
      .send({ albumId: NOT_A_ROW, src: '/assets/a.jpg' });
    expect(detailsOf(unknown)).toEqual([{ field: 'albumId', code: 'invalid' }]);
    const noCaption = await request(app)
      .post(base)
      .set(superAuth)
      .send({ albumId: album.id, src: '/assets/a.jpg' });
    expect(noCaption.status).toBe(201);
    expect(noCaption.body.caption).toEqual({ en: '', bn: '' });
    const badUrl = await request(app)
      .post(base)
      .set(superAuth)
      .send({ albumId: album.id, src: 'data:image/png;base64,AAAA' });
    expect(detailsOf(badUrl)).toEqual([{ field: 'src', code: 'invalid' }]);
  });

  it('has no publish route and cannot be moved to an unknown album', async () => {
    const album = await makeAlbum();
    const image = await makeImage(album.id);
    expect((await request(app).post(`${base}/${image.id}/publish`).set(superAuth)).status).toBe(
      404,
    );
    const move = await request(app)
      .patch(`${base}/${image.id}`)
      .set(superAuth)
      .send({ albumId: NOT_A_ROW });
    expect(move.status).toBe(400);
  });
});
