import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { assertSafeTestDatabase } from './test-db';

const serverDir = path.resolve(__dirname, '../..');

/** Runs once before the suite: wipe the test branch and apply every migration to it. */
export default async function globalSetup(): Promise<void> {
  dotenv.config({ path: path.join(serverDir, '.env') });
  const testUrl = assertSafeTestDatabase();

  // Without migration folders `prisma migrate deploy` says "No pending migrations" and the wiped
  // test branch stays empty, which shows up later as "relation ... does not exist".
  const migrationsDir = path.join(serverDir, 'prisma', 'migrations');
  const migrations = fs.existsSync(migrationsDir)
    ? fs
        .readdirSync(migrationsDir)
        .filter((d) => fs.existsSync(path.join(migrationsDir, d, 'migration.sql')))
    : [];
  if (migrations.length < 2) {
    throw new Error(
      'prisma/migrations is missing or incomplete. Create the migrations once (README step 3): ' +
        '"npx prisma migrate dev --name init" and then "npm run migrate:constraints". ' +
        'Both migration folders (the tables and the CHECK constraints) must exist before npm test.',
    );
  }

  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  try {
    await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE');
    await prisma.$executeRawUnsafe('CREATE SCHEMA public');
  } finally {
    await prisma.$disconnect();
  }

  execSync('npx prisma migrate deploy', {
    cwd: serverDir,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'inherit',
  });
}
