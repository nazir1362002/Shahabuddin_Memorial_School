import { randomUUID } from 'node:crypto';
import type { Admin, Prisma } from '@prisma/client';
import type { AdminRole } from '../config/modules';
import { AppError, errors } from '../lib/errors';
import { hashPassword, verifyPassword } from '../lib/password';
import { prisma } from '../lib/prisma';
import {
  REFRESH_TTL_MS,
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from '../lib/tokens';
import { recordAudit } from './audit.service';

export interface Session {
  admin: Admin;
  accessToken: string;
  expiresIn: number; // seconds
  refreshToken: string;
  refreshExpiresAt: Date;
}

const invalidCredentials = () =>
  errors.unauthorized(
    'INVALID_CREDENTIALS',
    'Email or password is not correct, or the account is inactive.',
  );

const invalidSession = (code = 'INVALID_SESSION') =>
  errors.unauthorized(code, 'Your session has ended. Please sign in again.');

// Compared against when the account does not exist, so unknown emails cost the same time.
let dummyHash: Promise<string> | undefined;
const getDummyHash = (): Promise<string> => (dummyHash ??= hashPassword(randomUUID()));

async function createRefreshToken(
  tx: Prisma.TransactionClient,
  adminId: string,
  familyId: string = randomUUID(),
): Promise<{ raw: string; expiresAt: Date }> {
  const raw = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  await tx.refreshToken.create({
    data: { adminId, familyId, tokenHash: hashRefreshToken(raw), expiresAt },
  });
  return { raw, expiresAt };
}

function buildSession(admin: Admin, refresh: { raw: string; expiresAt: Date }): Session {
  const { token, expiresIn } = signAccessToken({
    id: admin.id,
    name: admin.name,
    role: admin.role as AdminRole,
    modules: Array.isArray(admin.modules) ? admin.modules.map(String) : [],
    mustChangePassword: admin.mustChangePassword,
  });
  return {
    admin,
    accessToken: token,
    expiresIn,
    refreshToken: refresh.raw,
    refreshExpiresAt: refresh.expiresAt,
  };
}

const revokeFamily = (familyId: string) =>
  prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

export async function login(emailInput: string, password: string): Promise<Session> {
  const email = emailInput.trim().toLowerCase();
  const admin = await prisma.admin.findUnique({ where: { email } });

  // Same generic error for unknown account, wrong password and inactive account.
  if (!admin || !admin.active || !admin.passwordHash) {
    await verifyPassword(password, await getDummyHash());
    throw invalidCredentials();
  }
  if (!(await verifyPassword(password, admin.passwordHash))) throw invalidCredentials();

  return prisma.$transaction(async (tx) => {
    const updated = await tx.admin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });
    const refresh = await createRefreshToken(tx, admin.id);
    await recordAudit(tx, { id: admin.id, name: admin.name }, 'LOGIN', 'Admin', admin.id);
    return buildSession(updated, refresh);
  });
}

/**
 * Rotation with reuse detection: every refresh token works exactly once. Presenting an already
 * used token means it was copied, so the whole session family is revoked.
 */
export async function refresh(rawToken: string): Promise<Session> {
  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawToken) },
    include: { admin: true },
  });
  if (!row) throw invalidSession();

  if (row.revokedAt) {
    await revokeFamily(row.familyId);
    throw invalidSession('SESSION_REVOKED');
  }
  if (row.expiresAt <= new Date() || !row.admin.active) {
    await revokeFamily(row.familyId);
    throw invalidSession();
  }

  return prisma.$transaction(async (tx) => {
    // Conditional update: of two simultaneous requests with the same token only one wins.
    const claimed = await tx.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count === 0) throw invalidSession('SESSION_REVOKED');
    const next = await createRefreshToken(tx, row.adminId, row.familyId);
    return buildSession(row.admin, next); // claims come from the database: changes apply here
  });
}

/** Idempotent: an unknown or missing token is simply ignored. */
export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawToken) },
  });
  if (row) await revokeFamily(row.familyId);
}

export async function changePassword(
  adminId: string,
  currentPassword: string,
  newPassword: string,
): Promise<Session> {
  const admin = await prisma.admin.findUnique({ where: { id: adminId } });
  if (!admin || !admin.active) throw errors.unauthorized();

  if (!admin.passwordHash || !(await verifyPassword(currentPassword, admin.passwordHash))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Request validation failed.', [
      { field: 'currentPassword', code: 'incorrect' },
    ]);
  }
  if (currentPassword === newPassword) {
    throw errors.validation([{ field: 'newPassword', code: 'sameAsCurrent' }]);
  }

  const passwordHash = await hashPassword(newPassword);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.admin.update({
      where: { id: adminId },
      data: { passwordHash, mustChangePassword: false },
    });
    // Every other session of this account ends; this one continues with a fresh family.
    await tx.refreshToken.updateMany({
      where: { adminId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const next = await createRefreshToken(tx, adminId);
    await recordAudit(tx, { id: admin.id, name: admin.name }, 'UPDATE', 'Admin', admin.id);
    return buildSession(updated, next);
  });
}
