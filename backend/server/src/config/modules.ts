/**
 * Module keys, mirrored from the frontend (src/pages/admin/modules.js).
 * "assigned" modules can be given to a Content Admin; the super-only ones cannot.
 */
export const ASSIGNABLE_MODULES = [
  'notices',
  'news',
  'teachers',
  'leadership',
  'statistics',
  'gallery',
  'academics',
  'content',
  'enquiries',
  'results',
  'downloads',
] as const;

export const SUPER_ONLY_MODULES = ['users', 'settings', 'logs'] as const;

export type AssignableModule = (typeof ASSIGNABLE_MODULES)[number];
export type AdminRole = 'SUPER_ADMIN' | 'CONTENT_ADMIN';

/** Stored in `admins.modules` for Super Admins. */
export const ALL_MODULES = '*';
