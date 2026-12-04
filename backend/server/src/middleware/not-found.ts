import type { RequestHandler } from 'express';
import { errors, toEnvelope } from '../lib/errors';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json(toEnvelope(errors.notFound()));
};
