import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { ensureSuperAdmin } from '../src/services/admin-bootstrap';

async function main(): Promise<void> {
  if (!env.SUPER_ADMIN_EMAIL || !env.SUPER_ADMIN_PASSWORD) {
    throw new Error(
      'Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (min 10 characters) in .env first.',
    );
  }
  const result = await ensureSuperAdmin(prisma, {
    name: env.SUPER_ADMIN_NAME ?? 'Super Admin',
    email: env.SUPER_ADMIN_EMAIL,
    password: env.SUPER_ADMIN_PASSWORD,
  });
  console.log(
    result === 'created'
      ? `Super admin ${env.SUPER_ADMIN_EMAIL} created. The password must be changed at first login.`
      : `Super admin ${env.SUPER_ADMIN_EMAIL} already exists; nothing changed.`,
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
