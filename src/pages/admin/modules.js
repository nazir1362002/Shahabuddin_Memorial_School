import { LayoutDashboard, Bell, Users, Newspaper, Image as ImageIcon, BookOpen, Inbox, FileText, Download, Languages, Settings, ScrollText, ShieldCheck, BarChart3 } from 'lucide-react';

/**
 * Admin modules: one entry per sidebar item / route.
 * superOnly  = only Super Admin sees it (settings, logs, users).
 * Other modules are "assigned": a Content Admin can use a module only if its key
 * is in their `modules` list. Unassigned modules are shown locked in the sidebar.
 * always     = visible to every signed-in admin.
 */
export const ADMIN_MODULES = [
  { key: 'dashboard', path: '/admin', label: 'Dashboard', icon: LayoutDashboard, always: true, group: 'main', fr: 'FR-021' },

  { key: 'notices', path: '/admin/notices', label: 'Notices', icon: Bell, group: 'content', fr: 'FR-024, FR-035' },
  { key: 'news', path: '/admin/news', label: 'News & Events', icon: Newspaper, group: 'content', fr: 'FR-026, FR-035' },
  { key: 'teachers', path: '/admin/teachers', label: 'Teachers & Staff', icon: Users, group: 'content', fr: 'FR-025' },
  {
    key: 'leadership',
    path: '/admin/leadership',
    label: 'Leadership Management',
    icon: Users,
    group: 'content',
    fr: 'Leadership',
  },
  {
    key: 'statistics',
    path: '/admin/statistics',
    label: 'School Statistics',
    icon: BarChart3,
    group: 'content', fr: 'FR-036'
  },
  { key: 'gallery', path: '/admin/gallery', label: 'Gallery', icon: ImageIcon, group: 'content', fr: 'FR-027' },
  { key: 'academics', path: '/admin/academics', label: 'Academic Info', icon: BookOpen, group: 'content', fr: 'FR-028' },
  { key: 'content', path: '/admin/bilingual-content', label: 'Bilingual Content', icon: Languages, group: 'content', fr: 'FR-032' },

  { key: 'enquiries', path: '/admin/admission-enquiries', label: 'Enquiries', icon: Inbox, group: 'files', fr: 'FR-029' },
  { key: 'results', path: '/admin/results', label: 'Result Documents', icon: FileText, group: 'files', fr: 'FR-030' },
  { key: 'downloads', path: '/admin/downloads', label: 'Downloads', icon: Download, group: 'files', fr: 'FR-031' },

  { key: 'users', path: '/admin/users', label: 'Admin Users & Roles', icon: ShieldCheck, group: 'system', superOnly: true, fr: 'FR-022, FR-023' },
  { key: 'settings', path: '/admin/settings', label: 'Site Settings', icon: Settings, group: 'system', superOnly: true, fr: 'FR-033' },
  { key: 'logs', path: '/admin/activity-logs', label: 'Activity Logs', icon: ScrollText, group: 'system', superOnly: true, fr: 'FR-034' },
];

export const GROUP_LABELS = { main: '', content: 'Content', files: 'Enquiries & files', system: 'System (Super Admin)' };

// Can this admin open this module?
export const canAccessModule = (mod, admin) => {
  if (!admin) return false;
  if (mod.always) return true;
  if (admin.role === 'SUPER_ADMIN') return true;
  if (mod.superOnly) return false;
  return (admin.modules || []).includes(mod.key);
};

export const findModuleForPath = (pathname) =>
  [...ADMIN_MODULES].filter((m) => m.path !== '/admin').find((m) => pathname.startsWith(m.path)) || ADMIN_MODULES[0];
