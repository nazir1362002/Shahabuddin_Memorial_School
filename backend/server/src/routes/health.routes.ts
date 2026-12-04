import { Router } from 'express';
import { getHealth } from '../services/health.service';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const { httpStatus, report } = await getHealth();
  res.status(httpStatus).json(report);
});
