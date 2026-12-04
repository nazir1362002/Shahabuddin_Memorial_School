import fs from 'node:fs';
import path from 'node:path';
import { Prisma, type PrismaClient } from '@prisma/client';
import { hashPassword, passwordPolicyError } from '../../src/lib/password';
import { KIND, uid } from './ids';
import * as m from './mappers';
import { readJsonFile } from './read-json';

export const DEFAULT_DATA_DIR = path.resolve(__dirname, 'data');

/** Every file the seed reads (copied from the frontend's src/mock by `npm run seed:import`). */
export const SEED_FILES = [
  'noticeCategories.json',
  'siteSettings.json',
  'academics.json',
  'notices.json',
  'teachers.json',
  'leadershipMembers.json',
  'news.json',
  'events.json',
  'achievements.json',
  'academicPerformance.json',
  'gallery.json',
  'documents.json',
  'pages.json',
  'enquiries.json',
  'admins.json',
  'auditLogs.json',
] as const;

export interface SeedOptions {
  /** Insert the mock content (notices, news, teachers...). Lookups are always inserted. */
  seedContent: boolean;
  /** Create the demo admin accounts from admins.json (never in production). */
  demoAdmins: boolean;
  demoPassword?: string;
  dataDir?: string;
  log?: (message: string) => void;
}

export type SeedReport = Record<string, number>;

interface AcademicsFile {
  academicSections: m.Raw[];
  classes: m.Raw[];
  subjects: m.Raw[];
}
interface GalleryFile {
  albums: m.Raw[];
  images: m.Raw[];
}
interface EnquiriesFile {
  admissionEnquiries: m.Raw[];
  contactMessages: m.Raw[];
}

/**
 * Insert-if-missing: re-running never overwrites rows the school has edited since.
 * All inserts run in ONE transaction, in dependency order.
 */
export async function runSeed(prisma: PrismaClient, opts: SeedOptions): Promise<SeedReport> {
  const dataDir = opts.dataDir ?? DEFAULT_DATA_DIR;
  const log = opts.log ?? (() => undefined);

  const read = <T>(file: string): T => {
    const full = path.join(dataDir, file);
    if (!fs.existsSync(full)) {
      throw new Error(`Missing seed file ${full}. Run "npm run seed:import" first.`);
    }
    return readJsonFile<T>(full);
  };

  const steps: Array<[label: string, op: Prisma.PrismaPromise<Prisma.BatchPayload>]> = [];
  const add = (label: string, op: Prisma.PrismaPromise<Prisma.BatchPayload>): void => {
    steps.push([label, op]);
  };

  // Lookups: always present, otherwise the admin forms have nothing to choose from.
  add(
    'noticeCategories',
    prisma.noticeCategory.createMany({
      data: read<m.Raw[]>('noticeCategories.json').map(m.mapNoticeCategory),
      skipDuplicates: true,
    }),
  );
  add(
    'siteSettings',
    prisma.siteSettings.createMany({
      data: [m.mapSiteSettings(read<m.Raw>('siteSettings.json'))],
      skipDuplicates: true,
    }),
  );

  if (opts.seedContent) {
    const academics = read<AcademicsFile>('academics.json');
    for (const key of ['academicSections', 'classes', 'subjects'] as const) {
      if (!Array.isArray(academics[key])) {
        throw new Error(`academics.json must contain an array named "${key}".`);
      }
    }
    const gallery = read<GalleryFile>('gallery.json');
    const enquiries = read<EnquiriesFile>('enquiries.json');

    add(
      'academicSections',
      prisma.academicSection.createMany({
        data: academics.academicSections.map(m.mapSection),
        skipDuplicates: true,
      }),
    );
    add(
      'classes',
      prisma.schoolClass.createMany({
        data: academics.classes.map(m.mapClass),
        skipDuplicates: true,
      }),
    );
    add(
      'subjects',
      prisma.subject.createMany({
        data: academics.subjects.map(m.mapSubject),
        skipDuplicates: true,
      }),
    );
    add(
      'notices',
      prisma.notice.createMany({
        data: read<m.Raw[]>('notices.json').map(m.mapNotice),
        skipDuplicates: true,
      }),
    );
    add(
      'teachers',
      prisma.teacher.createMany({
        data: read<m.Raw[]>('teachers.json').map(m.mapTeacher),
        skipDuplicates: true,
      }),
    );
    add(
      'leadershipMembers',
      prisma.leadershipMember.createMany({
        data: read<m.Raw[]>('leadershipMembers.json').map(m.mapLeadership),
        skipDuplicates: true,
      }),
    );
    add(
      'news',
      prisma.news.createMany({
        data: read<m.Raw[]>('news.json').map(m.mapNews),
        skipDuplicates: true,
      }),
    );
    add(
      'events',
      prisma.event.createMany({
        data: read<m.Raw[]>('events.json').map(m.mapEvent),
        skipDuplicates: true,
      }),
    );
    add(
      'galleryAlbums',
      prisma.galleryAlbum.createMany({
        data: gallery.albums.map(m.mapAlbum),
        skipDuplicates: true,
      }),
    );
    add(
      'galleryImages',
      prisma.galleryImage.createMany({
        data: gallery.images.map(m.mapGalleryImage),
        skipDuplicates: true,
      }),
    );
    add(
      'documents',
      prisma.schoolDocument.createMany({
        data: read<m.Raw[]>('documents.json').map(m.mapDocument),
        skipDuplicates: true,
      }),
    );
    add(
      'pages',
      prisma.page.createMany({
        data: read<m.Raw[]>('pages.json').map(m.mapPage),
        skipDuplicates: true,
      }),
    );
    add(
      'achievements',
      prisma.achievement.createMany({
        data: read<m.Raw[]>('achievements.json').map(m.mapAchievement),
        skipDuplicates: true,
      }),
    );
    add(
      'academicPerformance',
      prisma.academicPerformance.createMany({
        data: read<m.Raw[]>('academicPerformance.json').map(m.mapPerformance),
        skipDuplicates: true,
      }),
    );
    add(
      'admissionEnquiries',
      prisma.admissionEnquiry.createMany({
        data: enquiries.admissionEnquiries.map(m.mapAdmissionEnquiry),
        skipDuplicates: true,
      }),
    );
    add(
      'contactMessages',
      prisma.contactMessage.createMany({
        data: enquiries.contactMessages.map(m.mapContactMessage),
        skipDuplicates: true,
      }),
    );
  }

  // Demo accounts: development and test only, one shared password from the environment.
  const adminIdByName = new Map<string, string>();
  const adminsRaw = read<m.Raw[]>('admins.json');
  if (opts.demoAdmins) {
    const problem = opts.demoPassword
      ? passwordPolicyError(opts.demoPassword)
      : 'SEED_DEMO_PASSWORD is not set.';
    if (problem || !opts.demoPassword) {
      log(`Skipping demo admin accounts: ${problem}`);
    } else {
      const passwordHash = await hashPassword(opts.demoPassword);
      for (const raw of adminsRaw)
        adminIdByName.set(String(raw.name), uid(KIND.admin, String(raw.id)));
      add(
        'admins',
        prisma.admin.createMany({
          data: adminsRaw.map((r) => m.mapAdmin(r, passwordHash)),
          skipDuplicates: true,
        }),
      );
    }
  }

  // The trail is only seeded into an empty table, so re-runs never duplicate it.
  if (opts.seedContent && (await prisma.auditLog.count()) === 0) {
    const logs = read<m.Raw[]>('auditLogs.json');
    add(
      'auditLogs',
      prisma.auditLog.createMany({ data: logs.map((r) => m.mapAuditLog(r, adminIdByName)) }),
    );
  }

  const results = await prisma.$transaction(steps.map(([, op]) => op));
  const report: SeedReport = {};
  steps.forEach(([label], index) => {
    report[label] = results[index].count;
  });
  return report;
}
