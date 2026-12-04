import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, errors, toEnvelope, type ErrorDetail } from '../lib/errors';
import { logger } from '../lib/logger';

// Zod issue -> the frontend's field codes (required, email, phone, bothLanguages...).
// An error on an array item ("modules.1") is reported on the array's own field ("modules"),
// which is the field the frontend form shows it under.
function fieldPath(path: Array<string | number>): string {
  const parts = [...path];
  while (parts.length > 1 && typeof parts[parts.length - 1] === 'number') parts.pop();
  return parts.join('.');
}

function zodDetails(err: ZodError): ErrorDetail[] {
  const details = err.issues.map((issue) => {
    let code = issue.message;
    if (issue.code === 'invalid_type' && issue.received === 'undefined') code = 'required';
    else if (issue.code === 'too_small' && issue.type === 'string' && issue.minimum === 1)
      code = 'required';
    return { field: fieldPath(issue.path), code };
  });
  // Two bad items in one array would otherwise repeat the same detail.
  return details.filter(
    (d, i) => details.findIndex((o) => o.field === d.field && o.code === d.code) === i,
  );
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json(toEnvelope(err));
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json(toEnvelope(errors.validation(zodDetails(err))));
    return;
  }

  // body-parser failures
  const type = (err as { type?: string } | null)?.type;
  if (type === 'entity.parse.failed') {
    res
      .status(400)
      .json(toEnvelope(new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON.')));
    return;
  }
  if (type === 'entity.too.large') {
    res
      .status(413)
      .json(toEnvelope(new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.')));
    return;
  }

  logger.error({ err, requestId: res.locals.requestId }, 'Unhandled error');
  res
    .status(500)
    .json(
      toEnvelope(new AppError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.')),
    );
};
