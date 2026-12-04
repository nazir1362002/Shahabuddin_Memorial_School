/**
 * Installs prisma/constraints.sql as a migration folder (CHECK constraints).
 * Run it ONCE, after `prisma migrate dev --name init` and before `prisma migrate deploy`.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const migrationsDir = path.join(root, 'prisma', 'migrations');

const existing = fs.existsSync(migrationsDir)
  ? fs.readdirSync(migrationsDir).filter((name) => /^\d{14}_/.test(name))
  : [];

if (existing.length === 0) {
  console.error('No migrations found. Run "npx prisma migrate dev --name init" first.');
  process.exit(1);
}
if (existing.some((name) => name.endsWith('_constraints'))) {
  console.log('The constraints migration is already installed. Nothing to do.');
  process.exit(0);
}

// Timestamp = now, so it sorts after the init migration created earlier.
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const target = path.join(migrationsDir, `${stamp}_constraints`);
fs.mkdirSync(target);
fs.copyFileSync(path.join(root, 'prisma', 'constraints.sql'), path.join(target, 'migration.sql'));
console.log(`Installed ${path.relative(root, target)}. Now run: npm run migrate:deploy`);
