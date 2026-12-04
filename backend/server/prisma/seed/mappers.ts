/**
 * Mock JSON (the frontend's src/mock/*.json) -> database rows.
 * Ids become deterministic UUIDs; every reference is remapped the same way.
 */
import { Prisma } from '@prisma/client';
import { KIND, uid, type Kind } from './ids';

export type Raw = Record<string, unknown>;

/* ---------- small coercion helpers ---------- */

const asStr = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : v === null || v === undefined ? fallback : String(v);

const txt = (v: unknown): string | null => {
  const s = asStr(v).trim();
  return s === '' ? null : s;
};

const asNum = (v: unknown): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Expected a number but got ${JSON.stringify(v)}`);
  return n;
};

const asDate = (v: unknown): Date => {
  const d = new Date(`${asStr(v).slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()))
    throw new Error(`Expected a YYYY-MM-DD date but got ${JSON.stringify(v)}`);
  return d;
};

const asDateTime = (v: unknown): Date => {
  const d = new Date(asStr(v));
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

/** {en, bn} object (a bare string becomes {en: string, bn: ""}). */
const bi = (v: unknown): Prisma.InputJsonObject => {
  if (v && typeof v === 'object') {
    const o = v as Raw;
    return { en: asStr(o.en), bn: asStr(o.bn) };
  }
  return { en: asStr(v), bn: '' };
};
const biOpt = (v: unknown): Prisma.InputJsonObject | typeof Prisma.DbNull =>
  v === null || v === undefined ? Prisma.DbNull : bi(v);

/** {name, url, size}; publicId is absent for mock files (they are static assets). */
const fileObj = (v: unknown): Prisma.InputJsonObject => {
  if (!v || typeof v !== 'object') throw new Error('Expected a file object {name, url, size}');
  const o = v as Raw;
  return { name: asStr(o.name), url: asStr(o.url), size: Number(o.size) || 0 };
};
const fileOpt = (v: unknown): Prisma.InputJsonObject | typeof Prisma.DbNull =>
  v === null || v === undefined ? Prisma.DbNull : fileObj(v);

// Mock rows without a status are always-public lookups; treat them as published.
const status = (v: unknown): 'DRAFT' | 'PUBLISHED' => (v === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');
const triage = (v: unknown): 'NEW' | 'REVIEWED' | 'CLOSED' =>
  v === 'REVIEWED' || v === 'CLOSED' ? v : 'NEW';

/* ---------- notices ---------- */

export const mapNoticeCategory = (r: Raw): Prisma.NoticeCategoryCreateManyInput => ({
  id: asStr(r.id),
  name: bi(r.name),
});

export const mapNotice = (r: Raw): Prisma.NoticeCreateManyInput => ({
  id: uid(KIND.notice, asStr(r.id)),
  title: bi(r.title),
  body: r.body == null ? { en: '', bn: '' } : bi(r.body),
  categoryId: asStr(r.categoryId),
  date: asDate(r.date),
  attachment: fileOpt(r.attachment),
  status: status(r.status),
});

/* ---------- people ---------- */

export const mapTeacher = (r: Raw): Prisma.TeacherCreateManyInput => ({
  id: uid(KIND.teacher, asStr(r.id)),
  name: bi(r.name),
  designation: bi(r.designation),
  bio: biOpt(r.bio),
  photo: txt(r.photo),
  position: asStr(r.position) || (r.type === 'staff' ? 'staff' : 'teacher'),
  status: status(r.status),
});

export const mapLeadership = (r: Raw): Prisma.LeadershipMemberCreateManyInput => ({
  id: uid(KIND.leadership, asStr(r.id)),
  name: bi(r.name),
  designation: bi(r.designation),
  message: bi(r.message),
  photo: asStr(r.photo),
  hierarchyLevel: asNum(r.hierarchyLevel),
  displayOrder: asNum(r.displayOrder),
  status: status(r.status),
});

/* ---------- news and events ---------- */

export const mapNews = (r: Raw): Prisma.NewsCreateManyInput => ({
  id: uid(KIND.news, asStr(r.id)),
  title: bi(r.title),
  summary: biOpt(r.summary),
  body: biOpt(r.body),
  image: txt(r.image),
  date: asDate(r.date),
  status: status(r.status),
});

export const mapEvent = (r: Raw): Prisma.EventCreateManyInput => ({
  id: uid(KIND.event, asStr(r.id)),
  title: bi(r.title),
  summary: biOpt(r.summary),
  body: biOpt(r.body),
  image: txt(r.image),
  eventDate: asDate(r.eventDate ?? r.date),
  location: biOpt(r.location),
  status: status(r.status),
});

/* ---------- gallery ---------- */

export const mapAlbum = (r: Raw): Prisma.GalleryAlbumCreateManyInput => ({
  id: uid(KIND.album, asStr(r.id)),
  title: bi(r.title),
  category: asStr(r.category),
  cover: txt(r.cover),
  status: status(r.status),
});

export const mapGalleryImage = (r: Raw): Prisma.GalleryImageCreateManyInput => ({
  id: uid(KIND.image, asStr(r.id)),
  albumId: uid(KIND.album, asStr(r.albumId)),
  caption: biOpt(r.caption),
  src: asStr(r.src),
});

/* ---------- academics ---------- */

export const mapSection = (r: Raw): Prisma.AcademicSectionCreateManyInput => ({
  id: uid(KIND.section, asStr(r.id)),
  name: bi(r.name),
  description: biOpt(r.description),
  status: status(r.status),
});

export const mapClass = (r: Raw): Prisma.SchoolClassCreateManyInput => ({
  id: uid(KIND.class, asStr(r.id)),
  name: bi(r.name),
  sectionId: uid(KIND.section, asStr(r.sectionId)),
  sortOrder: asNum(r.order ?? r.sortOrder), // the API calls this field "order"
});

export const mapSubject = (r: Raw): Prisma.SubjectCreateManyInput => ({
  id: uid(KIND.subject, asStr(r.id)),
  name: bi(r.name),
  sectionId: uid(KIND.section, asStr(r.sectionId)),
});

/* ---------- documents ---------- */

export const mapDocument = (r: Raw): Prisma.SchoolDocumentCreateManyInput => {
  const kind = asStr(r.kind) === 'resource' ? 'resource' : 'result';
  const isResult = kind === 'result';
  return {
    id: uid(KIND.document, asStr(r.id)),
    kind,
    title: bi(r.title),
    year: isResult ? asNum(r.year) : null, // mock stores "2026" as a string
    exam: isResult ? asStr(r.exam) : null,
    classId: isResult ? uid(KIND.class, asStr(r.classId)) : null,
    category: isResult ? null : asStr(r.category),
    file: fileObj(r.file),
    date: asDate(r.date),
    status: status(r.status),
  };
};

/* ---------- pages and statistics ---------- */

export const mapPage = (r: Raw): Prisma.PageCreateManyInput => ({
  id: uid(KIND.page, asStr(r.id ?? r.slug)),
  slug: asStr(r.slug),
  title: bi(r.title),
  body: bi(r.body),
  author: biOpt(r.author),
  status: status(r.status),
});

export const mapAchievement = (r: Raw): Prisma.AchievementCreateManyInput => ({
  id: uid(KIND.achievement, asStr(r.id)),
  title: bi(r.title),
  value: asNum(r.value),
  suffix: txt(r.suffix),
  icon: asStr(r.icon),
  sortOrder: r.sortOrder == null ? 1 : asNum(r.sortOrder),
  status: status(r.status),
});

export const mapPerformance = (r: Raw): Prisma.AcademicPerformanceCreateManyInput => ({
  id: uid(KIND.performance, asStr(r.id)),
  year: asNum(r.year),
  exam: asStr(r.exam),
  totalStudents: asNum(r.totalStudents),
  passedStudents: asNum(r.passedStudents),
  gpa5Students: asNum(r.gpa5Students),
  status: status(r.status),
});

/* ---------- public forms and settings ---------- */

export const mapAdmissionEnquiry = (r: Raw): Prisma.AdmissionEnquiryCreateManyInput => ({
  id: uid(KIND.admissionEnquiry, asStr(r.id)),
  name: asStr(r.name),
  guardianName: asStr(r.guardianName),
  phone: asStr(r.phone),
  email: txt(r.email),
  classApplied: uid(KIND.class, asStr(r.classApplied)),
  message: txt(r.message),
  status: triage(r.status),
  createdAt: asDateTime(r.createdAt),
  updatedAt: asDateTime(r.createdAt),
});

export const mapContactMessage = (r: Raw): Prisma.ContactMessageCreateManyInput => ({
  id: uid(KIND.contactMessage, asStr(r.id)),
  name: asStr(r.name),
  email: asStr(r.email),
  phone: txt(r.phone),
  subject: asStr(r.subject),
  message: asStr(r.message),
  status: triage(r.status),
  createdAt: asDateTime(r.createdAt),
  updatedAt: asDateTime(r.createdAt),
});

export const mapSiteSettings = (r: Raw): Prisma.SiteSettingsCreateManyInput => ({
  id: 1,
  schoolName: bi(r.schoolName),
  tagline: biOpt(r.tagline),
  logo: txt(r.logo),
  address: biOpt(r.address),
  phone: txt(r.phone),
  email: txt(r.email),
  officeHours: biOpt(r.officeHours),
  mapEmbedUrl: txt(r.mapEmbedUrl),
  social: r.social && typeof r.social === 'object' ? (r.social as Prisma.InputJsonObject) : {},
});

/* ---------- admins and audit trail ---------- */

export const mapAdmin = (r: Raw, passwordHash: string): Prisma.AdminCreateManyInput => ({
  id: uid(KIND.admin, asStr(r.id)),
  name: asStr(r.name),
  email: asStr(r.email).trim().toLowerCase(),
  passwordHash,
  role: r.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'CONTENT_ADMIN',
  modules: Array.isArray(r.modules) ? (r.modules as Prisma.InputJsonArray) : [],
  active: r.active !== false,
  mustChangePassword: false,
});

// Audit rows point at mock ids; remap them to the new UUIDs where the entity is seeded.
const AUDIT_ENTITY_KIND: Record<string, Kind> = {
  Notice: KIND.notice,
  Teacher: KIND.teacher,
  LeadershipMember: KIND.leadership,
  News: KIND.news,
  Event: KIND.event,
  GalleryAlbum: KIND.album,
  GalleryImage: KIND.image,
  Document: KIND.document,
  AdmissionEnquiry: KIND.admissionEnquiry,
  ContactMessage: KIND.contactMessage,
  AcademicSection: KIND.section,
  Class: KIND.class,
  Subject: KIND.subject,
  Page: KIND.page,
  Admin: KIND.admin,
};

export const mapAuditLog = (
  r: Raw,
  adminIdByName: Map<string, string>,
): Prisma.AuditLogCreateManyInput => {
  const entityType = asStr(r.entityType);
  const kind = AUDIT_ENTITY_KIND[entityType];
  const rawId = asStr(r.entityId);
  const adminName = asStr(r.admin, 'System');
  return {
    adminId: adminIdByName.get(adminName) ?? null,
    adminName,
    action: asStr(r.action),
    entityType,
    entityId: kind ? uid(kind, rawId) : rawId,
    loggedAt: asDateTime(r.timestamp),
  };
};
