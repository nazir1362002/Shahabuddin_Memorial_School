import { Prisma, type Admin } from '@prisma/client';
import { ALL_MODULES, type AdminRole } from '../config/modules';
import { AppError, errors } from '../lib/errors';
import { hashPassword } from '../lib/password';
import { prisma } from '../lib/prisma';
import { recordAudit, type Actor } from './audit.service';

export interface CreateAdminInput {
  name: string;
  email: string;
  role: AdminRole;
  modules: string[];
  active: boolean;
  password: string;
}

export type UpdateAdminInput = Partial<Omit<CreateAdminInput, 'password'>>;

export interface ListAdminsQuery {
  q?: string;
  active?: boolean;
  page: number;
  limit: number;
}

const ENTITY = 'Admin';

const selfError = () =>
  new AppError(
    409,
    'CANNOT_MODIFY_SELF',
    'You cannot change your own role, deactivate or delete your own account.',
  );

const lastSuperError = () =>
  new AppError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain.');

const duplicateEmail = () =>
  new AppError(409, 'CONFLICT', 'An admin with this email already exists.', [
    { field: 'email', code: 'duplicate' },
  ]);

// Super Admins always hold the wildcard; Content Admins hold an explicit, wildcard-free list.
function normalizeModules(role: AdminRole, modules: string[]): string[] {
  if (role === 'SUPER_ADMIN') return [ALL_MODULES];
  if (modules.includes(ALL_MODULES)) {
    throw errors.validation([{ field: 'modules', code: 'invalidModule' }]);
  }
  return [...new Set(modules)];
}

async function assertAnotherActiveSuperAdmin(
  tx: Prisma.TransactionClient,
  excludeId: string,
): Promise<void> {
  const others = await tx.admin.count({
    where: { role: 'SUPER_ADMIN', active: true, id: { not: excludeId } },
  });
  if (others === 0) throw lastSuperError();
}

const isUniqueViolation = (err: unknown): boolean =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

export async function listAdmins(
  query: ListAdminsQuery,
): Promise<{ rows: Admin[]; total: number }> {
  const where: Prisma.AdminWhereInput = {
    ...(query.active === undefined ? {} : { active: query.active }),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { email: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.admin.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.admin.count({ where }),
  ]);
  return { rows, total };
}

export async function getAdmin(id: string): Promise<Admin> {
  const admin = await prisma.admin.findUnique({ where: { id } });
  if (!admin) throw errors.notFound('Admin not found.');
  return admin;
}

export async function createAdmin(input: CreateAdminInput, actor: Actor): Promise<Admin> {
  const modules = normalizeModules(input.role, input.modules);
  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.$transaction(async (tx) => {
      const admin = await tx.admin.create({
        data: {
          name: input.name,
          email: input.email,
          role: input.role,
          modules,
          active: input.active,
          passwordHash,
          mustChangePassword: true, // the password was chosen by the Super Admin
        },
      });
      await recordAudit(tx, actor, 'CREATE', ENTITY, admin.id);
      return admin;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateEmail();
    throw err;
  }
}

export async function updateAdmin(
  id: string,
  patch: UpdateAdminInput,
  actor: Actor,
): Promise<Admin> {
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.admin.findUnique({ where: { id } });
      if (!current) throw errors.notFound('Admin not found.');

      const role = patch.role ?? (current.role as AdminRole);
      const active = patch.active ?? current.active;

      if (id === actor.id && (role !== current.role || active !== current.active)) {
        throw selfError();
      }
      const losesSuperPower =
        current.role === 'SUPER_ADMIN' && current.active && (role !== 'SUPER_ADMIN' || !active);
      if (losesSuperPower) await assertAnotherActiveSuperAdmin(tx, id);

      // Demoting a Super Admin without a list starts them with no modules.
      const currentModules = Array.isArray(current.modules) ? current.modules.map(String) : [];
      const modules = normalizeModules(
        role,
        patch.modules ?? (current.role === 'SUPER_ADMIN' ? [] : currentModules),
      );

      const updated = await tx.admin.update({
        where: { id },
        data: {
          ...(patch.name === undefined ? {} : { name: patch.name }),
          ...(patch.email === undefined ? {} : { email: patch.email }),
          role,
          modules,
          active,
        },
      });

      // A deactivated account must not keep refreshing its session.
      if (current.active && !active) {
        await tx.refreshToken.updateMany({
          where: { adminId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await recordAudit(tx, actor, 'UPDATE', ENTITY, id);
      return updated;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateEmail();
    throw err;
  }
}

export async function deleteAdmin(id: string, actor: Actor): Promise<void> {
  if (id === actor.id) throw selfError();
  await prisma.$transaction(async (tx) => {
    const current = await tx.admin.findUnique({ where: { id } });
    if (!current) throw errors.notFound('Admin not found.');
    if (current.role === 'SUPER_ADMIN' && current.active) {
      await assertAnotherActiveSuperAdmin(tx, id);
    }
    // Audit rows survive: their admin_id becomes NULL, the name snapshot stays.
    await tx.admin.delete({ where: { id } });
    await recordAudit(tx, actor, 'DELETE', ENTITY, id);
  });
}

/** Super Admin sets a temporary password (no SMTP yet); the owner must change it at login. */
export async function resetPassword(id: string, password: string, actor: Actor): Promise<void> {
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const current = await tx.admin.findUnique({ where: { id } });
    if (!current) throw errors.notFound('Admin not found.');
    await tx.admin.update({ where: { id }, data: { passwordHash, mustChangePassword: true } });
    await tx.refreshToken.updateMany({
      where: { adminId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await recordAudit(tx, actor, 'UPDATE', ENTITY, id);
  });
}
