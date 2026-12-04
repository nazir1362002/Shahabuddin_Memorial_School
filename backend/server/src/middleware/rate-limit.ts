import type { RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { errors } from '../lib/errors';

export interface LoginLimits {
  perMinutePerIp: number;
  perHourPerAccount: number;
}

// Plan 6.4: failed logins per IP (5/min) and per account (10/hour).
export const DEFAULT_LOGIN_LIMITS: LoginLimits = { perMinutePerIp: 5, perHourPerAccount: 10 };

/**
 * Only failed attempts count (skipSuccessfulRequests). The stores are in memory, which is
 * correct for the single Node service this project deploys; revisit if it ever scales out.
 */
export function createLoginLimiters(limits: LoginLimits): RequestHandler[] {
  const common = {
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7' as const,
    legacyHeaders: false,
    handler: ((_req, _res, next) => next(errors.tooManyRequests())) as RequestHandler,
  };
  return [
    rateLimit({ ...common, windowMs: 60_000, limit: limits.perMinutePerIp }),
    rateLimit({
      ...common,
      windowMs: 60 * 60_000,
      limit: limits.perHourPerAccount,
      keyGenerator: (req) => {
        const email = (req.body as { email?: unknown } | undefined)?.email;
        return `acct:${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
      },
    }),
  ];
}
