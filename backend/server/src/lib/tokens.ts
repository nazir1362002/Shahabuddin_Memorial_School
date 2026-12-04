import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { AdminRole } from '../config/modules';
import { parseDurationMs } from './duration';

export interface AccessClaims {
  sub: string; // admin id
  name: string; // snapshot for audit rows
  role: AdminRole;
  modules: string[];
  mcp: boolean; // must change password before doing anything else
}

export const ACCESS_TTL_SECONDS = Math.floor(parseDurationMs(env.ACCESS_TOKEN_TTL) / 1000);
export const REFRESH_TTL_MS = parseDurationMs(env.REFRESH_TOKEN_TTL);

export function signAccessToken(admin: {
  id: string;
  name: string;
  role: AdminRole;
  modules: string[];
  mustChangePassword: boolean;
}): { token: string; expiresIn: number } {
  const token = jwt.sign(
    { name: admin.name, role: admin.role, modules: admin.modules, mcp: admin.mustChangePassword },
    env.JWT_ACCESS_SECRET,
    { algorithm: 'HS256', subject: admin.id, expiresIn: ACCESS_TTL_SECONDS },
  );
  return { token, expiresIn: ACCESS_TTL_SECONDS };
}

/** Throws jwt.TokenExpiredError / jwt.JsonWebTokenError. */
export function verifyAccessToken(token: string): AccessClaims {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
  if (typeof payload === 'string') throw new jwt.JsonWebTokenError('malformed payload');
  const { sub, name, role, modules, mcp } = payload as Partial<AccessClaims>;
  if (
    typeof sub !== 'string' ||
    typeof name !== 'string' ||
    (role !== 'SUPER_ADMIN' && role !== 'CONTENT_ADMIN') ||
    !Array.isArray(modules)
  ) {
    throw new jwt.JsonWebTokenError('malformed claims');
  }
  return { sub, name, role, modules: modules.map(String), mcp: mcp === true };
}

/** Refresh tokens are opaque random strings; only their SHA-256 is stored. */
export const generateRefreshToken = (): string => randomBytes(48).toString('base64url');
export const hashRefreshToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
