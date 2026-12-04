/**
 * Low-level HTTP layer for the real API (Phase 7).
 *
 * - One fetch wrapper: JSON in / JSON out, multipart for uploads.
 * - The access token lives in sessionStorage (cleared when the tab closes). The refresh token is an
 *   httpOnly cookie that JavaScript cannot read; the server sets and rotates it.
 * - A request that fails with 401 TOKEN_EXPIRED is retried ONCE after a silent refresh. Several
 *   requests failing at the same time share one refresh call (the server rotates the cookie, so two
 *   parallel refreshes would trip its reuse detection and end the session).
 * - Server errors become an ApiError with the status, the code and the field details, so forms
 *   can show them next to the right field.
 */
import { API_BASE } from './endpoints.js';

const TOKEN_KEY = 'smsc_access_token';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(status === 404 ? 'Not found' : message || code || 'Request failed');
    this.name = 'ApiError';
    this.status = status; // 0 = the server could not be reached
    this.code = code; // e.g. VALIDATION_ERROR, FORBIDDEN, INVALID_CREDENTIALS
    this.details = details || []; // [{ field, code }]
  }

  /** { 'title.bn': 'bothLanguages', ... } for forms that keep errors by field name. */
  get fieldErrors() {
    const out = {};
    for (const d of this.details) if (d?.field && !(d.field in out)) out[d.field] = d.code;
    return out;
  }
}

/* ---------- access token ---------- */

export const tokenStore = {
  get() {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* private mode: the token then only lives until the next page load */
    }
  },
};

// AuthContext registers these so a refresh or an ended session reaches the UI.
let handlers = { onRefreshed: () => {}, onEnded: () => {} };
export const setSessionHandlers = (next) => {
  handlers = { ...handlers, ...next };
};

/* ---------- plumbing ---------- */

function buildUrl(path, query) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
  });
  const qs = params.toString();
  return `${API_BASE}${path}${qs ? `?${qs}` : ''}`;
}

async function parse(res) {
  if (res.status === 204) return null;
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function toError(res, body) {
  const e = body?.error;
  return new ApiError(res.status, e?.code, e?.message, e?.details);
}

async function send(method, path, { query, body, form, auth = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (auth) {
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  let payload;
  if (form) payload = form; // the browser sets the multipart boundary itself
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(buildUrl(path, query), { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and try again.');
  }
  const data = await parse(res);
  if (!res.ok) throw toError(res, data);
  return { data, headers: res.headers };
}

/* ---------- silent refresh (one at a time) ---------- */

let refreshing = null;

export function refreshSession() {
  if (!refreshing) {
    refreshing = send('POST', '/admin/auth/refresh')
      .then(({ data }) => {
        tokenStore.set(data.accessToken);
        handlers.onRefreshed(data.admin);
        return data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

const SESSION_DEAD = new Set(['TOKEN_EXPIRED', 'INVALID_TOKEN', 'UNAUTHORIZED', 'INVALID_SESSION']);

/**
 * call(method, path, options) -> { data, headers }.
 * options.auth = true sends the bearer token and enables the one-time refresh retry.
 */
async function call(method, path, options = {}) {
  try {
    return await send(method, path, options);
  } catch (err) {
    if (!(options.auth && err instanceof ApiError && err.status === 401 && SESSION_DEAD.has(err.code))) throw err;
    try {
      await refreshSession();
    } catch {
      tokenStore.set(null);
      handlers.onEnded(); // refresh cookie missing, expired or reused: back to the sign-in screen
      throw err;
    }
    return send(method, path, options); // retried once with the new token
  }
}

export const request = async (method, path, options) => (await call(method, path, options)).data;

/** Like request() but also returns the X-Total-Count header (lists). */
export async function requestWithTotal(method, path, options) {
  const { data, headers } = await call(method, path, options);
  return { data, total: Number(headers.get('X-Total-Count')) || 0 };
}

export const http = {
  get: (path, options) => request('GET', path, options),
  post: (path, body, options) => request('POST', path, { ...options, body }),
  patch: (path, body, options) => request('PATCH', path, { ...options, body }),
  put: (path, body, options) => request('PUT', path, { ...options, body }),
  delete: (path, options) => request('DELETE', path, options),
  upload: (path, form, options) => request('POST', path, { ...options, form }),
};
