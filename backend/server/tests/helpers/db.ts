import { prisma } from '../../src/lib/prisma';

/** Empties every table (not the migrations table). Each test file starts from a known state. */
export async function truncateAll(): Promise<void> {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

/** Admins plus everything that references them (audit_logs, refresh_tokens). */
export async function truncateAdmins(): Promise<void> {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "admins" RESTART IDENTITY CASCADE');
}
