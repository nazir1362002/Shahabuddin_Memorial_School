import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { parseDurationMs } from '../lib/duration';

// server/.env (works from both src/ and dist/). Real environment variables always win.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const optionalBool = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'true'));

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(8080),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a PostgreSQL connection string'),

    // Required from Phase 2. Generate: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
    JWT_ACCESS_SECRET: z.string().min(32, 'use at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'use at least 32 characters'),
    ACCESS_TOKEN_TTL: z.string().default('30m'),
    REFRESH_TOKEN_TTL: z.string().default('7d'),

    STORAGE_DRIVER: z.enum(['cloudinary', 'local']).default('cloudinary'),
    STORAGE_LOCAL_DIR: z.string().default('./uploads'),
    CLOUDINARY_URL: z.string().optional(),

    // Comma-separated allow-list, only for a split deployment (the default is one origin).
    CORS_ORIGIN: z.string().optional(),

    RATE_LIMIT_FORMS_PER_HOUR: z.coerce.number().int().positive().default(20),
    CLIENT_DIST_DIR: z.string().default('../dist'),

    SUPER_ADMIN_NAME: z.string().optional(),
    SUPER_ADMIN_EMAIL: z.string().email().optional(),
    SUPER_ADMIN_PASSWORD: z.string().optional(),

    SEED_DEMO_PASSWORD: z.string().optional(),
    SEED_CONTENT: optionalBool,
  })
  .superRefine((v, ctx) => {
    for (const key of ['ACCESS_TOKEN_TTL', 'REFRESH_TOKEN_TTL'] as const) {
      try {
        parseDurationMs(v[key]);
      } catch (err) {
        ctx.addIssue({ code: 'custom', path: [key], message: (err as Error).message });
      }
    }
    if (v.JWT_ACCESS_SECRET === v.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'must differ from JWT_ACCESS_SECRET',
      });
    }
    if (v.NODE_ENV === 'production' && v.STORAGE_DRIVER === 'local') {
      ctx.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message: 'the local storage driver is for offline development only',
      });
    }
  });

// An empty value in .env (for example `JWT_ACCESS_SECRET=`) means "not set".
const source = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== undefined && value !== ''),
);

const parsed = schema.safeParse(source);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
