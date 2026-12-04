import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { AdminRole } from '../config/modules';
import { AppError, errors } from '../lib/errors';
import { verifyAccessToken } from '../lib/tokens';

export interface AuthAdmin {
  id: string;
  name: string;
  role: AdminRole;
  modules: string[];
  mustChangePassword: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      admin?: AuthAdmin;
    }
  }
}

interface AuthenticateOptions {
  /** Only /auth/me and /auth/change-password may be used while a password change is pending. */
  allowPasswordChange?: boolean;
}

/**
 * Verifies the Bearer access token and attaches the admin to the request. Claims are trusted
 * for the token's lifetime (plan 6.4); refresh re-reads the database, so module changes and
 * deactivation reach a session no later than the next refresh.
 */
export function authenticate(options: AuthenticateOptions = {}): RequestHandler {
  return (req, _res, next) => {
    const header = req.header('authorization');
    const match = header ? /^Bearer\s+(.+)$/i.exec(header) : null;
    if (!match) return next(errors.unauthorized());

    let admin: AuthAdmin;
    try {
      const claims = verifyAccessToken(match[1]);
      admin = {
        id: claims.sub,
        name: claims.name,
        role: claims.role,
        modules: claims.modules,
        mustChangePassword: claims.mcp,
      };
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        return next(errors.unauthorized('TOKEN_EXPIRED', 'Access token has expired.'));
      }
      return next(errors.unauthorized('INVALID_TOKEN', 'Access token is not valid.'));
    }
    req.admin = admin;

    if (admin.mustChangePassword && !options.allowPasswordChange) {
      return next(
        new AppError(
          403,
          'PASSWORD_CHANGE_REQUIRED',
          'You must change your temporary password before continuing.',
        ),
      );
    }
    next();
  };
}
