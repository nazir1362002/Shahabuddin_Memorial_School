import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { ensureSuperAdmin } from '../src/services/admin-bootstrap';
import { runSeed } from './seed/run';

async function main(): Promise<void> {
  const isProduction = env.NODE_ENV === 'production';
  const seedContent = env.SEED_CONTENT ?? !isProduction;

  const report = await runSeed(prisma, {
    seedContent,
    demoAdmins: !isProduction,
    demoPassword: env.SEED_DEMO_PASSWORD,
    log: (message) => console.warn(message),
  });

  console.log(
    `Seed finished (${seedContent ? 'lookups + mock content' : 'lookups only'}). Rows inserted:`,
  );
  console.table(report);

  if (env.SUPER_ADMIN_EMAIL && env.SUPER_ADMIN_PASSWORD) {
    const result = await ensureSuperAdmin(prisma, {
      name: env.SUPER_ADMIN_NAME ?? 'Super Admin',
      email: env.SUPER_ADMIN_EMAIL,
      password: env.SUPER_ADMIN_PASSWORD,
    });
    console.log(`Super admin ${env.SUPER_ADMIN_EMAIL}: ${result}`);
  } else if (isProduction) {
    console.warn('SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD not set: no super admin was created.');
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
