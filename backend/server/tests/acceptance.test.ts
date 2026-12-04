/**
 * Acceptance list of plan section 3.2, driven only through HTTP like the real frontend:
 *   1. an admin signs in with a real password
 *   2. a Content Admin with only "notices" runs the whole notice life cycle (with a PDF) and gets 403
 *      everywhere else
 *   3. an inactive account cannot sign in
 *   4. published content is public, every draft is 404
 *   5. visitors submit both forms and they appear in Enquiries as NEW
 *   6. every write shows in the activity log (admin, action, entity type, entity id)
 *   7. site settings changes show up publicly
 */
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { MemoryDriver } from '../src/storage/memory.driver';
import { setStorage } from '../src/storage/storage';
import { PASSWORD, bearer, loginAs, makeAdmin, refreshCookie } from './helpers/auth';
import {
  bi,
  files,
  makeAlbum,
  makeClass,
  makeEvent,
  makeImage,
  makeNews,
  makeNotice,
  makePage,
  makeResource,
  makeResult,
  makeSection,
  seedCategories,
} from './helpers/content';
import { truncateAll } from './helpers/db';

const memory = new MemoryDriver();
setStorage(memory);
const app = createApp({
  loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 },
  formLimitPerHour: 1000,
});
const NOT_A_ROW = '99999999-9999-4999-8999-999999999999';

beforeEach(async () => {
  await truncateAll();
  memory.reset();
  await seedCategories();
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

describe('acceptance: the school site end to end', () => {
  it('sign-in, session renewal and sign-out use real passwords and a rotating refresh cookie', async () => {
    await makeAdmin({
      email: 'head@test.example',
      name: 'Head Admin',
      role: 'SUPER_ADMIN',
      modules: ['*'],
    });

    const wrong = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: 'head@test.example', password: 'Wrong-Password-1' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');

    const { res, token, cookie } = await loginAs(app, 'head@test.example');
    expect(res.status).toBe(200);
    expect(res.body.admin).toMatchObject({ email: 'head@test.example', role: 'SUPER_ADMIN' });
    expect(res.body.admin.passwordHash).toBeUndefined();
    expect(cookie).toBeTruthy();
    expect(String(res.headers['set-cookie'])).toMatch(/HttpOnly/i);

    expect((await request(app).get('/api/admin/auth/me').set(bearer(token))).status).toBe(200);

    const refreshed = await request(app).post('/api/admin/auth/refresh').set('Cookie', cookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toBeTruthy();
    const next = refreshCookie(refreshed)!;
    expect(next).not.toBe(cookie); // rotated

    // The old cookie is now a reuse attempt and the whole session family dies.
    expect((await request(app).post('/api/admin/auth/refresh').set('Cookie', cookie)).status).toBe(
      401,
    );
    expect((await request(app).post('/api/admin/auth/refresh').set('Cookie', next)).status).toBe(
      401,
    );
  });

  it('an inactive account cannot sign in, and gets the same message as a wrong password', async () => {
    await makeAdmin({ email: 'off@test.example', active: false });
    const res = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: 'off@test.example', password: PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('a Content Admin with only "notices" runs a notice with a PDF from draft to delete and is 403 elsewhere', async () => {
    await makeAdmin({
      email: 'boss@test.example',
      name: 'Boss',
      role: 'SUPER_ADMIN',
      modules: ['*'],
    });
    const boss = bearer((await loginAs(app, 'boss@test.example')).token);

    // The Super Admin creates the account with a temporary password (no e-mail service needed).
    const created = await request(app)
      .post('/api/admin/admins')
      .set(boss)
      .send({
        name: 'Notice Editor',
        email: 'editor@test.example',
        role: 'CONTENT_ADMIN',
        modules: ['notices'],
        active: true,
        password: 'Temporary-Pass-1',
      });
    expect(created.status).toBe(201);

    // First sign-in: nothing works until the temporary password is replaced.
    const first = await loginAs(app, 'editor@test.example', 'Temporary-Pass-1');
    expect(first.res.status).toBe(200);
    expect(first.res.body.admin.mustChangePassword).toBe(true);
    const blocked = await request(app).get('/api/admin/notices').set(bearer(first.token));
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const changed = await request(app)
      .post('/api/admin/auth/change-password')
      .set(bearer(first.token))
      .send({ currentPassword: 'Temporary-Pass-1', newPassword: 'My-Own-Password-9' });
    expect(changed.status).toBe(200);
    const editor = bearer(changed.body.accessToken);

    // Upload the PDF, then create the notice as a draft with it attached.
    const upload = await request(app)
      .post('/api/admin/uploads')
      .set(editor)
      .field('context', 'attachment')
      .attach('file', files.pdf(2048), {
        filename: 'Exam Routine.pdf',
        contentType: 'application/pdf',
      });
    expect(upload.status).toBe(201);
    expect(Object.keys(upload.body).sort()).toEqual(['name', 'size', 'url']);

    const draft = await request(app)
      .post('/api/admin/notices')
      .set(editor)
      .send({
        title: bi('Exam routine', 'পরীক্ষার রুটিন'),
        categoryId: 'exam',
        date: '2026-11-10',
        attachment: upload.body,
        status: 'DRAFT',
      });
    expect(draft.status).toBe(201);
    const id = draft.body.id as string;

    // A draft is invisible to the public.
    expect((await request(app).get(`/api/notices/${id}`)).status).toBe(404);
    expect((await request(app).get('/api/notices')).body).toEqual([]);

    // Edit, publish: now public, with its attachment.
    const edit = await request(app)
      .patch(`/api/admin/notices/${id}`)
      .set(editor)
      .send({ date: '2026-11-12' });
    expect(edit.status).toBe(200);
    const published = await request(app)
      .patch(`/api/admin/notices/${id}`)
      .set(editor)
      .send({ status: 'PUBLISHED' });
    expect(published.status).toBe(200);
    const visible = await request(app).get(`/api/notices/${id}`);
    expect(visible.status).toBe(200);
    expect(visible.body.attachment.url).toBe(upload.body.url);
    expect((await request(app).get('/api/notices')).body.map((n: { id: string }) => n.id)).toEqual([
      id,
    ]);

    // Unpublish hides it again; delete removes it (and its file).
    await request(app)
      .patch(`/api/admin/notices/${id}`)
      .set(editor)
      .send({ status: 'DRAFT' })
      .expect(200);
    expect((await request(app).get(`/api/notices/${id}`)).status).toBe(404);
    await request(app).delete(`/api/admin/notices/${id}`).set(editor).expect(200);
    expect(await prisma.notice.count()).toBe(0);
    expect(memory.deleted).toContain(upload.body.url);

    // 403 on every other module and on the Super Admin areas.
    for (const path of [
      '/api/admin/news',
      '/api/admin/events',
      '/api/admin/teachers',
      '/api/admin/leadership-members',
      '/api/admin/gallery/albums',
      '/api/admin/academic-sections',
      '/api/admin/pages',
      '/api/admin/achievements',
      '/api/admin/documents',
      '/api/admin/admission-enquiries',
      '/api/admin/contact-messages',
      '/api/admin/admins',
      '/api/admin/audit-logs',
      '/api/admin/site-settings',
    ]) {
      const res = await request(app).get(path).set(editor);
      expect([path, res.status]).toEqual([path, 403]);
    }
  });

  it('shows published content publicly and answers 404 for every draft', async () => {
    const cls = await makeClass((await makeSection()).id);
    const published = {
      notice: await makeNotice({ status: 'PUBLISHED' }),
      news: await makeNews({ status: 'PUBLISHED' }),
      event: await makeEvent({ status: 'PUBLISHED' }),
      album: await makeAlbum({ status: 'PUBLISHED' }),
      result: await makeResult(cls.id, { status: 'PUBLISHED' }),
      resource: await makeResource({ status: 'PUBLISHED' }),
      page: await makePage({ slug: 'history', status: 'PUBLISHED' }),
    };
    const draft = {
      notice: await makeNotice({ status: 'DRAFT', title: bi('Draft notice', 'খসড়া') }),
      news: await makeNews({ status: 'DRAFT', title: bi('Draft news', 'খসড়া') }),
      event: await makeEvent({ status: 'DRAFT', title: bi('Draft event', 'খসড়া') }),
      album: await makeAlbum({ status: 'DRAFT', title: bi('Draft album', 'খসড়া') }),
      resource: await makeResource({ status: 'DRAFT', title: bi('Draft file', 'খসড়া') }),
      page: await makePage({ slug: 'mission', status: 'DRAFT' }),
    };
    await makeImage(published.album.id);
    await makeImage(draft.album.id);

    const detail: Array<[string, string, string]> = [
      ['notices', published.notice.id, draft.notice.id],
      ['news', published.news.id, draft.news.id],
      ['events', published.event.id, draft.event.id],
      ['gallery/albums', published.album.id, draft.album.id],
    ];
    for (const [segment, ok, hidden] of detail) {
      expect([segment, (await request(app).get(`/api/${segment}/${ok}`)).status]).toEqual([
        segment,
        200,
      ]);
      expect([segment, (await request(app).get(`/api/${segment}/${hidden}`)).status]).toEqual([
        segment,
        404,
      ]);
      const list = (await request(app).get(`/api/${segment}`)).body as Array<{ id: string }>;
      expect(list.map((r) => r.id)).toEqual(expect.arrayContaining([ok]));
      expect(list.map((r) => r.id)).not.toContain(hidden);
    }

    expect((await request(app).get('/api/pages/history')).status).toBe(200);
    expect((await request(app).get('/api/pages/mission')).status).toBe(404);

    const docs = (await request(app).get('/api/documents')).body as Array<{ id: string }>;
    expect(docs.map((d) => d.id).sort()).toEqual(
      [published.result.id, published.resource.id].sort(),
    );

    // Gallery images follow their album: only the published album's image is public.
    const images = (await request(app).get('/api/gallery/images')).body as Array<{
      albumId: string;
    }>;
    expect(images.map((i) => i.albumId)).toEqual([published.album.id]);
  });

  it('stores both public forms as NEW, shows them in Enquiries and records every write in the activity log', async () => {
    const boss = await makeAdmin({
      email: 'boss@test.example',
      name: 'Boss',
      role: 'SUPER_ADMIN',
      modules: ['*'],
    });
    const auth = bearer((await loginAs(app, 'boss@test.example')).token);
    const cls = await makeClass((await makeSection()).id);

    await request(app)
      .post('/api/admission-enquiries')
      .send({
        name: 'Rahim Uddin',
        guardianName: 'Karim Uddin',
        phone: '+8801712345678',
        classApplied: cls.id,
      })
      .expect(201);
    await request(app)
      .post('/api/contact-messages')
      .send({
        name: 'Nadia Islam',
        email: 'nadia@example.com',
        subject: 'Fee question',
        message: 'How much is the admission fee?',
      })
      .expect(201);

    const adm = (await request(app).get('/api/admin/admission-enquiries').set(auth)).body;
    const msg = (await request(app).get('/api/admin/contact-messages').set(auth)).body;
    expect(adm).toHaveLength(1);
    expect(adm[0]).toMatchObject({ status: 'NEW', phone: '01712345678' });
    expect(msg).toHaveLength(1);
    expect(msg[0]).toMatchObject({ status: 'NEW', subject: 'Fee question' });

    await request(app)
      .patch(`/api/admin/admission-enquiries/${adm[0].id}`)
      .set(auth)
      .send({ status: 'REVIEWED' })
      .expect(200);
    expect(
      (await request(app).get(`/api/admin/admission-enquiries/${adm[0].id}`).set(auth)).body.status,
    ).toBe('REVIEWED');

    // A few more writes, then every one of them must be in the activity log.
    const notice = await request(app)
      .post('/api/admin/notices')
      .set(auth)
      .send({
        title: bi('Holiday', 'ছুটি'),
        categoryId: 'holiday',
        date: '2026-12-01',
        status: 'DRAFT',
      });
    await request(app)
      .patch(`/api/admin/notices/${notice.body.id}`)
      .set(auth)
      .send({ status: 'PUBLISHED' })
      .expect(200);
    await request(app)
      .patch(`/api/admin/notices/${notice.body.id}`)
      .set(auth)
      .send({ status: 'DRAFT' })
      .expect(200);
    await request(app).delete(`/api/admin/notices/${notice.body.id}`).set(auth).expect(200);

    const logs = (
      await request(app).get('/api/admin/audit-logs').set(auth).query({ entityId: notice.body.id })
    ).body as Array<{
      admin: string;
      action: string;
      entityType: string;
      entityId: string;
      timestamp: string;
    }>;
    expect(logs.map((l) => l.action).sort()).toEqual(['CREATE', 'DELETE', 'PUBLISH', 'UNPUBLISH']);
    for (const l of logs) {
      expect(l).toMatchObject({ admin: boss.name, entityType: 'Notice', entityId: notice.body.id });
      expect(new Date(l.timestamp).toString()).not.toBe('Invalid Date');
    }
    const status = (
      await request(app).get('/api/admin/audit-logs').set(auth).query({ entityId: adm[0].id })
    ).body;
    expect(
      status.map((l: { action: string; entityType: string }) => [l.action, l.entityType]),
    ).toEqual([['UPDATE', 'AdmissionEnquiry']]);

    // The dashboard summary counts what is new.
    const summary = (await request(app).get('/api/admin/summary').set(auth)).body;
    expect(summary.enquiries.new).toBe(1); // the contact message; the admission one is REVIEWED now
  });

  it('shows a site settings change publicly, and only a Super Admin may make it', async () => {
    await makeAdmin({ email: 'boss@test.example', role: 'SUPER_ADMIN', modules: ['*'] });
    const boss = bearer((await loginAs(app, 'boss@test.example')).token);
    const editor = bearer(
      (
        await loginAs(
          app,
          (await makeAdmin({ email: 'ed@test.example', modules: ['notices'] })).email,
        )
      ).token,
    );

    const before = (await request(app).get('/api/site-settings')).body;
    expect(before.schoolName).toBeTruthy(); // safe defaults when nothing is saved

    expect(
      (
        await request(app)
          .put('/api/admin/site-settings')
          .set(editor)
          .send({ phone: '01711111111' })
      ).status,
    ).toBe(403);

    const put = await request(app)
      .put('/api/admin/site-settings')
      .set(boss)
      .send({
        phone: '01711111111',
        email: 'Office@School.example',
        address: bi('Main Road, Town', 'মেইন রোড, শহর'),
      });
    expect(put.status).toBe(200);

    const after = (await request(app).get('/api/site-settings')).body;
    expect(after.phone).toBe('01711111111');
    expect(after.email).toBe('office@school.example');
    expect(after.address.en).toBe('Main Road, Town');
    expect(after.schoolName).toEqual(before.schoolName); // merge: untouched fields stay

    const log = (
      await request(app)
        .get('/api/admin/audit-logs')
        .set(boss)
        .query({ entityType: 'SiteSettings' })
    ).body;
    expect(log[0]).toMatchObject({ action: 'UPDATE', entityType: 'SiteSettings', entityId: '1' });
  });

  it('a limited admin gets a dashboard summary with only their modules, no 403', async () => {
    const editor = bearer(
      (
        await loginAs(
          app,
          (await makeAdmin({ email: 'ed@test.example', modules: ['notices'] })).email,
        )
      ).token,
    );
    await makeNotice({ status: 'PUBLISHED' });
    await makeNotice({ status: 'DRAFT' });
    const res = await request(app).get('/api/admin/summary').set(editor);
    expect(res.status).toBe(200);
    expect(res.body.notices).toMatchObject({ total: 2, published: 1, draft: 1 });
    expect(res.body.news).toBeUndefined();
    expect(res.body.recentActivity).toBeUndefined();
    // and the lookup lists a form needs are public, so no module is needed for them
    expect((await request(app).get('/api/classes')).status).toBe(200);
    expect((await request(app).get(`/api/admin/news/${NOT_A_ROW}`).set(editor)).status).toBe(403);
  });
});
