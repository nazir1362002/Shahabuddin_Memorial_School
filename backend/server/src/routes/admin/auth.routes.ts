import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  clearRefreshCookie,
  readCookie,
  REFRESH_COOKIE,
  setRefreshCookie,
} from '../../lib/cookies';
import { errors } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { serializeAdmin } from '../../lib/serializers';
import { emailField, newPassword } from '../../lib/validation';
import { authenticate } from '../../middleware/authenticate';
import { createLoginLimiters, type LoginLimits } from '../../middleware/rate-limit';
import { validateBody } from '../../middleware/validate';
import * as authService from '../../services/auth.service';
import type { Session } from '../../services/auth.service';

const loginSchema = z.object({
  email: emailField,
  // Not trimmed or length-limited here: any wrong password gets the same generic 401.
  password: z
    .string({ required_error: 'required', invalid_type_error: 'required' })
    .min(1, 'required'),
});

const changePasswordSchema = z.object({
  currentPassword: z
    .string({ required_error: 'required', invalid_type_error: 'required' })
    .min(1, 'required'),
  newPassword,
});

/** The profile the frontend stores, plus the flag it needs to show the change-password screen. */
function sessionBody(session: Session) {
  return {
    admin: {
      ...serializeAdmin(session.admin),
      mustChangePassword: session.admin.mustChangePassword,
    },
    accessToken: session.accessToken,
    expiresIn: session.expiresIn,
  };
}

function sendSession(res: Response, session: Session): void {
  setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
  res.json(sessionBody(session));
}

export function createAuthRouter(loginLimits: LoginLimits): Router {
  const router = Router();

  router.post(
    '/login',
    ...createLoginLimiters(loginLimits),
    validateBody(loginSchema),
    async (req, res) => {
      const { email, password } = req.body as z.infer<typeof loginSchema>;
      sendSession(res, await authService.login(email, password));
    },
  );

  router.post('/refresh', async (req, res) => {
    const token = readCookie(req, REFRESH_COOKIE);
    if (!token)
      throw errors.unauthorized('INVALID_SESSION', 'Your session has ended. Please sign in again.');
    try {
      sendSession(res, await authService.refresh(token));
    } catch (err) {
      clearRefreshCookie(res); // a dead cookie is useless; stop the browser sending it
      throw err;
    }
  });

  router.post('/logout', async (req, res) => {
    await authService.logout(readCookie(req, REFRESH_COOKIE));
    clearRefreshCookie(res);
    res.status(204).end();
  });

  router.get('/me', authenticate({ allowPasswordChange: true }), async (req, res) => {
    const admin = await prisma.admin.findUnique({ where: { id: req.admin!.id } });
    if (!admin || !admin.active)
      throw errors.unauthorized('UNAUTHORIZED', 'Account is no longer active.');
    res.json({ ...serializeAdmin(admin), mustChangePassword: admin.mustChangePassword });
  });

  router.post(
    '/change-password',
    authenticate({ allowPasswordChange: true }),
    validateBody(changePasswordSchema),
    async (req, res) => {
      const { currentPassword, newPassword: next } = req.body as z.infer<
        typeof changePasswordSchema
      >;
      sendSession(res, await authService.changePassword(req.admin!.id, currentPassword, next));
    },
  );

  return router;
}
