// Form validators (NFR-006). Each returns an error code or null.
// Codes map to i18n keys under "validation.*".

export const required = (v) => (v === undefined || v === null || String(v).trim() === '' ? 'required' : null);

export const email = (v) => (!v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()) ? null : 'email');

// Bangladesh mobile numbers: 01XXXXXXXXX, optionally with +88 / 88 prefix.
export const phone = (v) =>
  !v || /^(\+?88)?01[3-9]\d{8}$/.test(String(v).replace(/[\s-]/g, '')) ? null : 'phone';

export const minLen = (n) => (v) => (!v || String(v).trim().length >= n ? null : 'minLen');

export const maxLen = (n) => (v) => (!v || String(v).length <= n ? null : 'maxLen');

// Strip angle brackets from free text before it is sent anywhere (NFR-006).
// React already escapes output; the backend must still sanitize independently.
export const sanitize = (v) => String(v ?? '').replace(/[<>]/g, '').trim();

export const sanitizeAll = (obj) =>
  Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, typeof v === 'string' ? sanitize(v) : v]));
