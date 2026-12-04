import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { ACCESS_TTL_SECONDS } from '../src/lib/tokens';
import { prisma } from '../src/lib/prisma';
import { truncateAdmins } from './helpers/db';
import { PASSWORD, bearer, loginAs, makeAdmin, refreshCookie, setCookieLine } from './helpers/auth';

// Generous limits here; the rate-limit behaviour has its own describe block with strict ones.
const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });

const LOGIN = '/api/admin/auth/login';
const REFRESH = '/api/admin/auth/refresh';
const LOGOUT = '/api/admin/auth/logout';
const ME = '/api/admin/auth/me';
const CHANGE = '/api/admin/auth/change-password';

beforeAll(async () => {
  await truncateAdmins();
  await makeAdmin({
    email: 'super@test.example',
    name: 'Super',
    role: 'SUPER_ADMIN',
    modules: ['*'],
  });
  await makeAdmin({ email: 'content@test.example', name: 'Content Admin', modules: ['notices'] });
  await makeAdmin({ email: 'inactive@test.example', name: 'Inactive', active: false });
});

afterAll(async () => {
  await truncateAdmins();
  await prisma.$disconnect();
});

describe('POST /api/admin/auth/login', () => {
  it('signs in, returns the profile the frontend stores, and sets a hardened refresh cookie', async () => {
    const res = await request(app)
      .post(LOGIN)
      .send({ email: 'Content@Test.example', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.admin).toEqual({
      id: expect.any(String),
      name: 'Content Admin',
      email: 'content@test.example',
      role: 'CONTENT_ADMIN',
      modules: ['notices'],
      active: true,
      mustChangePassword: false,
    });
    expect(res.body.expiresIn).toBe(ACCESS_TTL_SECONDS);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);

    const cookie = setCookieLine(res) ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/admin\/auth/);
  });

  it('records last login time and a LOGIN audit row', async () => {
    const admin = await prisma.admin.findUniqueOrThrow({ where: { email: 'super@test.example' } });
    await request(app).post(LOGIN).send({ email: 'super@test.example', password: PASSWORD });

    const after = await prisma.admin.findUniqueOrThrow({ where: { id: admin.id } });
    expect(after.lastLoginAt).not.toBeNull();

    const row = await prisma.auditLog.findFirst({
      where: { adminId: admin.id, action: 'LOGIN' },
      orderBy: { id: 'desc' },
    });
    expect(row).toMatchObject({ adminName: 'Super', entityType: 'Admin', entityId: admin.id });
  });

  it('answers wrong password, unknown account and inactive account identically', async () => {
    const attempts = [
      { email: 'content@test.example', password: 'Wrong-Password-1' },
      { email: 'nobody@test.example', password: PASSWORD },
      { email: 'inactive@test.example', password: PASSWORD },
    ];
    const bodies: unknown[] = [];
    for (const attempt of attempts) {
      const res = await request(app).post(LOGIN).send(attempt);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
      bodies.push(res.body);
    }
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  it('uses the frontend field codes for validation errors', async () => {
    const empty = await request(app).post(LOGIN).send({});
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');
    expect(empty.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'email', code: 'required' },
        { field: 'password', code: 'required' },
      ]),
    );

    const badEmail = await request(app).post(LOGIN).send({ email: 'not-an-email', password: 'x' });
    expect(badEmail.body.error.details).toEqual([{ field: 'email', code: 'email' }]);
  });
});

describe('access token checks', () => {
  const PROTECTED = '/api/admin/summary';

  it('401 without a token', async () => {
    const res = await request(app).get(PROTECTED);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 INVALID_TOKEN for garbage and for a token signed with another secret', async () => {
    const garbage = await request(app).get(PROTECTED).set(bearer('garbage'));
    expect(garbage.body.error.code).toBe('INVALID_TOKEN');

    const forged = jwt.sign(
      { name: 'X', role: 'SUPER_ADMIN', modules: ['*'] },
      'another-secret-another-secret-12345',
      {
        subject: '11111111-1111-4111-8111-111111111111',
      },
    );
    const res = await request(app).get(PROTECTED).set(bearer(forged));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('401 TOKEN_EXPIRED for an expired token (the frontend then calls /refresh)', async () => {
    const expired = jwt.sign(
      { name: 'X', role: 'SUPER_ADMIN', modules: ['*'], mcp: false },
      process.env.JWT_ACCESS_SECRET as string,
      { subject: '11111111-1111-4111-8111-111111111111', expiresIn: -30 },
    );
    const res = await request(app).get(PROTECTED).set(bearer(expired));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('GET /me returns the profile, and 401 once the account is deactivated', async () => {
    const admin = await makeAdmin({ email: 'me@test.example', name: 'Me', modules: ['news'] });
    const { token } = await loginAs(app, 'me@test.example');

    const ok = await request(app).get(ME).set(bearer(token));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({
      id: admin.id,
      name: 'Me',
      email: 'me@test.example',
      role: 'CONTENT_ADMIN',
      modules: ['news'],
      active: true,
      mustChangePassword: false,
    });

    await prisma.admin.update({ where: { id: admin.id }, data: { active: false } });
    const blocked = await request(app).get(ME).set(bearer(token));
    expect(blocked.status).toBe(401);
  });
});

describe('refresh token rotation', () => {
  it('rotates on every refresh and revokes the whole session when an old token is replayed', async () => {
    const { cookie: first } = await loginAs(app, 'content@test.example');

    const second = await request(app).post(REFRESH).set('Cookie', first);
    expect(second.status).toBe(200);
    const secondCookie = refreshCookie(second) as string;
    expect(secondCookie).toBeTruthy();
    expect(secondCookie).not.toBe(first);

    const me = await request(app).get(ME).set(bearer(second.body.accessToken));
    expect(me.status).toBe(200);

    // Replaying the first (already used) token is treated as theft...
    const replay = await request(app).post(REFRESH).set('Cookie', first);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_REVOKED');

    // ...so even the newest token of that session is dead now.
    const newest = await request(app).post(REFRESH).set('Cookie', secondCookie);
    expect(newest.status).toBe(401);
  });

  it('401 INVALID_SESSION without a cookie', async () => {
    const res = await request(app).post(REFRESH);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_SESSION');
  });

  it('re-reads modules from the database on refresh', async () => {
    const admin = await makeAdmin({ email: 'modules@test.example', modules: ['notices'] });
    const { cookie } = await loginAs(app, 'modules@test.example');

    await prisma.admin.update({
      where: { id: admin.id },
      data: { modules: ['notices', 'gallery'] },
    });
    const res = await request(app).post(REFRESH).set('Cookie', cookie);

    const claims = jwt.decode(res.body.accessToken) as { modules: string[] };
    expect(claims.modules).toEqual(['notices', 'gallery']);
    expect(res.body.admin.modules).toEqual(['notices', 'gallery']);
  });

  it('refuses to refresh a deactivated account', async () => {
    const admin = await makeAdmin({ email: 'deactivated@test.example' });
    const { cookie } = await loginAs(app, 'deactivated@test.example');

    await prisma.admin.update({ where: { id: admin.id }, data: { active: false } });
    const res = await request(app).post(REFRESH).set('Cookie', cookie);
    expect(res.status).toBe(401);
  });
});

describe('POST /api/admin/auth/logout', () => {
  it('ends the session and clears the cookie', async () => {
    const { cookie } = await loginAs(app, 'content@test.example');

    const out = await request(app).post(LOGOUT).set('Cookie', cookie);
    expect(out.status).toBe(204);
    expect(setCookieLine(out)).toMatch(/Expires=Thu, 01 Jan 1970/i);

    const after = await request(app).post(REFRESH).set('Cookie', cookie);
    expect(after.status).toBe(401);
  });

  it('is idempotent without a cookie', async () => {
    expect((await request(app).post(LOGOUT)).status).toBe(204);
  });
});

describe('temporary password (must change at first login)', () => {
  it('blocks everything except /me and /change-password until the password is changed', async () => {
    await makeAdmin({ email: 'temp@test.example', name: 'Temp', mustChangePassword: true });
    const login = await loginAs(app, 'temp@test.example');

    expect(login.res.status).toBe(200);
    expect(login.res.body.admin.mustChangePassword).toBe(true);

    const blocked = await request(app).get('/api/admin/summary').set(bearer(login.token));
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    expect((await request(app).get(ME).set(bearer(login.token))).status).toBe(200);

    // wrong current password, weak new password, unchanged password
    const wrong = await request(app)
      .post(CHANGE)
      .set(bearer(login.token))
      .send({ currentPassword: 'nope-nope-nope', newPassword: 'Brand-New-Pass-1' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.details).toEqual([{ field: 'currentPassword', code: 'incorrect' }]);

    const weak = await request(app)
      .post(CHANGE)
      .set(bearer(login.token))
      .send({ currentPassword: PASSWORD, newPassword: 'short' });
    expect(weak.body.error.details).toEqual([{ field: 'newPassword', code: 'passwordTooShort' }]);

    const same = await request(app)
      .post(CHANGE)
      .set(bearer(login.token))
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(same.body.error.details).toEqual([{ field: 'newPassword', code: 'sameAsCurrent' }]);

    // the real change
    const changed = await request(app)
      .post(CHANGE)
      .set(bearer(login.token))
      .send({ currentPassword: PASSWORD, newPassword: 'Brand-New-Pass-1' });
    expect(changed.status).toBe(200);
    expect(changed.body.admin.mustChangePassword).toBe(false);

    const open = await request(app).get('/api/admin/summary').set(bearer(changed.body.accessToken));
    expect(open.status).toBe(200);

    // the old session and the old password are dead, the new password works
    expect((await request(app).post(REFRESH).set('Cookie', login.cookie)).status).toBe(401);
    expect(
      (await request(app).post(LOGIN).send({ email: 'temp@test.example', password: PASSWORD }))
        .status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post(LOGIN)
          .send({ email: 'temp@test.example', password: 'Brand-New-Pass-1' })
      ).status,
    ).toBe(200);

    const admin = await prisma.admin.findUniqueOrThrow({ where: { email: 'temp@test.example' } });
    const audit = await prisma.auditLog.findFirst({
      where: { adminId: admin.id, action: 'UPDATE' },
    });
    expect(audit).toMatchObject({ entityType: 'Admin', entityId: admin.id });
  });
});

describe('login rate limiting (plan 6.4)', () => {
  it('blocks the IP after too many FAILED attempts, never counting successful ones', async () => {
    const strict = createApp({ loginLimits: { perMinutePerIp: 3, perHourPerAccount: 1000 } });

    for (let i = 0; i < 4; i += 1) {
      // 4 successful logins in a row stay under a limit of 3: successes are not counted
      const ok = await request(strict)
        .post(LOGIN)
        .send({ email: 'super@test.example', password: PASSWORD });
      expect(ok.status).toBe(200);
    }
    for (let i = 0; i < 3; i += 1) {
      const bad = await request(strict)
        .post(LOGIN)
        .send({ email: 'super@test.example', password: 'Wrong-Pass-123' });
      expect(bad.status).toBe(401);
    }
    const blocked = await request(strict)
      .post(LOGIN)
      .send({ email: 'super@test.example', password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });

  it('blocks one account after too many failures without blocking other accounts', async () => {
    const strict = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 2 } });

    for (let i = 0; i < 2; i += 1) {
      const bad = await request(strict)
        .post(LOGIN)
        .send({ email: 'content@test.example', password: 'Wrong-Pass-123' });
      expect(bad.status).toBe(401);
    }
    const blocked = await request(strict)
      .post(LOGIN)
      .send({ email: 'Content@test.example', password: PASSWORD });
    expect(blocked.status).toBe(429);

    const other = await request(strict)
      .post(LOGIN)
      .send({ email: 'super@test.example', password: PASSWORD });
    expect(other.status).toBe(200);
  });
});
