import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { truncateAdmins } from './helpers/db';
import { PASSWORD, bearer, makeAdmin, tokenFor } from './helpers/auth';

const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });
const ADMINS = '/api/admin/admins';

type Seeded = Awaited<ReturnType<typeof makeAdmin>>;
let sup: Seeded;
let content: Seeded;
let superAuth: Record<string, string>;
let contentAuth: Record<string, string>;

beforeEach(async () => {
  await truncateAdmins();
  sup = await makeAdmin({
    email: 'super@test.example',
    name: 'Super',
    role: 'SUPER_ADMIN',
    modules: ['*'],
  });
  content = await makeAdmin({
    email: 'content@test.example',
    name: 'Content Admin',
    modules: ['notices'],
  });
  superAuth = bearer(tokenFor(sup));
  contentAuth = bearer(tokenFor(content));
});

afterAll(async () => {
  await truncateAdmins();
  await prisma.$disconnect();
});

const validBody = (over: Record<string, unknown> = {}) => ({
  name: 'New Teacher',
  email: 'new@test.example',
  role: 'CONTENT_ADMIN',
  modules: ['notices', 'news'],
  password: 'Temp-Password-1',
  ...over,
});

describe('access control', () => {
  it('401 without a token', async () => {
    expect((await request(app).get(ADMINS)).status).toBe(401);
  });

  it('403 for a Content Admin on every admins route', async () => {
    const id = sup.id;
    const calls = [
      request(app).get(ADMINS).set(contentAuth),
      request(app).post(ADMINS).set(contentAuth).send(validBody()),
      request(app).get(`${ADMINS}/${id}`).set(contentAuth),
      request(app).patch(`${ADMINS}/${id}`).set(contentAuth).send({ name: 'Hacked' }),
      request(app).delete(`${ADMINS}/${id}`).set(contentAuth),
      request(app)
        .post(`${ADMINS}/${id}/reset-password`)
        .set(contentAuth)
        .send({ password: 'Temp-Password-1' }),
    ];
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(403);
    }
    const untouched = await prisma.admin.findUniqueOrThrow({ where: { id } });
    expect(untouched.name).toBe('Super');
  });
});

describe('GET /api/admin/admins', () => {
  it('returns a plain array with the profile fields only, and X-Total-Count', async () => {
    const res = await request(app).get(ADMINS).set(superAuth);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.headers['x-total-count']).toBe('2');
    expect(res.body[0]).toEqual({
      id: expect.any(String),
      name: expect.any(String),
      email: expect.any(String),
      role: expect.stringMatching(/^(SUPER_ADMIN|CONTENT_ADMIN)$/),
      modules: expect.any(Array),
      active: expect.any(Boolean),
    });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('filters with q on name or email', async () => {
    const res = await request(app).get(`${ADMINS}?q=content`).set(superAuth);
    expect(res.body.map((a: { email: string }) => a.email)).toEqual(['content@test.example']);
  });
});

describe('POST /api/admin/admins', () => {
  it('creates an admin with a temporary password that must be changed, and writes an audit row', async () => {
    const res = await request(app).post(ADMINS).set(superAuth).send(validBody());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'New Teacher',
      email: 'new@test.example',
      role: 'CONTENT_ADMIN',
      modules: ['notices', 'news'],
      active: true,
    });

    const row = await prisma.admin.findUniqueOrThrow({ where: { email: 'new@test.example' } });
    expect(row.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(row.mustChangePassword).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'CREATE', entityId: row.id },
    });
    expect(audit).toMatchObject({ entityType: 'Admin', adminId: sup.id, adminName: 'Super' });

    const login = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: 'new@test.example', password: 'Temp-Password-1' });
    expect(login.status).toBe(200);
    expect(login.body.admin.mustChangePassword).toBe(true);
  });

  it('409 on a duplicate email (case-insensitive)', async () => {
    const res = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ email: 'CONTENT@test.example' }));
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual([{ field: 'email', code: 'duplicate' }]);
  });

  it('400 with the field codes the form expects', async () => {
    const missing = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ password: undefined }));
    expect(missing.status).toBe(400);
    expect(missing.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'password', code: 'required' }]),
    );

    const short = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ password: 'short' }));
    expect(short.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'password', code: 'passwordTooShort' }]),
    );

    const badEmail = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ email: 'nope' }));
    expect(badEmail.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'email', code: 'email' }]),
    );
  });

  it('rejects unknown modules and the wildcard for a Content Admin', async () => {
    const unknown = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ modules: ['notices', 'nonsense'] }));
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'modules', code: 'invalidModule' }]),
    );

    const wildcard = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ modules: ['*'] }));
    expect(wildcard.status).toBe(400);
    expect(wildcard.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'modules', code: 'invalidModule' }]),
    );
  });

  it('gives a new Super Admin the wildcard regardless of the modules sent', async () => {
    const res = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ role: 'SUPER_ADMIN', email: 'boss@test.example', modules: ['notices'] }));
    expect(res.status).toBe(201);
    expect(res.body.modules).toEqual(['*']);
  });

  it('strips angle brackets from the name', async () => {
    const res = await request(app)
      .post(ADMINS)
      .set(superAuth)
      .send(validBody({ name: '<b>Bold</b> Name' }));
    expect(res.status).toBe(201);
    expect(res.body.name).not.toMatch(/[<>]/);
  });
});

describe('PATCH /api/admin/admins/:id', () => {
  it('updates name and modules (deduplicated) and writes an UPDATE audit row', async () => {
    const res = await request(app)
      .patch(`${ADMINS}/${content.id}`)
      .set(superAuth)
      .send({ name: 'Renamed', modules: ['news', 'news', 'gallery'] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Renamed', modules: ['news', 'gallery'] });

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'UPDATE', entityId: content.id },
    });
    expect(audit).toMatchObject({ adminId: sup.id });
  });

  it('promoting to Super Admin sets the wildcard', async () => {
    const res = await request(app)
      .patch(`${ADMINS}/${content.id}`)
      .set(superAuth)
      .send({ role: 'SUPER_ADMIN' });
    expect(res.status).toBe(200);
    expect(res.body.modules).toEqual(['*']);
  });

  it('deactivating revokes the refresh tokens', async () => {
    const login = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: 'content@test.example', password: PASSWORD });
    const cookie = login.headers['set-cookie'][0].split(';')[0];

    const res = await request(app)
      .patch(`${ADMINS}/${content.id}`)
      .set(superAuth)
      .send({ active: false });
    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);

    expect((await request(app).post('/api/admin/auth/refresh').set('Cookie', cookie)).status).toBe(
      401,
    );
    expect(
      (
        await request(app)
          .post('/api/admin/auth/login')
          .send({ email: 'content@test.example', password: PASSWORD })
      ).status,
    ).toBe(401);
  });

  it('409 on a duplicate email', async () => {
    const res = await request(app)
      .patch(`${ADMINS}/${content.id}`)
      .set(superAuth)
      .send({ email: 'super@test.example' });
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual([{ field: 'email', code: 'duplicate' }]);
  });

  it('409 CANNOT_MODIFY_SELF when changing your own role or active flag', async () => {
    const role = await request(app)
      .patch(`${ADMINS}/${sup.id}`)
      .set(superAuth)
      .send({ role: 'CONTENT_ADMIN' });
    expect(role.status).toBe(409);
    expect(role.body.error.code).toBe('CANNOT_MODIFY_SELF');

    const active = await request(app)
      .patch(`${ADMINS}/${sup.id}`)
      .set(superAuth)
      .send({ active: false });
    expect(active.status).toBe(409);
    expect(active.body.error.code).toBe('CANNOT_MODIFY_SELF');

    // renaming yourself is fine
    expect(
      (
        await request(app)
          .patch(`${ADMINS}/${sup.id}`)
          .set(superAuth)
          .send({ name: 'Super Renamed' })
      ).status,
    ).toBe(200);
  });

  it('never leaves the system without an active Super Admin', async () => {
    // A second super admin, then the first is deactivated, then the first (stale token) tries to
    // demote the only remaining super admin.
    const second = await makeAdmin({
      email: 'second@test.example',
      name: 'Second',
      role: 'SUPER_ADMIN',
      modules: ['*'],
    });
    await prisma.admin.update({ where: { id: sup.id }, data: { active: false } });

    const res = await request(app)
      .patch(`${ADMINS}/${second.id}`)
      .set(superAuth)
      .send({ role: 'CONTENT_ADMIN', modules: ['notices'] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAST_SUPER_ADMIN');
  });

  it('404 for unknown and malformed ids', async () => {
    expect(
      (
        await request(app)
          .patch(`${ADMINS}/33333333-3333-4333-8333-333333333333`)
          .set(superAuth)
          .send({ name: 'x' })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).patch(`${ADMINS}/not-a-uuid`).set(superAuth).send({ name: 'x' })).status,
    ).toBe(404);
  });
});

describe('DELETE /api/admin/admins/:id', () => {
  it('deletes, audits, and keeps old audit rows readable with a null adminId', async () => {
    await request(app)
      .patch(`${ADMINS}/${content.id}`)
      .set(superAuth)
      .send({ name: 'Before delete' });

    const res = await request(app).delete(`${ADMINS}/${content.id}`).set(superAuth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await prisma.admin.findUnique({ where: { id: content.id } })).toBeNull();

    const del = await prisma.auditLog.findFirst({
      where: { action: 'DELETE', entityId: content.id },
    });
    expect(del).toMatchObject({ adminId: sup.id });

    const old = await prisma.auditLog.findFirst({
      where: { action: 'UPDATE', entityId: content.id },
    });
    expect(old).not.toBeNull();
  });

  it('keeps the audit trail of the deleted admin themself, with the name preserved', async () => {
    const other = await makeAdmin({
      email: 'writer@test.example',
      name: 'Writer',
      modules: ['notices'],
    });
    await prisma.$executeRaw`
      INSERT INTO audit_logs (admin_id, admin_name, action, entity_type, entity_id)
      VALUES (${other.id}::uuid, 'Writer', 'CREATE', 'Notice', 'abc')`;

    expect((await request(app).delete(`${ADMINS}/${other.id}`).set(superAuth)).status).toBe(200);

    const row = await prisma.auditLog.findFirst({
      where: { entityType: 'Notice', entityId: 'abc' },
    });
    expect(row).toMatchObject({ adminName: 'Writer', adminId: null });
  });

  it('409 when deleting yourself', async () => {
    const res = await request(app).delete(`${ADMINS}/${sup.id}`).set(superAuth);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('404 for unknown and malformed ids', async () => {
    expect(
      (await request(app).delete(`${ADMINS}/33333333-3333-4333-8333-333333333333`).set(superAuth))
        .status,
    ).toBe(404);
    expect((await request(app).delete(`${ADMINS}/nope`).set(superAuth)).status).toBe(404);
  });
});

describe('POST /api/admin/admins/:id/reset-password', () => {
  it('sets a new temporary password, forces a change, and signs the admin out everywhere', async () => {
    const login = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: 'content@test.example', password: PASSWORD });
    const cookie = login.headers['set-cookie'][0].split(';')[0];

    const res = await request(app)
      .post(`${ADMINS}/${content.id}/reset-password`)
      .set(superAuth)
      .send({ password: 'Another-Temp-Pass-2' });
    expect(res.status).toBe(200);

    const row = await prisma.admin.findUniqueOrThrow({ where: { id: content.id } });
    expect(row.mustChangePassword).toBe(true);

    expect((await request(app).post('/api/admin/auth/refresh').set('Cookie', cookie)).status).toBe(
      401,
    );
    expect(
      (
        await request(app)
          .post('/api/admin/auth/login')
          .send({ email: 'content@test.example', password: PASSWORD })
      ).status,
    ).toBe(401);
    const fresh = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: 'content@test.example', password: 'Another-Temp-Pass-2' });
    expect(fresh.status).toBe(200);
    expect(fresh.body.admin.mustChangePassword).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'UPDATE', entityId: content.id },
    });
    expect(audit).toMatchObject({ adminId: sup.id });
  });

  it('400 passwordTooShort for a weak password', async () => {
    const res = await request(app)
      .post(`${ADMINS}/${content.id}/reset-password`)
      .set(superAuth)
      .send({ password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'password', code: 'passwordTooShort' }]),
    );
  });
});
