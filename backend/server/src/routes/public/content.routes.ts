import { Router } from 'express';
import type { ContentEngine } from '../../content/engine';

/**
 * Public, unauthenticated reads for one content type. The engine only ever queries rows with
 * status = 'PUBLISHED'; a draft id answers 404 like an id that does not exist (NFR-008).
 */
export function publicContentRouter(engine: ContentEngine): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { rows, total } = await engine.publicList(req.query);
    res.setHeader('X-Total-Count', String(total));
    res.json(rows); // a plain array, like api.list() returns today
  });

  router.get('/:id', async (req, res) => {
    res.json(await engine.publicGet(req.params.id));
  });

  return router;
}
