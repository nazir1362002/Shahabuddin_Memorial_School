import type { Prisma } from '@prisma/client';
import { prisma } from '../../src/lib/prisma';

export const bi = (en: string, bn: string): { en: string; bn: string } => ({ en, bn });

export const day = (s: string): Date => new Date(`${s}T00:00:00.000Z`);

/** The five notice categories the mock ships with (ids are slugs). */
export async function seedCategories(
  ids = ['general', 'exam', 'admission', 'holiday', 'event'],
): Promise<void> {
  const names: Record<string, [string, string]> = {
    general: ['General', 'সাধারণ'],
    exam: ['Examination', 'পরীক্ষা'],
    admission: ['Admission', 'ভর্তি'],
    holiday: ['Holiday', 'ছুটি'],
    event: ['Event', 'অনুষ্ঠান'],
  };
  await prisma.noticeCategory.createMany({
    data: ids.map((id) => ({ id, name: bi(...names[id]) })),
    skipDuplicates: true,
  });
}

type Status = 'DRAFT' | 'PUBLISHED';

export const makeNotice = (over: Partial<Prisma.NoticeUncheckedCreateInput> = {}) =>
  prisma.notice.create({
    data: {
      title: bi('A notice', 'একটি নোটিশ'),
      body: bi('Body text', 'বিস্তারিত'),
      categoryId: 'general',
      date: day('2026-11-10'),
      status: 'PUBLISHED' as Status,
      ...over,
    },
  });

export const makeNews = (over: Partial<Prisma.NewsUncheckedCreateInput> = {}) =>
  prisma.news.create({
    data: {
      title: bi('A news item', 'একটি সংবাদ'),
      date: day('2026-11-06'),
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makeEvent = (over: Partial<Prisma.EventUncheckedCreateInput> = {}) =>
  prisma.event.create({
    data: {
      title: bi('An event', 'একটি অনুষ্ঠান'),
      eventDate: day('2026-12-16'),
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makeTeacher = (over: Partial<Prisma.TeacherUncheckedCreateInput> = {}) =>
  prisma.teacher.create({
    data: {
      name: bi('A Teacher', 'একজন শিক্ষক'),
      designation: bi('Assistant Teacher', 'সহকারী শিক্ষক'),
      position: 'teacher',
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makeLeader = (over: Partial<Prisma.LeadershipMemberUncheckedCreateInput> = {}) =>
  prisma.leadershipMember.create({
    data: {
      name: bi('A Leader', 'একজন নেতা'),
      designation: bi('Chairman', 'চেয়ারম্যান'),
      message: bi('Welcome', 'স্বাগতম'),
      photo: '/assets/leader.jpg',
      hierarchyLevel: 1,
      displayOrder: 1,
      status: 'PUBLISHED',
      ...over,
    },
  });

/* ---------- Phase 4: structure data ---------- */

export const makeSection = (over: Partial<Prisma.AcademicSectionUncheckedCreateInput> = {}) =>
  prisma.academicSection.create({
    data: {
      name: bi('Primary', 'প্রাথমিক'),
      description: bi('Classes 1 to 5', 'প্রথম থেকে পঞ্চম শ্রেণি'),
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makeClass = (
  sectionId: string,
  over: Partial<Prisma.SchoolClassUncheckedCreateInput> = {},
) =>
  prisma.schoolClass.create({
    data: { name: bi('Class One', 'প্রথম শ্রেণি'), sectionId, sortOrder: 1, ...over },
  });

export const makeSubject = (
  sectionId: string,
  over: Partial<Prisma.SubjectUncheckedCreateInput> = {},
) => prisma.subject.create({ data: { name: bi('Mathematics', 'গণিত'), sectionId, ...over } });

export const makePage = (over: Partial<Prisma.PageUncheckedCreateInput> = {}) =>
  prisma.page.create({
    data: {
      slug: 'history',
      title: bi('Our History', 'আমাদের ইতিহাস'),
      body: bi('Founded long ago.', 'বহু আগে প্রতিষ্ঠিত।'),
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makeAchievement = (over: Partial<Prisma.AchievementUncheckedCreateInput> = {}) =>
  prisma.achievement.create({
    data: {
      title: bi('Students', 'শিক্ষার্থী'),
      value: 1200,
      suffix: '+',
      icon: 'users',
      sortOrder: 1,
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makePerformance = (
  over: Partial<Prisma.AcademicPerformanceUncheckedCreateInput> = {},
) =>
  prisma.academicPerformance.create({
    data: {
      year: 2025,
      exam: 'SSC',
      totalStudents: 100,
      passedStudents: 95,
      gpa5Students: 40,
      status: 'PUBLISHED',
      ...over,
    },
  });

/* ---------- Phase 5: documents and gallery ---------- */

export const makeAlbum = (over: Partial<Prisma.GalleryAlbumUncheckedCreateInput> = {}) =>
  prisma.galleryAlbum.create({
    data: {
      title: bi('Sports Day', 'ক্রীড়া দিবস'),
      category: 'sports',
      cover: '/assets/placeholder.jpg',
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makeImage = (
  albumId: string,
  over: Partial<Prisma.GalleryImageUncheckedCreateInput> = {},
) =>
  prisma.galleryImage.create({
    data: { albumId, caption: bi('A photo', 'একটি ছবি'), src: '/assets/placeholder.jpg', ...over },
  });

export const makeResult = (
  classId: string,
  over: Partial<Prisma.SchoolDocumentUncheckedCreateInput> = {},
) =>
  prisma.schoolDocument.create({
    data: {
      kind: 'result',
      title: bi('Annual Result', 'বার্ষিক ফলাফল'),
      year: 2026,
      exam: 'annual',
      classId,
      file: { name: 'result.pdf', url: '/assets/sample.pdf', size: 1000 },
      date: day('2026-10-30'),
      status: 'PUBLISHED',
      ...over,
    },
  });

export const makeResource = (over: Partial<Prisma.SchoolDocumentUncheckedCreateInput> = {}) =>
  prisma.schoolDocument.create({
    data: {
      kind: 'resource',
      title: bi('Syllabus', 'সিলেবাস'),
      category: 'syllabus',
      file: { name: 'syllabus.pdf', url: '/assets/sample.pdf', size: 1000 },
      date: day('2026-01-05'),
      status: 'PUBLISHED',
      ...over,
    },
  });

/** Tiny files that pass the content (magic byte) check of each type. */
export const files = {
  png: (size = 64): Buffer =>
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(Math.max(0, size - 8), 1),
    ]),
  jpg: (size = 64): Buffer =>
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(Math.max(0, size - 4), 1)]),
  webp: (size = 64): Buffer =>
    Buffer.concat([
      Buffer.from('RIFF'),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from('WEBP'),
      Buffer.alloc(Math.max(0, size - 12), 1),
    ]),
  pdf: (size = 64): Buffer =>
    Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(Math.max(0, size - 9), 32)]),
  svg: (inner = '<rect width="1" height="1"/>'): Buffer =>
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`),
};
