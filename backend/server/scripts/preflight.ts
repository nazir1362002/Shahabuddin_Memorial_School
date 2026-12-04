/**
 * Go-live check: `npm run preflight` (run it against the PRODUCTION database from your computer, with
 * NODE_ENV=production and the production DATABASE_URL, JWT secrets and CLOUDINARY_URL in the environment).
 * It changes nothing. Exit code 1 means something must be fixed before launch.
 */
import { env } from '../src/config/env';
import { productionProblems } from '../src/config/production-checks';
import { prisma } from '../src/lib/prisma';
import { getStorage } from '../src/storage/storage';

type Level = 'PASS' | 'WARN' | 'FAIL';
const results: Array<{ level: Level; text: string }> = [];
const report = (level: Level, text: string): void => void results.push({ level, text });

async function main(): Promise<void> {
  report('PASS', `Environment is valid (NODE_ENV=${env.NODE_ENV}).`);
  if (env.NODE_ENV !== 'production') {
    report('WARN', 'NODE_ENV is not "production": the production-only checks were skipped.');
  }
  for (const problem of productionProblems(env)) report('FAIL', problem);

  try {
    await prisma.$queryRaw`SELECT 1`;
    report('PASS', 'Database reachable.');
  } catch (err) {
    report('FAIL', `Database not reachable: ${(err as Error).message}`);
    return;
  }

  const migrations = await prisma.$queryRaw<Array<{ done: bigint; pending: bigint }>>`
    SELECT count(*) FILTER (WHERE finished_at IS NOT NULL) AS done,
           count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS pending
    FROM _prisma_migrations`;
  const { done, pending } = migrations[0] ?? { done: 0n, pending: 0n };
  if (done === 0n) report('FAIL', 'No migration has been applied. Run: npm run migrate:deploy');
  else if (pending > 0n) report('FAIL', `${pending} migration(s) failed or are unfinished.`);
  else report('PASS', `${done} migration(s) applied.`);

  const checks = await prisma.$queryRaw<Array<{ n: bigint }>>`
    SELECT count(*) AS n FROM pg_constraint WHERE conname = 'admins_role_check'`;
  if ((checks[0]?.n ?? 0n) === 0n) {
    report(
      'FAIL',
      'The CHECK constraints migration is missing. Run: npm run migrate:constraints, then npm run migrate:deploy',
    );
  } else report('PASS', 'Database CHECK constraints are installed.');

  const supers = await prisma.admin.count({ where: { role: 'SUPER_ADMIN', active: true } });
  if (supers === 0) report('FAIL', 'There is no active Super Admin. Run: npm run admin:bootstrap');
  else report('PASS', `${supers} active Super Admin account(s).`);

  const demo = await prisma.admin.findMany({
    where: { email: { endsWith: '@sms.edu.bd' } },
    select: { email: true },
  });
  if (demo.length > 0) {
    report(
      env.NODE_ENV === 'production' ? 'FAIL' : 'WARN',
      `Demo accounts exist (${demo.map((d) => d.email).join(', ')}). Delete them in Admin Users before launch.`,
    );
  } else report('PASS', 'No demo accounts.');

  const settings = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  report(
    settings ? 'PASS' : 'WARN',
    settings
      ? 'Site settings exist.'
      : 'Site settings are not saved yet (safe defaults are shown). Fill them in Site Settings.',
  );

  const storage = await getStorage().ping();
  if (storage.status === 'up') report('PASS', `Storage "${getStorage().name}" works.`);
  else
    report(
      'FAIL',
      `Storage "${getStorage().name}" is ${storage.status}${storage.detail ? `: ${storage.detail}` : ''}.`,
    );
}

main()
  .catch((err) =>
    report('FAIL', `Preflight crashed: ${err instanceof Error ? err.message : String(err)}`),
  )
  .finally(async () => {
    for (const r of results) console.log(`${r.level.padEnd(4)}  ${r.text}`);
    const failed = results.filter((r) => r.level === 'FAIL').length;
    console.log(failed ? `\n${failed} problem(s) to fix before launch.` : '\nReady to launch.');
    await prisma.$disconnect();
    process.exit(failed ? 1 : 0);
  });
