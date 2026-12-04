import type { RequestHandler } from 'express';
import type { ZodTypeAny, z } from 'zod';

/** Parses req.body with the schema (stripping unknown keys); failures reach the error handler. */
export const validateBody =
  <S extends ZodTypeAny>(schema: S): RequestHandler =>
  (req, _res, next) => {
    try {
      req.body = schema.parse(req.body ?? {}) as z.infer<S>;
      next();
    } catch (err) {
      next(err);
    }
  };
