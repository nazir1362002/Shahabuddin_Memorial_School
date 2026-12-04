import { Router } from 'express';
import type { ContentEngine } from '../../content/engine';

/**
 * Admin CRUD for one content type (plan 6.3): list, get, create, patch, delete, plus publish and
 * unpublish for the types that have a status. Mount it behind authenticate() + requireModule().
 */
export function adminContentRouter(engine: ContentEngine): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { rows, total } = await engine.adminList(req.query);
    res.setHeader('X-Total-Count', String(total));
    res.json(rows);
  });

  router.get('/:id', async (req, res) => {
    res.json(await engine.adminGet(req.params.id));
  });

  router.post('/', async (req, res) => {
    res.status(201).json(await engine.create(req.body, req.admin!));
  });

  router.patch('/:id', async (req, res) => {
    res.json(await engine.update(req.params.id, req.body, req.admin!));
  });

  router.delete('/:id', async (req, res) => {
    await engine.remove(req.params.id, req.admin!);
    res.json({ ok: true });
  });

  if (engine.def.hasStatus) {
    router.post('/:id/publish', async (req, res) => {
      res.json(await engine.publish(req.params.id, req.admin!));
    });
    router.post('/:id/unpublish', async (req, res) => {
      res.json(await engine.unpublish(req.params.id, req.admin!));
    });
  }

  return router;
}
