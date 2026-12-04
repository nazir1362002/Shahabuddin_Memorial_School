import request from 'supertest';
import { ASSIGNABLE_MODULES } from '../src/config/modules';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { normalizePhone } from '../src/lib/phone';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';
import { truncateAll } from './helpers/db';
import { makeClass, makeSection } from './helpers/content';

const app = createApp({
  loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 },
  formLimitPerHour: 1000,
});
const NOT_A_ROW = '99999999-9999-4999-8999-999999999999';

let classId: string;
let superAuth: Record<string, string>;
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

const details = (res: request.Response): Array<{ field: string; code: string }> =>
  res.body.error?.details ?? [];
const codeOf = (res: request.Response, field: string): string | undefined =>
  details(res).find((d) => d.field === field)?.code;

const admission = (over: Record<string, unknown> = {}) => ({
  name: 'Rahim Uddin',
  guardianName: 'Karim Uddin',
  phone: '01712345678',
  email: 'Parent@Example.com',
  classApplied: classId,
  message: 'We would like a visit.',
  ...over,
});
const contact = (over: Record<string, unknown> = {}) => ({
  name: 'Nadia Islam',
  email: 'nadia@example.com',
  phone: '01812345678',
  subject: 'Question about fees',
  message: 'Could you tell me about the fee structure?',
  ...over,
});

describe('normalizePhone', () => {
  it('turns every common way of typing a number into the local 11 digits', () => {
    expect(normalizePhone('+880 1712-345678')).toBe('01712345678');
    expect(normalizePhone('8801712345678')).toBe('01712345678');
    expect(normalizePhone('01712 345 678')).toBe('01712345678');
    expect(normalizePhone('(0171) 234.5678')).toBe('01712345678');
    expect(normalizePhone('০১৭১২৩৪৫৬৭৮')).toBe('01712345678');
  });
});

describe('POST /api/admission-enquiries', () => {
  it('stores the enquiry as NEW and answers { ok: true } with no data back', async () => {
    const res = await request(app).post('/api/admission-enquiries').send(admission());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true });
    const rows = await prisma.admissionEnquiry.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: 'Rahim Uddin',
      guardianName: 'Karim Uddin',
      phone: '01712345678',
      email: 'parent@example.com',
      classApplied: classId,
      status: 'NEW',
    });
  });

  it('needs no login', async () => {
    const res = await request(app).post('/api/admission-enquiries').send(admission());
    expect(res.status).not.toBe(401);
  });

  it('normalises a +880 phone and stores the local form', async () => {
    await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ phone: '+880 1912-345678' }))
      .expect(201);
    expect((await prisma.admissionEnquiry.findFirstOrThrow()).phone).toBe('01912345678');
  });

  it('allows an empty email and message (both optional)', async () => {
    await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ email: '', message: '' }))
      .expect(201);
    const row = await prisma.admissionEnquiry.findFirstOrThrow();
    expect(row.email).toBeNull();
    expect(row.message).toBeNull();
  });

  it('requires name, guardianName, phone and classApplied with the code "required"', async () => {
    const res = await request(app)
      .post('/api/admission-enquiries')
      .send({ name: '', guardianName: '', phone: '', classApplied: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    for (const f of ['name', 'guardianName', 'phone', 'classApplied']) {
      expect(codeOf(res, f)).toBe('required');
    }
    expect(await prisma.admissionEnquiry.count()).toBe(0);
  });

  it('answers "required" for an empty body too', async () => {
    const res = await request(app).post('/api/admission-enquiries').send({});
    expect(res.status).toBe(400);
    expect(codeOf(res, 'name')).toBe('required');
  });

  it('enforces name length: minLen under 2, maxLen over 100', async () => {
    const short = await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ name: 'A' }));
    expect(codeOf(short, 'name')).toBe('minLen');
    const long = await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ guardianName: 'x'.repeat(101) }));
    expect(codeOf(long, 'guardianName')).toBe('maxLen');
  });

  it('rejects a phone that is not a Bangladesh mobile number with "phone"', async () => {
    for (const phone of [
      '12345',
      '01212345678',
      '0171234567',
      '+8801712345678900',
      'abcdefghijk',
    ]) {
      const res = await request(app).post('/api/admission-enquiries').send(admission({ phone }));
      expect(res.status).toBe(400);
      expect(codeOf(res, 'phone')).toBe('phone');
    }
  });

  it('rejects a malformed email with "email"', async () => {
    const res = await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ email: 'not-an-email' }));
    expect(res.status).toBe(400);
    expect(codeOf(res, 'email')).toBe('email');
  });

  it('rejects a message over 1000 characters with "maxLen"', async () => {
    const res = await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ message: 'm'.repeat(1001) }));
    expect(codeOf(res, 'message')).toBe('maxLen');
  });

  it('rejects a class that does not exist (valid uuid) and a malformed class id', async () => {
    const missing = await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ classApplied: NOT_A_ROW }));
    expect(missing.status).toBe(400);
    expect(codeOf(missing, 'classApplied')).toBe('invalid');
    const malformed = await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ classApplied: 'Class One' }));
    expect(malformed.status).toBe(400);
    expect(codeOf(malformed, 'classApplied')).toBe('invalid');
    expect(await prisma.admissionEnquiry.count()).toBe(0);
  });

  it('strips < and > from text before saving', async () => {
    await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ name: 'Ra<b>him', message: '<script>alert(1)</script>Hello' }))
      .expect(201);
    const row = await prisma.admissionEnquiry.findFirstOrThrow();
    expect(row.name).toBe('Rabhim');
    expect(row.message).toBe('scriptalert(1)/scriptHello');
    expect(row.name).not.toMatch(/[<>]/);
    expect(row.message).not.toMatch(/[<>]/);
  });

  it('ignores a client-chosen status, id and createdAt', async () => {
    await request(app)
      .post('/api/admission-enquiries')
      .send(
        admission({
          status: 'CLOSED',
          id: NOT_A_ROW,
          createdAt: '2001-01-01T00:00:00.000Z',
        }),
      )
      .expect(201);
    const row = await prisma.admissionEnquiry.findFirstOrThrow();
    expect(row.status).toBe('NEW');
    expect(row.id).not.toBe(NOT_A_ROW);
    expect(row.createdAt.getUTCFullYear()).toBeGreaterThan(2020);
  });

  it('removes NUL and other control characters instead of failing in PostgreSQL', async () => {
    await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ message: 'Hello\u0000 there\u0007' }))
      .expect(201);
    expect((await prisma.admissionEnquiry.findFirstOrThrow()).message).toBe('Hello there');
  });

  it('writes no audit row (nobody is logged in)', async () => {
    await request(app).post('/api/admission-enquiries').send(admission()).expect(201);
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('has no read route for the public', async () => {
    const res = await request(app).get('/api/admission-enquiries');
    expect(res.status).toBe(404);
  });
});

describe('POST /api/contact-messages', () => {
  it('stores the message as NEW and answers { ok: true }', async () => {
    const res = await request(app).post('/api/contact-messages').send(contact());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true });
    const row = await prisma.contactMessage.findFirstOrThrow();
    expect(row).toMatchObject({
      name: 'Nadia Islam',
      email: 'nadia@example.com',
      phone: '01812345678',
      subject: 'Question about fees',
      status: 'NEW',
    });
  });

  it('keeps the phone optional', async () => {
    await request(app)
      .post('/api/contact-messages')
      .send(contact({ phone: '' }))
      .expect(201);
    expect((await prisma.contactMessage.findFirstOrThrow()).phone).toBeNull();
    await request(app)
      .post('/api/contact-messages')
      .send(contact({ phone: undefined }))
      .expect(201);
  });

  it('requires name, email, subject and message ("required")', async () => {
    const res = await request(app).post('/api/contact-messages').send({});
    expect(res.status).toBe(400);
    for (const f of ['name', 'email', 'subject', 'message']) {
      expect(codeOf(res, f)).toBe('required');
    }
  });

  it('enforces the length rules: subject 3..150 and message 10..1000', async () => {
    const res = await request(app)
      .post('/api/contact-messages')
      .send(contact({ subject: 'Hi', message: 'too short' }));
    expect(codeOf(res, 'subject')).toBe('minLen');
    expect(codeOf(res, 'message')).toBe('minLen');
    const long = await request(app)
      .post('/api/contact-messages')
      .send(contact({ subject: 's'.repeat(151), message: 'm'.repeat(1001) }));
    expect(codeOf(long, 'subject')).toBe('maxLen');
    expect(codeOf(long, 'message')).toBe('maxLen');
  });

  it('rejects a malformed email ("email") and a bad optional phone ("phone")', async () => {
    const res = await request(app)
      .post('/api/contact-messages')
      .send(contact({ email: 'nadia@', phone: '999' }));
    expect(res.status).toBe(400);
    expect(codeOf(res, 'email')).toBe('email');
    expect(codeOf(res, 'phone')).toBe('phone');
  });

  it('strips < and > and ignores a client-chosen status', async () => {
    await request(app)
      .post('/api/contact-messages')
      .send(contact({ subject: 'Hello <i>there</i>', status: 'REVIEWED' }))
      .expect(201);
    const row = await prisma.contactMessage.findFirstOrThrow();
    expect(row.subject).toBe('Hello ithere/i');
    expect(row.status).toBe('NEW');
  });
});

describe('spam protection', () => {
  it('answers a filled honeypot with the same success but stores nothing', async () => {
    const a = await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ website: 'http://spam.example' }));
    const c = await request(app)
      .post('/api/contact-messages')
      .send(contact({ website: 'http://spam.example' }));
    expect(a.status).toBe(201);
    expect(a.body).toEqual({ ok: true });
    expect(c.status).toBe(201);
    expect(c.body).toEqual({ ok: true });
    expect(await prisma.admissionEnquiry.count()).toBe(0);
    expect(await prisma.contactMessage.count()).toBe(0);
  });

  it('accepts an empty honeypot like any normal submission', async () => {
    await request(app)
      .post('/api/contact-messages')
      .send(contact({ website: '' }))
      .expect(201);
    expect(await prisma.contactMessage.count()).toBe(1);
  });

  it('limits submissions per IP per hour (429 RATE_LIMITED), both forms sharing one budget', async () => {
    const strict = createApp({
      loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 },
      formLimitPerHour: 3,
    });
    await request(strict).post('/api/admission-enquiries').send(admission()).expect(201);
    await request(strict).post('/api/contact-messages').send(contact()).expect(201);
    // Invalid attempts count too, so a bot cannot probe for free.
    await request(strict).post('/api/contact-messages').send({}).expect(400);
    const blocked = await request(strict).post('/api/admission-enquiries').send(admission());
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(await prisma.admissionEnquiry.count()).toBe(1);
    expect(await prisma.contactMessage.count()).toBe(1);
  });
});

describe.each([
  ['admission-enquiries', 'AdmissionEnquiry'],
  ['contact-messages', 'ContactMessage'],
] as const)('admin /api/admin/%s', (path, entityType) => {
  const base = `/api/admin/${path}`;
  const create = async (over: Record<string, unknown> = {}) => {
    if (path === 'admission-enquiries') {
      await request(app).post('/api/admission-enquiries').send(admission(over)).expect(201);
      return prisma.admissionEnquiry.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
    }
    await request(app).post('/api/contact-messages').send(contact(over)).expect(201);
    return prisma.contactMessage.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
  };

  it('requires a login (401) and the enquiries module (403)', async () => {
    const row = await create();
    expect((await request(app).get(base)).status).toBe(401);
    expect((await request(app).get(`${base}/${row.id}`)).status).toBe(401);
    expect((await request(app).patch(`${base}/${row.id}`).send({ status: 'CLOSED' })).status).toBe(
      401,
    );

    for (const key of ASSIGNABLE_MODULES.filter((k) => k !== 'enquiries')) {
      const auth = await authFor(`${key}-${path}@test.example`, [key]);
      expect((await request(app).get(base).set(auth)).status).toBe(403);
      expect((await request(app).get(`${base}/${row.id}`).set(auth)).status).toBe(403);
      expect(
        (await request(app).patch(`${base}/${row.id}`).set(auth).send({ status: 'CLOSED' })).status,
      ).toBe(403);
    }
    expect((await prisma.admissionEnquiry.count()) + (await prisma.contactMessage.count())).toBe(1);
  });

  it('lets an admin with only the enquiries module read and update', async () => {
    const row = await create();
    const auth = await authFor(`enq-${path}@test.example`, ['enquiries']);
    expect((await request(app).get(base).set(auth)).status).toBe(200);
    expect((await request(app).get(`${base}/${row.id}`).set(auth)).status).toBe(200);
    expect(
      (await request(app).patch(`${base}/${row.id}`).set(auth).send({ status: 'REVIEWED' })).status,
    ).toBe(200);
  });

  it('lists newest first as a plain array with X-Total-Count and the frontend field shapes', async () => {
    const first = await create({ name: 'First Person' });
    await new Promise((r) => setTimeout(r, 15));
    const second = await create({ name: 'Second Person' });
    const res = await request(app).get(base).set(superAuth);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.headers['x-total-count']).toBe('2');
    expect(res.body.map((r: { id: string }) => r.id)).toEqual([second.id, first.id]);
    const item = res.body[0];
    expect(item.status).toBe('NEW');
    expect(new Date(item.createdAt).toISOString()).toBe(item.createdAt);
    if (path === 'admission-enquiries') {
      expect(Object.keys(item).sort()).toEqual(
        [
          'classApplied',
          'createdAt',
          'email',
          'guardianName',
          'id',
          'message',
          'name',
          'phone',
          'status',
        ].sort(),
      );
      expect(item.classApplied).toBe(classId);
    } else {
      expect(Object.keys(item).sort()).toEqual(
        ['createdAt', 'email', 'id', 'message', 'name', 'phone', 'status', 'subject'].sort(),
      );
    }
  });

  it('returns empty strings, never null, for a missing optional field', async () => {
    if (path === 'admission-enquiries') {
      await create({ email: '', message: '' });
      const [item] = (await request(app).get(base).set(superAuth)).body;
      expect(item.email).toBe('');
      expect(item.message).toBe('');
    } else {
      await create({ phone: '' });
      const [item] = (await request(app).get(base).set(superAuth)).body;
      expect(item.phone).toBe('');
    }
  });

  it('filters by status and searches by text, and paginates', async () => {
    const a = await create({ name: 'Alpha Person' });
    await create({ name: 'Beta Person' });
    await create({ name: 'Gamma Person' });
    await request(app)
      .patch(`${base}/${a.id}`)
      .set(superAuth)
      .send({ status: 'CLOSED' })
      .expect(200);

    const closed = await request(app).get(`${base}?status=CLOSED`).set(superAuth);
    expect(closed.body.map((r: { id: string }) => r.id)).toEqual([a.id]);
    expect(closed.headers['x-total-count']).toBe('1');

    const found = await request(app).get(`${base}?q=beta`).set(superAuth);
    expect(found.body).toHaveLength(1);
    expect(found.body[0].name).toBe('Beta Person');

    const page = await request(app).get(`${base}?limit=2&page=2`).set(superAuth);
    expect(page.body).toHaveLength(1);
    expect(page.headers['x-total-count']).toBe('3');

    const bad = await request(app).get(`${base}?status=WHATEVER`).set(superAuth);
    expect(bad.status).toBe(400);
  });

  it('reads one record, 404 for an unknown or malformed id', async () => {
    const row = await create();
    const ok = await request(app).get(`${base}/${row.id}`).set(superAuth);
    expect(ok.status).toBe(200);
    expect(ok.body.id).toBe(row.id);
    expect((await request(app).get(`${base}/${NOT_A_ROW}`).set(superAuth)).status).toBe(404);
    expect((await request(app).get(`${base}/nope`).set(superAuth)).status).toBe(404);
  });

  it('moves NEW -> REVIEWED -> CLOSED (and back) and writes an UPDATE audit row each time', async () => {
    const row = await create();
    for (const status of ['REVIEWED', 'CLOSED', 'NEW']) {
      const res = await request(app).patch(`${base}/${row.id}`).set(superAuth).send({ status });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe(status);
    }
    const audits = await prisma.auditLog.findMany({ where: { entityId: row.id } });
    expect(audits).toHaveLength(3);
    for (const a of audits) {
      expect(a).toMatchObject({ action: 'UPDATE', entityType, adminName: 'Super Admin' });
    }
  });

  it('rejects a missing or unknown status and changes nothing', async () => {
    const row = await create();
    const missing = await request(app).patch(`${base}/${row.id}`).set(superAuth).send({});
    expect(missing.status).toBe(400);
    expect(codeOf(missing, 'status')).toBe('required');
    const unknown = await request(app)
      .patch(`${base}/${row.id}`)
      .set(superAuth)
      .send({ status: 'ARCHIVED' });
    expect(unknown.status).toBe(400);
    expect(codeOf(unknown, 'status')).toBe('invalid');
    expect(await prisma.auditLog.count({ where: { entityId: row.id } })).toBe(0);
  });

  it('only ever changes the status: other fields in the body are ignored', async () => {
    const row = await create({ name: 'Original Name' });
    const res = await request(app)
      .patch(`${base}/${row.id}`)
      .set(superAuth)
      .send({ status: 'REVIEWED', name: 'Hacked', message: 'Hacked message here' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Original Name');
    expect(res.body.message).not.toBe('Hacked message here');
  });

  it('answers 404 for a status change on an unknown record (no audit row)', async () => {
    const res = await request(app)
      .patch(`${base}/${NOT_A_ROW}`)
      .set(superAuth)
      .send({ status: 'CLOSED' });
    expect(res.status).toBe(404);
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('offers no create and no delete', async () => {
    const row = await create();
    const post = await request(app).post(base).set(superAuth).send(admission());
    expect([404, 405]).toContain(post.status);
    const del = await request(app).delete(`${base}/${row.id}`).set(superAuth);
    expect([404, 405]).toContain(del.status);
    expect((await request(app).get(`${base}/${row.id}`).set(superAuth)).status).toBe(200);
  });
});

describe('admission enquiries and classes', () => {
  it('keeps an enquiry readable after its class is deleted (class_applied is a plain reference)', async () => {
    await request(app).post('/api/admission-enquiries').send(admission()).expect(201);
    await request(app).delete(`/api/admin/classes/${classId}`).set(superAuth).expect(200);
    const res = await request(app).get('/api/admin/admission-enquiries').set(superAuth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].classApplied).toBe(classId);
  });

  it('filters the admission list by class', async () => {
    const other = (await makeClass((await makeSection()).id, { sortOrder: 2 })).id;
    await request(app).post('/api/admission-enquiries').send(admission()).expect(201);
    await request(app)
      .post('/api/admission-enquiries')
      .send(admission({ classApplied: other }))
      .expect(201);
    const res = await request(app)
      .get(`/api/admin/admission-enquiries?classApplied=${other}`)
      .set(superAuth);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].classApplied).toBe(other);
  });

  it('counts new enquiries on the dashboard summary', async () => {
    await request(app).post('/api/admission-enquiries').send(admission()).expect(201);
    await request(app).post('/api/contact-messages').send(contact()).expect(201);
    const res = await request(app).get('/api/admin/summary').set(superAuth);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain('enquiries');
  });
});
