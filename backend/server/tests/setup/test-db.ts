// Strip "-pooler" so the direct and pooled hosts of the SAME Neon branch compare equal.
const hostOf = (url: string): string => new URL(url).host.toLowerCase().replace('-pooler', '');

/**
 * The suite DROPS the whole public schema of TEST_DATABASE_URL on every run. Refuse to start
 * unless it is a different Neon branch (different endpoint host) from DATABASE_URL.
 */
export function assertSafeTestDatabase(): string {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Refusing to run: NODE_ENV must be "test".');
  }
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Create a separate "test" branch in Neon and put its direct ' +
        'connection string in server/.env. The tests wipe that database.',
    );
  }
  const devUrl = process.env.DATABASE_URL;
  if (devUrl && hostOf(devUrl) === hostOf(testUrl)) {
    throw new Error(
      'TEST_DATABASE_URL points at the same Neon endpoint as DATABASE_URL. The tests wipe the ' +
        'database they run against, so they need their own branch.',
    );
  }
  return testUrl;
}
