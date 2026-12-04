import type { PrismaClient } from '@prisma/client';
import { hashPassword, passwordPolicyError } from '../lib/password';

export interface SuperAdminInput {
  name: string;
  email: string;
  password: string;
}

/**
 * Creates the first Super Admin. Safe to run repeatedly: an existing account is never touched,
 * so a password the owner has since changed is never reset.
 */
export async function ensureSuperAdmin(
  prisma: PrismaClient,
  input: SuperAdminInput,
): Promise<'created' | 'exists'> {
  const email = input.email.trim().toLowerCase();
  const problem = passwordPolicyError(input.password);
  if (problem) throw new Error(problem);

  const existing = await prisma.admin.findUnique({ where: { email } });
  if (existing) return 'exists';

  await prisma.admin.create({
    data: {
      name: input.name.trim() || 'Super Admin',
      email,
      passwordHash: await hashPassword(input.password),
      role: 'SUPER_ADMIN',
      modules: ['*'],
      active: true,
      mustChangePassword: true, // honored at login from Phase 2
    },
  });
  return 'created';
}
