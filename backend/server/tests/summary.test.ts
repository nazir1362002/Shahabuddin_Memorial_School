import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { truncateAll } from './helpers/db';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';

const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });
const SUMMARY = '/api/admin/summary';

const both = (en: string, bn: string) => ({ en, bn });
const FILE = {
  name: 'file.pdf',
  url: 'https://res.cloudinary.com/demo/raw/upload/file.pdf',
  size: 1024,
  publicId: 'smsc/x/file',
};

let sup: Awaited<ReturnType<typeof makeAdmin>>;

beforeAll(async () => {
  await truncateAll();
  sup = await makeAdmin({
    email: 'super@test.example',
    name: 'Super',
    role: 'SUPER_ADMIN',
    modules: ['*'],
  });

  await prisma.noticeCategory.create({ data: { id: 'general', name: both('General', 'সাধারণ') } });
  const notice = (status: string) => ({
    title: both('Title', 'শিরোনাম'),
    categoryId: 'general',
    date: new Date('2026-01-10'),
    status,
  });
  await prisma.notice.createMany({ data: [notice('PUBLISHED'), notice('DRAFT'), notice('DRAFT')] });

  await prisma.news.create({
    data: { title: both('News', 'খবর'), date: new Date('2026-01-10'), status: 'PUBLISHED' },
  });
  await prisma.event.create({
    data: { title: both('Event', 'ইভেন্ট'), eventDate: new Date('2026-02-01'), status: 'DRAFT' },
  });

  await prisma.teacher.create({
    data: { name: both('A', 'এ'), designation: both('Teacher', 'শিক্ষক'), status: 'PUBLISHED' },
  });

  await prisma.admissionEnquiry.create({
    data: {
      name: 'Parent',
      guardianName: 'Guardian',
      phone: '01711111111',
      classApplied: 'class-6',
    },
  });
  await prisma.contactMessage.create({
    data: {
      name: 'Visitor',
      email: 'v@test.example',
      subject: 'Hello',
      message: 'Hi there',
      status: 'REVIEWED',
    },
  });

  const section = await prisma.academicSection.create({
    data: { name: both('Secondary', 'মাধ্যমিক') },
  });
  const cls = await prisma.schoolClass.create({
    data: { name: both('Class 6', 'ষষ্ঠ'), sectionId: section.id, sortOrder: 1 },
  });
  await prisma.schoolDocument.create({
    data: {
      kind: 'result',
      title: both('Result', 'ফলাফল'),
      year: 2025,
      exam: 'annual',
      classId: cls.id,
      file: FILE,
      date: new Date('2026-01-10'),
      status: 'PUBLISHED',
    },
  });
  await prisma.schoolDocument.create({
    data: {
      kind: 'resource',
      title: both('Form', 'ফর্ম'),
      category: 'form',
      file: FILE,
      date: new Date('2026-01-10'),
      status: 'DRAFT',
    },
  });

  for (let i = 1; i <= 7; i += 1) {
    await prisma.$executeRaw`
      INSERT INTO audit_logs (admin_id, admin_name, action, entity_type, entity_id, logged_at)
      VALUES (${sup.id}::uuid, 'Super', 'UPDATE', 'Notice', ${`n-${i}`}, ${`2026-03-0${i}T10:00:00Z`}::timestamptz)`;
  }
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

describe('GET /api/admin/summary', () => {
  it('401 without a token', async () => {
    expect((await request(app).get(SUMMARY)).status).toBe(401);
  });

  it('gives a Super Admin every module count plus the five latest audit rows', async () => {
    const res = await request(app)
      .get(SUMMARY)
      .set(bearer(tokenFor(sup)));
    expect(res.status).toBe(200);

    expect(res.body.notices).toEqual({ total: 3, published: 1, draft: 2 });
    // the "News & events" card merges both tables
    expect(res.body.news).toEqual({ total: 2, published: 1, draft: 1 });
    expect(res.body.teachers).toEqual({ total: 1, published: 1, draft: 0 });
    expect(res.body.academics).toEqual({ total: 1, published: 0, draft: 1 });
    expect(res.body.results).toEqual({ total: 1, published: 1, draft: 0 });
    expect(res.body.downloads).toEqual({ total: 1, published: 0, draft: 1 });
    expect(res.body.enquiries).toEqual({ total: 2, new: 1 });

    expect(res.body.recentActivity).toHaveLength(5);
    expect(res.body.recentActivity[0]).toMatchObject({ entityId: 'n-7', admin: 'Super' });
    expect(res.body.recentActivity[4].entityId).toBe('n-3');
  });

  it('scopes a Content Admin to their modules and hides recent activity', async () => {
    const content = await makeAdmin({
      email: 'content@test.example',
      name: 'Content Admin',
      modules: ['notices', 'enquiries'],
    });
    const res = await request(app)
      .get(SUMMARY)
      .set(bearer(tokenFor(content)));

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['enquiries', 'notices']);
    expect(res.body.notices.total).toBe(3);
    expect(res.body.recentActivity).toBeUndefined();
  });

  it('returns an empty object for a Content Admin with no modules', async () => {
    const empty = await makeAdmin({ email: 'empty@test.example', name: 'Empty', modules: [] });
    const res = await request(app)
      .get(SUMMARY)
      .set(bearer(tokenFor(empty)));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({});
  });
});
