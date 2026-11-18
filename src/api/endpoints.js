// REST API placeholder: where each frontend entity will live on the backend.
// Used by the future real client; the mock client in client.js ignores it.
export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export const ENDPOINTS = {
  // Public (published content only)
  notices: '/notices',
  noticeCategories: '/notice-categories',
  teachers: '/teachers',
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
  settings: '/site-settings',
  admissionEnquiries: '/admission-enquiries', // POST public, GET/PATCH admin
  contactMessages: '/contact-messages', // POST public, GET/PATCH admin

  // Admin only (JWT / session protected, role-checked on the server – NFR-005)
  login: '/admin/auth/login',
  admins: '/admin/admins',
  auditLogs: '/admin/audit-logs',
};
