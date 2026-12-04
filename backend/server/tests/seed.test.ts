import path from 'node:path';
import { prisma } from '../src/lib/prisma';
import { KIND, uid } from '../prisma/seed/ids';
import { readJsonFile } from '../prisma/seed/read-json';
import { DEFAULT_DATA_DIR, runSeed, type SeedReport } from '../prisma/seed/run';
import { truncateAll } from './helpers/db';

type Raw = Record<string, unknown>;
const read = <T>(file: string): T => readJsonFile<T>(path.join(DEFAULT_DATA_DIR, file));

const OPTIONS = { seedContent: true, demoAdmins: true, demoPassword: 'TestPassword-123' } as const;

let first: SeedReport;
let second: SeedReport;

beforeAll(async () => {
  await truncateAll(); // other test files leave rows behind; the seed counts need empty tables
  first = await runSeed(prisma, OPTIONS);
  second = await runSeed(prisma, OPTIONS);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('seed from the mock JSON', () => {
  it('reproduces the mock dataset', async () => {
    const academics = read<{ academicSections: Raw[]; classes: Raw[]; subjects: Raw[] }>(
      'academics.json',
    );
    const gallery = read<{ albums: Raw[]; images: Raw[] }>('gallery.json');
    const enquiries = read<{ admissionEnquiries: Raw[]; contactMessages: Raw[] }>('enquiries.json');

    expect(first).toMatchObject({
      noticeCategories: read<Raw[]>('noticeCategories.json').length,
      siteSettings: 1,
      academicSections: academics.academicSections.length,
      classes: academics.classes.length,
      subjects: academics.subjects.length,
      notices: read<Raw[]>('notices.json').length,
      teachers: read<Raw[]>('teachers.json').length,
      leadershipMembers: read<Raw[]>('leadershipMembers.json').length,
      news: read<Raw[]>('news.json').length,
      events: read<Raw[]>('events.json').length,
      galleryAlbums: gallery.albums.length,
      galleryImages: gallery.images.length,
      documents: read<Raw[]>('documents.json').length,
      pages: read<Raw[]>('pages.json').length,
      achievements: read<Raw[]>('achievements.json').length,
      academicPerformance: read<Raw[]>('academicPerformance.json').length,
      admissionEnquiries: enquiries.admissionEnquiries.length,
      contactMessages: enquiries.contactMessages.length,
      admins: read<Raw[]>('admins.json').length,
      auditLogs: read<Raw[]>('auditLogs.json').length,
    });
  });

  it('is idempotent: a second run inserts nothing', async () => {
    for (const [label, count] of Object.entries(second)) {
      expect({ label, count }).toEqual({ label, count: 0 });
    }
    expect(await prisma.notice.count()).toBe(first.notices);
    expect(await prisma.auditLog.count()).toBe(first.auditLogs);
  });

  it('keeps ids stable (mock id -> deterministic UUID)', async () => {
    const mockNotices = read<Raw[]>('notices.json');
    const firstId = uid(KIND.notice, String(mockNotices[0].id));
    expect(await prisma.notice.findUnique({ where: { id: firstId } })).not.toBeNull();
  });

  it('remaps enquiry class references to real classes', async () => {
    const classIds = new Set(
      (await prisma.schoolClass.findMany({ select: { id: true } })).map((c) => c.id),
    );
    const enquiries = await prisma.admissionEnquiry.findMany({ select: { classApplied: true } });

    expect(enquiries.length).toBeGreaterThan(0);
    for (const e of enquiries) expect(classIds.has(e.classApplied)).toBe(true);
  });

  it('stores bilingual fields as {en, bn} and drafts as DRAFT', async () => {
    const notice = await prisma.notice.findFirstOrThrow({ orderBy: { date: 'desc' } });
    expect(notice.title).toEqual({ en: expect.any(String), bn: expect.any(String) });
    expect(['DRAFT', 'PUBLISHED']).toContain(notice.status);

    const mockDrafts = read<Raw[]>('notices.json').filter((n) => n.status === 'DRAFT').length;
    expect(await prisma.notice.count({ where: { status: 'DRAFT' } })).toBe(mockDrafts);
  });

  it('creates demo admins with hashed passwords, never plaintext', async () => {
    const admins = await prisma.admin.findMany();
    expect(admins.length).toBe(read<Raw[]>('admins.json').length);
    for (const a of admins) {
      expect(a.passwordHash).toMatch(/^\$2[aby]\$12\$/); // bcrypt, cost 12
    }
    const inactive = read<Raw[]>('admins.json').filter((a) => a.active === false).length;
    expect(await prisma.admin.count({ where: { active: false } })).toBe(inactive);
  });
});
