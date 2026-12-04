/**
 * Copies the frontend's mock JSON into prisma/seed/data, normalised to UTF-8.
 * Usage: npm run seed:import [-- path/to/src/mock]   (default: ../src/mock)
 */
import fs from 'node:fs';
import path from 'node:path';
import { SEED_FILES, DEFAULT_DATA_DIR } from '../prisma/seed/run';
import { readJsonFile } from '../prisma/seed/read-json';

const source = path.resolve(process.argv[2] ?? path.join(__dirname, '..', '..', 'src', 'mock'));

if (!fs.existsSync(source)) {
  console.error(`Source folder not found: ${source}`);
  process.exit(1);
}

fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
const missing: string[] = [];

for (const file of SEED_FILES) {
  const from = path.join(source, file);
  if (!fs.existsSync(from)) {
    missing.push(file);
    continue;
  }
  const data = readJsonFile(from); // handles UTF-8, UTF-8 BOM and UTF-16
  fs.writeFileSync(path.join(DEFAULT_DATA_DIR, file), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`imported ${file}`);
}

if (missing.length > 0) {
  console.error(`\nMissing in ${source}:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
console.log(`\nDone. ${SEED_FILES.length} files are in ${DEFAULT_DATA_DIR}`);
