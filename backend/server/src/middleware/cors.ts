import type { RequestHandler } from 'express';

/**
 * Optional CORS allow-list (plan 4.3, 7.5). The supported deployment is ONE origin (Express serves the
 * site and /api), where CORS is not needed at all and this middleware is not mounted. It exists for
 * a later split (site and API on different hosts): only the listed origins get CORS headers, any
 * other origin gets none, so the browser blocks it. No wildcard is ever sent, because the API is
 * used with credentials.
 *
 * Note: the refresh cookie is SameSite=Strict, so a cross-SITE split also needs that cookie changed.
 * Keep one origin unless there is a real reason not to.
 */
export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function cors(allowed: string[]): RequestHandler {
  const list = new Set(allowed);
  return (req, res, next) => {
    res.vary('Origin');
    const origin = req.header('origin');
    if (!origin || !list.has(origin)) return next();

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Expose-Headers', 'X-Total-Count, X-Request-Id');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '600');
      return void res.status(204).end();
    }
    next();
  };
}
