/**
 * MOCK API CLIENT (stubs).
 *
 * Every function returns a Promise and waits a little, like a real HTTP call,
 * so loading states are visible. Data lives in memory: admin changes show up on
 * the public pages until the browser is refreshed.
 *
 * Replace the body of each function with fetch(API_BASE + ENDPOINTS[entity]) when
 * the backend exists. Keep the function names so pages do not change.
 */
import notices from '../mock/notices.json';
import noticeCategories from '../mock/noticeCategories.json';
import teachers from '../mock/teachers.json';
import leadershipMembers from '../mock/leadershipMembers.json';
import academics from '../mock/academics.json';
import news from '../mock/news.json';
import events from '../mock/events.json';
import achievements from '../mock/achievements.json';
import academicPerformance from '../mock/academicPerformance.json';
import gallery from '../mock/gallery.json';
import documents from '../mock/documents.json';
import enquiries from '../mock/enquiries.json';
import pages from '../mock/pages.json';
import auditLogs from '../mock/auditLogs.json';
import siteSettings from '../mock/siteSettings.json';
import admins from '../mock/admins.json';

const clone = (x) => JSON.parse(JSON.stringify(x));

const db = {
  notices: clone(notices),
  noticeCategories: clone(noticeCategories),
  teachers: clone(teachers),
  leadershipMembers: clone(leadershipMembers),
  academicSections: clone(academics.academicSections),
  clubs: clone(academics.clubs || []),
  classes: clone(academics.classes),
  subjects: clone(academics.subjects),
  news: clone(news),
  events: clone(events),
  achievements: clone(achievements),
  academicPerformance: clone(academicPerformance),
  galleryAlbums: clone(gallery.albums),
  galleryImages: clone(gallery.images),
  documents: clone(documents),
  admissionEnquiries: clone(enquiries.admissionEnquiries),
  contactMessages: clone(enquiries.contactMessages),
  pages: clone(pages),
  auditLogs: clone(auditLogs),
  admins: clone(admins),
};
let settings = clone(siteSettings);
let currentAdmin = 'System';

// SRS entity names used in the audit log (FR-034).
const ENTITY_LABEL = {
  notices: 'Notice',
  teachers: 'Teacher',
  leadershipMembers: 'LeadershipMember',
  news: 'News',
  events: 'Event',
  achievements: 'SchoolAchievement',
  academicPerformance: 'AcademicPerformance',
  galleryAlbums: 'GalleryAlbum',
  galleryImages: 'GalleryImage',
  documents: 'Document',
  admissionEnquiries: 'AdmissionEnquiry',
  contactMessages: 'ContactMessage',
  academicSections: 'AcademicSection',
  classes: 'Class',
  subjects: 'Subject',
  pages: 'Page',
  admins: 'Admin',
};

const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms + Math.random() * 150));
const isPublished = (item) => !('status' in item) || item.status === 'PUBLISHED';
const newId = (entity) => `${entity.slice(0, 3)}-${Date.now().toString(36)}`;

function log(action, entity, entityId) {
  db.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    action,
    entityType: ENTITY_LABEL[entity] || entity,
    entityId,
    admin: currentAdmin,
    timestamp: new Date().toISOString(),
  });
}

export const api = {
  setCurrentAdmin(name) {
    currentAdmin = name;
  },

  /* ---------- Generic reads / writes ---------- */

  // publicOnly=true returns PUBLISHED items only (SRS §4.3).
  async list(entity, { publicOnly = false } = {}) {
    await wait();
    const rows = publicOnly ? db[entity].filter(isPublished) : db[entity];
    return clone(rows);
  },

  async get(entity, id, { publicOnly = false } = {}) {
    await wait();
    const found = db[entity].find((x) => x.id === id);
    if (!found || (publicOnly && !isPublished(found))) throw new Error('Not found');
    return clone(found);
  },


  async create(entity, data) {
    await wait();
    const { password: _password, ...rest } = data; // eslint-disable-line no-unused-vars
    const item = { ...rest, id: newId(entity) };
    //const item = { ...data, id: newId(entity) };
    db[entity].unshift(item);
    log(item.status === 'PUBLISHED' ? 'PUBLISH' : 'CREATE', entity, item.id);
    return clone(item);
  },

  async update(entity, id, data) {
    await wait();
    const index = db[entity].findIndex((x) => x.id === id);
    if (index < 0) throw new Error('Not found');
    const before = db[entity][index];
    const after = { ...before, ...data, id };
    db[entity][index] = after;
    let action = 'UPDATE';
    if (before.status !== after.status && after.status === 'PUBLISHED') action = 'PUBLISH';
    if (before.status !== after.status && after.status === 'DRAFT') action = 'UNPUBLISH';
    log(action, entity, id);
    return clone(after);
  },

  async remove(entity, id) {
    await wait();
    db[entity] = db[entity].filter((x) => x.id !== id);
    log('DELETE', entity, id);
    return { ok: true };
  },
  async resetAdminPassword(id, password) {
    await wait();
    if (!password || password.length < 10) throw new Error('passwordTooShort');
    if (!db.admins.find((a) => a.id === id)) throw new Error('Not found');
    log('UPDATE', 'admins', id);
    return { ok: true };
  },

  /* ---------- Public form submissions (FR-013, FR-017) ---------- */

  async submitAdmissionEnquiry(data) {
    await wait(500);
    db.admissionEnquiries.unshift({ ...data, id: newId('admissionEnquiries'), status: 'NEW', createdAt: new Date().toISOString() });
    return { ok: true };
  },

  async submitContactMessage(data) {
    await wait(500);
    db.contactMessages.unshift({ ...data, id: newId('contactMessages'), status: 'NEW', createdAt: new Date().toISOString() });
    return { ok: true };
  },

  /* ---------- Site settings (FR-033) ---------- */

  async getSettings() {
    await wait(100);
    return clone(settings);
  },

  async updateSettings(data) {
    await wait();
    settings = { ...settings, ...data };
    log('UPDATE', 'settings', '1');
    db.auditLogs[0].entityType = 'SiteSettings';
    return clone(settings);
  },

  /* ---------- Gallery: images of published albums only ---------- */

  async publicGalleryImages() {
    await wait();
    const published = new Set(db.galleryAlbums.filter(isPublished).map((a) => a.id));
    return clone(db.galleryImages.filter((img) => published.has(img.albumId)));
  },

  /* ---------- Auth stub ---------- */

  async login(email, password) {
    await wait(400);
    const found = db.admins.find((a) => a.email.toLowerCase() === String(email).trim().toLowerCase());
    // Stub only: accepts any non-empty password for a known demo account.
    if (!found || !password || !found.active) throw new Error('INVALID_CREDENTIALS');
    return clone(found);
  },
};
