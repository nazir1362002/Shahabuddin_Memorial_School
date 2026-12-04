import type { Request, Response } from 'express';
import { env } from '../config/env';

export const REFRESH_COOKIE = 'smsc_rt';
// The cookie is only ever needed by the auth endpoints, so it is scoped to them.
const COOKIE_PATH = '/api/admin/auth';

/** Reads one cookie without needing the cookie-parser package. */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function setRefreshCookie(res: Response, token: string, expires: Date): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    // Secure needs https. Browsers treat localhost specially, but plain http dev setups
    // (and Safari) reject it, so it is enforced in production, where TLS always exists.
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
    expires,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
  });
}
