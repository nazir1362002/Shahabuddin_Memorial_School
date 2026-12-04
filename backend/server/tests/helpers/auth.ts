import type { Admin, Prisma } from '@prisma/client';
import type { Express } from 'express';
import request from 'supertest';
import type { AdminRole } from '../../src/config/modules';
import { REFRESH_COOKIE } from '../../src/lib/cookies';
import { hashPassword } from '../../src/lib/password';
import { prisma } from '../../src/lib/prisma';
import { signAccessToken } from '../../src/lib/tokens';

export const PASSWORD = 'Correct-Horse-1';

// bcrypt at cost 12 is slow on purpose, so every test admin shares one hash.
let sharedHash: Promise<string> | undefined;
const passwordHash = (): Promise<string> => (sharedHash ??= hashPassword(PASSWORD));

type AdminOverrides = Partial<Omit<Prisma.AdminUncheckedCreateInput, 'id'>> & { email: string };

export async function makeAdmin(overrides: AdminOverrides): Promise<Admin> {
  return prisma.admin.create({
    data: {
      name: 'Test Admin',
      role: 'CONTENT_ADMIN',
      modules: [],
      active: true,
      mustChangePassword: false,
      passwordHash: await passwordHash(),
      ...overrides,
    },
  });
}

/** A valid access token without going through bcrypt (the claims mirror the admin row). */
export function tokenFor(admin: Admin, mustChangePassword = admin.mustChangePassword): string {
  return signAccessToken({
    id: admin.id,
    name: admin.name,
    role: admin.role as AdminRole,
    modules: Array.isArray(admin.modules) ? admin.modules.map(String) : [],
    mustChangePassword,
  }).token;
}

export const bearer = (token: string): { Authorization: string } => ({
  Authorization: `Bearer ${token}`,
});

/** Full Set-Cookie line for the refresh cookie, or undefined. */
export function setCookieLine(res: request.Response): string | undefined {
  const header = res.headers['set-cookie'] as string[] | string | undefined;
  const lines = Array.isArray(header) ? header : header ? [header] : [];
  return lines.find((line) => line.startsWith(`${REFRESH_COOKIE}=`));
}

/** "smsc_rt=<token>" ready to send back in a Cookie header. */
export function refreshCookie(res: request.Response): string | undefined {
  return setCookieLine(res)?.split(';')[0];
}

export async function loginAs(
  app: Express,
  email: string,
  password: string = PASSWORD,
): Promise<{ res: request.Response; token: string; cookie: string }> {
  const res = await request(app).post('/api/admin/auth/login').send({ email, password });
  return {
    res,
    token: res.body.accessToken as string,
    cookie: refreshCookie(res) as string,
  };
}
