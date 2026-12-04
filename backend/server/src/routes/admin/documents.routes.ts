import { Router } from 'express';
import type { AuthAdmin } from '../../middleware/authenticate';
import { documentsEngine } from '../../content/definitions/documents';
import { errors } from '../../lib/errors';

/**
 * /api/admin/documents (plan 6.6): one table, two modules. A result document needs the `results`
 * module, a download the `downloads` module; a Super Admin has both. The router is mounted behind
 * authenticate() + requireAnyModule(results, downloads); this file narrows it by `kind`.
 */
const KIND_MODULE = { result: 'results', resource: 'downloads' } as const;
type Kind = keyof typeof KIND_MODULE;

const isKind = (v: unknown): v is Kind => v === 'result' || v === 'resource';

function allowed(admin: AuthAdmin, kind: Kind): boolean {
  return admin.role === 'SUPER_ADMIN' || admin.modules.includes(KIND_MODULE[kind]);
}

function assertKind(admin: AuthAdmin, kind: unknown): void {
  if (isKind(kind) && !allowed(admin, kind)) throw errors.forbidden();
}

/** Loads the document first (404 if missing), then checks the admin may touch its kind. */
async function guardExisting(admin: AuthAdmin, id: string): Promise<void> {
  const doc = await documentsEngine.adminGet(id);
  assertKind(admin, doc.kind);
}

export const documentsAdminRouter = Router();

documentsAdminRouter.get('/', async (req, res) => {
  const admin = req.admin!;
  let kind = req.query.kind;
  if (kind === undefined) {
    // No filter: show every kind this admin may see.
    const kinds = (['result', 'resource'] as const).filter((k) => allowed(admin, k));
    kind = kinds.length === 1 ? kinds[0] : undefined;
  } else {
    assertKind(admin, kind);
  }
  const { rows, total } = await documentsEngine.adminList({ ...req.query, kind });
  res.setHeader('X-Total-Count', String(total));
  res.json(rows);
});

documentsAdminRouter.get('/:id', async (req, res) => {
  const doc = await documentsEngine.adminGet(req.params.id);
  assertKind(req.admin!, doc.kind);
  res.json(doc);
});

documentsAdminRouter.post('/', async (req, res) => {
  assertKind(req.admin!, req.body?.kind);
  res.status(201).json(await documentsEngine.create(req.body, req.admin!));
});

documentsAdminRouter.patch('/:id', async (req, res) => {
  await guardExisting(req.admin!, req.params.id);
  res.json(await documentsEngine.update(req.params.id, req.body, req.admin!));
});

documentsAdminRouter.delete('/:id', async (req, res) => {
  await guardExisting(req.admin!, req.params.id);
  await documentsEngine.remove(req.params.id, req.admin!);
  res.json({ ok: true });
});

documentsAdminRouter.post('/:id/publish', async (req, res) => {
  await guardExisting(req.admin!, req.params.id);
  res.json(await documentsEngine.publish(req.params.id, req.admin!));
});

documentsAdminRouter.post('/:id/unpublish', async (req, res) => {
  await guardExisting(req.admin!, req.params.id);
  res.json(await documentsEngine.unpublish(req.params.id, req.admin!));
});
