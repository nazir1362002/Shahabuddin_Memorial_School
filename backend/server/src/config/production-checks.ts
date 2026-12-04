import type { Env } from './env';

const PLACEHOLDER = /change.?me|replace|example|your.?secret|placeholder|test-(access|refresh)/i;

/**
 * Things that are valid for the schema in env.ts but wrong for a live site. Used when the server
 * starts in production (it then refuses to run) and by `npm run preflight`. Scripts such as
 * seed or admin:bootstrap deliberately do not call it, so they can run from a laptop.
 */
export function productionProblems(env: Env): string[] {
  const problems: string[] = [];
  if (env.NODE_ENV !== 'production') return problems;

  if (env.STORAGE_DRIVER === 'cloudinary' && !env.CLOUDINARY_URL) {
    problems.push('CLOUDINARY_URL is not set: uploads would fail. Set it, or fix STORAGE_DRIVER.');
  }
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
    if (PLACEHOLDER.test(env[key])) problems.push(`${key} still looks like a placeholder value.`);
  }
  if (/^postgres(ql)?:\/\/[^@]*@[^/]*-pooler\./.test(env.DATABASE_URL)) {
    problems.push(
      'DATABASE_URL uses the Neon "-pooler" host. Use the direct host on a long-running server (Render/Railway).',
    );
  }
  if (!/sslmode=require/.test(env.DATABASE_URL)) {
    problems.push('DATABASE_URL should include sslmode=require.');
  }
  for (const origin of (env.CORS_ORIGIN ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)) {
    if (!/^https:\/\/[^/\s]+$/.test(origin)) {
      problems.push(
        `CORS_ORIGIN entry "${origin}" must look like https://host (no path, no slash).`,
      );
    }
  }
  return problems;
}
