import express from 'express';
import request from 'supertest';
import { ASSIGNABLE_MODULES } from '../src/config/modules';
import { errorHandler } from '../src/middleware/error-handler';
import { authenticate } from '../src/middleware/authenticate';
import { requireModule, requireSuperAdmin } from '../src/middleware/require-module';
import { signAccessToken } from '../src/lib/tokens';

/**
 * The module matrix (plan 6.6), tested exhaustively on a tiny app so that every route added in
 * later phases can rely on requireModule(key) behaving exactly like this.
 */
const app = express();
for (const key of ASSIGNABLE_MODULES) {
  app.get(`/module/${key}`, authenticate(), requireModule(key), (_req, res) => {
    res.json({ ok: true });
  });
}
app.get('/super-only', authenticate(), requireSuperAdmin, (_req, res) => {
  res.json({ ok: true });
});
app.use(errorHandler);

const ID = '22222222-2222-4222-8222-222222222222';
const token = (role: 'SUPER_ADMIN' | 'CONTENT_ADMIN', modules: string[]): string =>
  signAccessToken({ id: ID, name: 'T', role, modules, mustChangePassword: false }).token;
const get = (path: string, jwt?: string) =>
  request(app)
    .get(path)
    .set(jwt ? { Authorization: `Bearer ${jwt}` } : {});

describe('requireModule matrix', () => {
  it('rejects anonymous callers with 401 on every module', async () => {
    for (const key of ASSIGNABLE_MODULES) {
      expect((await get(`/module/${key}`)).status).toBe(401);
    }
  });

  it('gives a Content Admin with no modules 403 on every module', async () => {
    const jwt = token('CONTENT_ADMIN', []);
    for (const key of ASSIGNABLE_MODULES) {
      const res = await get(`/module/${key}`, jwt);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });

  it.each(ASSIGNABLE_MODULES)(
    'lets a Content Admin with only "%s" use only that module',
    async (assigned) => {
      const jwt = token('CONTENT_ADMIN', [assigned]);
      for (const key of ASSIGNABLE_MODULES) {
        const res = await get(`/module/${key}`, jwt);
        expect(res.status).toBe(key === assigned ? 200 : 403);
      }
    },
  );

  it('lets a Super Admin use every module and the super-only routes', async () => {
    const jwt = token('SUPER_ADMIN', ['*']);
    for (const key of ASSIGNABLE_MODULES) {
      expect((await get(`/module/${key}`, jwt)).status).toBe(200);
    }
    expect((await get('/super-only', jwt)).status).toBe(200);
  });

  it('keeps super-only routes closed to a Content Admin holding every module', async () => {
    const jwt = token('CONTENT_ADMIN', [...ASSIGNABLE_MODULES]);
    expect((await get('/super-only', jwt)).status).toBe(403);
  });

  it('does not treat the wildcard in a Content Admin token as access', async () => {
    const jwt = token('CONTENT_ADMIN', ['*']);
    for (const key of ASSIGNABLE_MODULES) {
      expect((await get(`/module/${key}`, jwt)).status).toBe(403);
    }
  });
});
