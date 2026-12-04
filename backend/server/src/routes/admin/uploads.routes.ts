import type { RequestHandler } from 'express';
import { Router } from 'express';
import multer from 'multer';
import { AppError, errors } from '../../lib/errors';
import { MAX_UPLOAD_BYTES, contextSchema, uploadFile } from '../../services/upload.service';

/**
 * POST /api/admin/uploads (plan 6.5): multipart/form-data with `context` and `file`; answers
 * {name, url, size}. Files stay in memory (the biggest limit is 10 MB) and go straight to storage.
 * Mounted behind authenticate(); the per-context module check lives in the service.
 */
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, parts: 8 },
}).single('file');

const parse: RequestHandler = (req, res, next) => {
  parser(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE')
        return next(
          new AppError(413, 'PAYLOAD_TOO_LARGE', 'The file is too large.', [
            { field: 'file', code: 'tooLarge' },
          ]),
        );
      return next(errors.validation([{ field: 'file', code: 'invalid' }]));
    }
    // Not multipart at all (e.g. a JSON body).
    return next(errors.validation([{ field: 'file', code: 'required' }]));
  });
};

export const uploadsRouter = Router();

uploadsRouter.post('/', parse, async (req, res) => {
  const context = contextSchema.safeParse(req.body?.context);
  if (!context.success) {
    const missing = req.body?.context === undefined || req.body?.context === '';
    throw errors.validation([{ field: 'context', code: missing ? 'required' : 'invalid' }]);
  }
  if (!req.file) throw errors.validation([{ field: 'file', code: 'required' }]);
  const stored = await uploadFile(context.data, req.file, req.admin!);
  res.status(201).json(stored);
});
