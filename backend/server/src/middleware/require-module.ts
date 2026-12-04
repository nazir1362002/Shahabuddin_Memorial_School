import type { RequestHandler } from 'express';
import type { AssignableModule } from '../config/modules';
import { errors } from '../lib/errors';

/**
 * Module authorization (plan 6.6). Super Admin passes everything; a Content Admin passes only
 * when the module key is in their modules. A failure never reaches a service.
 */
export const requireModule =
  (key: AssignableModule): RequestHandler =>
  (req, _res, next) => {
    const admin = req.admin;
    if (!admin) return next(errors.unauthorized());
    if (admin.role === 'SUPER_ADMIN' || admin.modules.includes(key)) return next();
    next(errors.forbidden());
  };

/** For the super-only groups: users, settings, logs. */
export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  const admin = req.admin;
  if (!admin) return next(errors.unauthorized());
  if (admin.role === 'SUPER_ADMIN') return next();
  next(errors.forbidden());
};

/** Passes when the admin holds at least one of the modules (documents: results OR downloads). */
export const requireAnyModule =
  (keys: readonly AssignableModule[]): RequestHandler =>
  (req, _res, next) => {
    const admin = req.admin;
    if (!admin) return next(errors.unauthorized());
    if (admin.role === 'SUPER_ADMIN' || keys.some((k) => admin.modules.includes(k))) return next();
    next(errors.forbidden());
  };
