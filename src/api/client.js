/**
 * REAL API CLIENT (Phase 7).
 *
 * Same function names and the same return values as the old mock, so the pages do not change:
 * list / get / create / update / remove, submitAdmissionEnquiry, submitContactMessage, getSettings,
 * updateSettings, publicGalleryImages, login, setCurrentAdmin (kept as a harmless no-op).
 * New: logout, me, changePassword, refresh (used by AuthContext), resetAdminPassword,
 * getSummary (dashboard) and upload (FileInput).
 *
 * Public pages call api.list(entity, { publicOnly: true }) -> GET /api/<entity> (published only).
 * Admin screens call api.list(entity) -> GET /api/admin/<entity> (drafts included, module-protected).
 */
import { ENDPOINTS, PUBLIC_LOOKUPS } from './endpoints.js';
import { ApiError, http, requestWithTotal, tokenStore, refreshSession } from './http.js';

export { ApiError };

const pathOf = (entity) => {
  const p = ENDPOINTS[entity];
  if (!p) throw new Error(`Unknown entity: ${entity}`);
  return p;
};

// Public or admin route for one entity.
const route = (entity, publicOnly) => {
  const usePublic = publicOnly || PUBLIC_LOOKUPS.has(entity);
  return { path: usePublic ? pathOf(entity) : `/admin${pathOf(entity)}`, auth: !usePublic };
};

// The audit log answers with { admin, timestamp, ... } already, as the Activity Logs screen expects.
// Ask for the biggest page the server allows: the screens filter and search in the browser.
const PAGE = { limit: 500 };

export const api = {
  // Kept so old callers do not break; the server now records the acting admin from the token.
  setCurrentAdmin() {},

  /* ---------- Generic reads / writes ---------- */

  async list(entity, { publicOnly = false, query } = {}) {
    const { path, auth } = route(entity, publicOnly);
    return http.get(path, { auth, query: { ...PAGE, ...query } });
  },

  // Like list() but also returns the X-Total-Count header: { rows, total }.
  async listWithTotal(entity, { publicOnly = false, query } = {}) {
    const { path, auth } = route(entity, publicOnly);
    const { data, total } = await requestWithTotal('GET', path, { auth, query: { ...PAGE, ...query } });
    return { rows: data, total };
  },

  async get(entity, id, { publicOnly = false } = {}) {
    const { path, auth } = route(entity, publicOnly);
    return http.get(`${path}/${encodeURIComponent(id)}`, { auth });
  },

  async create(entity, data) {
    return http.post(`/admin${pathOf(entity)}`, data, { auth: true });
  },

  // PATCH. A body of just { status } publishes or unpublishes (the server runs the bilingual rule
  // and writes a PUBLISH / UNPUBLISH audit row).
  async update(entity, id, data) {
    return http.patch(`/admin${pathOf(entity)}/${encodeURIComponent(id)}`, data, { auth: true });
  },

  async remove(entity, id) {
    return http.delete(`/admin${pathOf(entity)}/${encodeURIComponent(id)}`, { auth: true });
  },

  /* ---------- Public form submissions (FR-013, FR-017) ---------- */

  async submitAdmissionEnquiry(data) {
    return http.post('/admission-enquiries', data);
  },

  async submitContactMessage(data) {
    return http.post('/contact-messages', data);
  },

  /* ---------- Site settings (FR-033) ---------- */

  async getSettings() {
    return http.get('/site-settings');
  },

  async updateSettings(data) {
    return http.put('/admin/site-settings', data, { auth: true });
  },

  /* ---------- Gallery: images of published albums only ---------- */

  async publicGalleryImages() {
    return http.get('/gallery/images', { query: PAGE });
  },

  /* ---------- Admin users ---------- */

  // Super Admin sets a new temporary password; the person must change it at next sign-in.
  async resetAdminPassword(id, password) {
    return http.post(`/admin/admins/${encodeURIComponent(id)}/reset-password`, { password }, { auth: true });
  },

  /* ---------- Dashboard ---------- */

  // Counts per module the caller may use (plus recentActivity for a Super Admin).
  async getSummary() {
    return http.get('/admin/summary', { auth: true });
  },

  /* ---------- Uploads ---------- */

  // context: photo | cover | gallery-image | logo | attachment | document-pdf. Resolves to { name, url, size }.
  async upload(context, file) {
    const form = new FormData();
    form.append('context', context); // before the file, so the server knows the limits first
    form.append('file', file);
    return http.upload('/admin/uploads', form, { auth: true });
  },

  /* ---------- Auth ---------- */

  // -> { admin, accessToken, expiresIn }. The refresh cookie is set by the server.
  async login(email, password) {
    const session = await http.post('/admin/auth/login', { email, password });
    tokenStore.set(session.accessToken);
    return session;
  },

  async logout() {
    try {
      await http.post('/admin/auth/logout');
    } catch {
      /* signing out locally is enough if the server cannot be reached */
    } finally {
      tokenStore.set(null);
    }
  },

  // Checks the stored access token (refreshing it silently if it expired) and returns the profile.
  async me() {
    return http.get('/admin/auth/me', { auth: true });
  },

  // Silent refresh through the httpOnly cookie -> { admin, accessToken, expiresIn }.
  async refresh() {
    return refreshSession();
  },

  async changePassword(currentPassword, newPassword) {
    const session = await http.post('/admin/auth/change-password', { currentPassword, newPassword }, { auth: true });
    tokenStore.set(session.accessToken);
    return session;
  },
};

// Used by FileInput / CrudManager to turn server error codes into short messages.
export const MESSAGES = {
  invalid: 'This value is not valid.',
  duplicate: 'This value is already used.',
  inUse: 'This item is still used elsewhere, so it cannot be removed.',
  exceedsTotal: 'This cannot be more than the total number of students.',
  maxLength: 'This is too long.',
  passwordTooShort: 'Use at least 10 characters.',
  invalidType: 'This file type is not allowed.',
  tooLarge: 'The file is too large.',
  incorrect: 'Incorrect password.',
  sameAsCurrent: 'Choose a password different from the current one.',
};
// Codes the app already translates (required, email, phone, minLen, maxLen, bothLanguages) are left
// as they are, so FormField shows its own translated message; the others get the text above.
export const explain = (code) => MESSAGES[code] || code;

// { 'title.bn': 'bothLanguages' } from any error, or {} (used by every form).
export const fieldErrorsOf = (err) => {
  const raw = err instanceof ApiError ? err.fieldErrors : {};
  return Object.fromEntries(Object.entries(raw).map(([field, code]) => [field, explain(code)]));
};
