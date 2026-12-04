import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { createApp, mountSpa } from '../src/app';
import { productionProblems } from '../src/config/production-checks';
import type { Env } from '../src/config/env';
import { cors, parseOrigins } from '../src/middleware/cors';
import { prisma } from '../src/lib/prisma';
import { notFound } from '../src/middleware/not-found';

afterAll(async () => {
  await prisma.$disconnect();
});

describe('security headers', () => {
  const app = createApp();

  it('sends the helmet headers and a strict CSP, and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['referrer-policy']).toBeTruthy();
    const csp = res.headers['content-security-policy'] as string;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain('https://res.cloudinary.com');
  });

  it('never lets /api/admin answers be cached (even the 401)', async () => {
    const res = await request(app).get('/api/admin/summary');
    expect(res.status).toBe(401);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('adds no CORS headers when no allow-list is configured (single origin)', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('CORS allow-list middleware', () => {
  const app = express();
  app.use(cors(parseOrigins('https://school.example/, https://admin.school.example')));
  app.get('/ping', (_req, res) => void res.json({ ok: true }));

  it('parses a comma separated list and drops trailing slashes', () => {
    expect(parseOrigins(' https://a.example/ , ,https://b.example ')).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
    expect(parseOrigins(undefined)).toEqual([]);
  });

  it('allows a listed origin with credentials and exposes the paging header', async () => {
    const res = await request(app).get('/ping').set('Origin', 'https://school.example');
    expect(res.headers['access-control-allow-origin']).toBe('https://school.example');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-expose-headers']).toContain('X-Total-Count');
    expect(res.headers.vary).toContain('Origin');
  });

  it('gives an unlisted origin no CORS headers at all (never a wildcard)', async () => {
    const res = await request(app).get('/ping').set('Origin', 'https://evil.example');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('answers a preflight from a listed origin with 204 and the allowed methods and headers', async () => {
    const res = await request(app)
      .options('/ping')
      .set('Origin', 'https://admin.school.example')
      .set('Access-Control-Request-Method', 'PATCH');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
    expect(res.headers['access-control-allow-headers']).toContain('Authorization');
  });
});

describe('single page app serving', () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'smsc-dist-'));
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><div id="root"></div>');
  fs.writeFileSync(path.join(dist, 'assets', 'index-AbCd1234.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dist, 'assets', 'school_logo.jpg'), 'x');

  const app = express();
  mountSpa(app, dist);
  app.use(notFound);

  afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

  it('serves index.html for the root and for clean client-side URLs, never cached', async () => {
    for (const url of ['/', '/notices', '/admin/login', '/gallery/some-id']) {
      const res = await request(app).get(url);
      expect(res.status).toBe(200);
      expect(res.text).toContain('id="root"');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  it('caches hashed build files for a year but not unhashed files in /assets', async () => {
    const hashed = await request(app).get('/assets/index-AbCd1234.js');
    expect(hashed.status).toBe(200);
    expect(hashed.headers['cache-control']).toContain('immutable');
    const plain = await request(app).get('/assets/school_logo.jpg');
    expect(plain.status).toBe(200);
    expect(plain.headers['cache-control']).not.toContain('immutable');
  });

  it('404s a missing file instead of returning the app shell', async () => {
    expect((await request(app).get('/assets/missing.png')).status).toBe(404);
    expect((await request(app).get('/favicon.ico')).status).toBe(404);
  });

  it('does not answer non-GET requests with the app shell', async () => {
    expect((await request(app).post('/notices').send({})).status).toBe(404);
  });
});

describe('unknown API paths', () => {
  it('answer with the JSON envelope, never the app shell', async () => {
    const res = await request(createApp()).get('/api/nope/at/all');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('productionProblems (refuses a half-configured live site)', () => {
  const good = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://u:p@ep-abc.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    JWT_REFRESH_SECRET: 'b'.repeat(64),
    STORAGE_DRIVER: 'cloudinary',
    CLOUDINARY_URL: 'cloudinary://key:secret@cloud',
    CORS_ORIGIN: undefined,
  } as unknown as Env;
  const withOver = (over: Record<string, unknown>): Env => ({ ...good, ...over }) as Env;

  it('accepts a complete production configuration', () => {
    expect(productionProblems(good)).toEqual([]);
  });

  it('checks nothing outside production (scripts and tests run anywhere)', () => {
    expect(
      productionProblems(withOver({ NODE_ENV: 'development', CLOUDINARY_URL: undefined })),
    ).toEqual([]);
  });

  it('flags missing Cloudinary, placeholder secrets, the pooler host and a missing sslmode', () => {
    expect(productionProblems(withOver({ CLOUDINARY_URL: undefined })).join()).toContain(
      'CLOUDINARY_URL',
    );
    expect(
      productionProblems(
        withOver({ JWT_ACCESS_SECRET: 'please-change-me-' + 'x'.repeat(30) }),
      ).join(),
    ).toContain('JWT_ACCESS_SECRET');
    expect(
      productionProblems(
        withOver({
          DATABASE_URL: 'postgresql://u:p@ep-abc-pooler.aws.neon.tech/neondb?sslmode=require',
        }),
      ).join(),
    ).toContain('-pooler');
    expect(
      productionProblems(
        withOver({ DATABASE_URL: 'postgresql://u:p@ep-abc.aws.neon.tech/neondb' }),
      ).join(),
    ).toContain('sslmode');
  });

  it('flags a CORS origin that is not a bare https origin', () => {
    expect(productionProblems(withOver({ CORS_ORIGIN: 'https://school.example' }))).toEqual([]);
    expect(
      productionProblems(withOver({ CORS_ORIGIN: 'http://school.example/' })).join(),
    ).toContain('CORS_ORIGIN');
  });
});
