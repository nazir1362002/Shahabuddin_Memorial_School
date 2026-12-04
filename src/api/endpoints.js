// REST API paths for each frontend entity (Phase 7: used by the real client in client.js).
export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

// Entity name used by the pages -> path under /api (public) and /api/admin (admin).
export const ENDPOINTS = {
  notices: '/notices',
  noticeCategories: '/notice-categories',
  teachers: '/teachers',
  leadershipMembers: '/leadership-members',
  academicSections: '/academic-sections',
  classes: '/classes',
  subjects: '/subjects',
  news: '/news',
  events: '/events',
  achievements: '/achievements',
  academicPerformance: '/academic-performance',
  galleryAlbums: '/gallery/albums',
  galleryImages: '/gallery/images',
  documents: '/documents', // ?kind=result|resource&year=&exam=&classId=
  pages: '/pages',
  admissionEnquiries: '/admission-enquiries', // POST public, GET/PATCH admin
  contactMessages: '/contact-messages', // POST public, GET/PATCH admin
  admins: '/admins', // admin only
  auditLogs: '/audit-logs', // admin only
};

// Lookups without a status are public to everyone, so every screen reads them from the public
// endpoint. This keeps a Content Admin without the "academics" module from getting a 403 when a
// form only needs the list of classes for a drop-down. Writes still go to /api/admin and are
// module-protected.
export const PUBLIC_LOOKUPS = new Set(['classes', 'subjects', 'noticeCategories']);

// Which upload context the server expects for each file field: [entity, field] -> context.
// (Contexts decide the allowed types and size; see server README, Phase 5.)
export const UPLOAD_CONTEXTS = {
  'notices.attachment': 'attachment',
  'teachers.photo': 'photo',
  'leadershipMembers.photo': 'photo',
  'news.image': 'cover',
  'events.image': 'cover',
  'galleryAlbums.cover': 'cover',
  'galleryImages.src': 'gallery-image',
  'documents.file': 'document-pdf',
  'settings.logo': 'logo',
};
