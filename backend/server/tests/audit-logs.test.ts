import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { truncateAdmins } from './helpers/db';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';

const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });
const LOGS = '/api/admin/audit-logs';

let superAuth: Record<string, string>;
let contentAuth: Record<string, string>;

async function insertLog(
  adminId: string | null,
  adminName: string,
  action: string,
  entityType: string,
  entityId: string,
  at: string,
) {
  await prisma.$executeRaw`
    INSERT INTO audit_logs (admin_id, admin_name, action, entity_type, entity_id, logged_at)
    VALUES (${adminId}::uuid, ${adminName}, ${action}, ${entityType}, ${entityId}, ${at}::timestamptz)`;
}

beforeAll(async () => {
  await truncateAdmins();
  const sup = await makeAdmin({
    email: 'super@test.example',
    name: 'Super',
    role: 'SUPER_ADMIN',
    modules: ['*'],
  });
  const content = await makeAdmin({
    email: 'content@test.example',
    name: 'Content Admin',
    modules: ['notices'],
  });
  superAuth = bearer(tokenFor(sup));
  contentAuth = bearer(tokenFor(content));

  await insertLog(sup.id, 'Super', 'CREATE', 'Notice', 'n-1', '2026-01-01T10:00:00Z');
  await insertLog(content.id, 'Content Admin', 'UPDATE', 'Notice', 'n-1', '2026-01-02T10:00:00Z');
  await insertLog(content.id, 'Content Admin', 'DELETE', 'Teacher', 't-9', '2026-01-03T10:00:00Z');
});

afterAll(async () => {
  await truncateAdmins();
  await prisma.$disconnect();
});

describe('GET /api/admin/audit-logs', () => {
  it('401 anonymous, 403 for a Content Admin', async () => {
    expect((await request(app).get(LOGS)).status).toBe(401);
    expect((await request(app).get(LOGS).set(contentAuth)).status).toBe(403);
  });

  it('returns a plain array, newest first, in the shape the frontend table uses', async () => {
    const res = await request(app).get(LOGS).set(superAuth);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.headers['x-total-count']).toBe('3');

    expect(res.body[0]).toEqual({
      id: expect.any(String),
      action: 'DELETE',
      entityType: 'Teacher',
      entityId: 't-9',
      admin: 'Content Admin',
      timestamp: expect.stringMatching(/^2026-01-03T10:00:00/),
    });
    expect(res.body.map((r: { action: string }) => r.action)).toEqual([
      'DELETE',
      'UPDATE',
      'CREATE',
    ]);
  });

  it('filters by entityType, entityId, admin name and free text', async () => {
    const byType = await request(app).get(`${LOGS}?entityType=Notice`).set(superAuth);
    expect(byType.body).toHaveLength(2);

    const byEntity = await request(app).get(`${LOGS}?entityId=t-9`).set(superAuth);
    expect(byEntity.body).toHaveLength(1);

    const byAdmin = await request(app).get(`${LOGS}?adminName=content`).set(superAuth);
    expect(byAdmin.body).toHaveLength(2);

    const byText = await request(app).get(`${LOGS}?q=t-9`).set(superAuth);
    expect(byText.body).toHaveLength(1);

    const byNameText = await request(app).get(`${LOGS}?q=super`).set(superAuth);
    expect(byNameText.body).toHaveLength(1);
  });

  it('paginates and reports the full count in X-Total-Count', async () => {
    const res = await request(app).get(`${LOGS}?page=2&limit=2`).set(superAuth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.headers['x-total-count']).toBe('3');
  });

  it('is immutable: no create, update or delete routes', async () => {
    expect((await request(app).post(LOGS).set(superAuth).send({ action: 'CREATE' })).status).toBe(
      404,
    );
    expect(
      (await request(app).patch(`${LOGS}/1`).set(superAuth).send({ action: 'X' })).status,
    ).toBe(404);
    expect((await request(app).delete(`${LOGS}/1`).set(superAuth)).status).toBe(404);
    expect(await prisma.auditLog.count()).toBe(3);
  });
});
