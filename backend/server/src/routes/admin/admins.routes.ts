import { Router } from 'express';
import { z } from 'zod';
import { ALL_MODULES, ASSIGNABLE_MODULES } from '../../config/modules';
import { serializeAdmin } from '../../lib/serializers';
import { emailField, newPassword, pagination, parseId, text } from '../../lib/validation';
import { validateBody } from '../../middleware/validate';
import * as adminService from '../../services/admin.service';

const invalid = { errorMap: () => ({ message: 'invalid' }) };
const role = z.enum(['SUPER_ADMIN', 'CONTENT_ADMIN'], invalid);
// The frontend sends ['*'] for Super Admins; the service normalizes both cases.
const modules = z.array(
  z.union(
    [
      z.enum(ASSIGNABLE_MODULES, { errorMap: () => ({ message: 'invalidModule' }) }),
      z.literal(ALL_MODULES),
    ],
    {
      errorMap: () => ({ message: 'invalidModule' }),
    },
  ),
);

const createSchema = z.object({
  name: text(120),
  email: emailField,
  role: role.default('CONTENT_ADMIN'),
  modules: modules.default([]),
  active: z.boolean().default(true),
  // Temporary password chosen by the Super Admin (no SMTP yet); must be changed at first login.
  password: newPassword,
});

const updateSchema = z.object({
  name: text(120).optional(),
  email: emailField.optional(),
  role: role.optional(),
  modules: modules.optional(),
  active: z.boolean().optional(),
});

const resetSchema = z.object({ password: newPassword });

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  active: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  ...pagination,
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const adminsRouter = Router();

adminsRouter.get('/', async (req, res) => {
  const query = listQuery.parse(req.query);
  const { rows, total } = await adminService.listAdmins(query);
  res.setHeader('X-Total-Count', String(total));
  res.json(rows.map(serializeAdmin));
});

adminsRouter.get('/:id', async (req, res) => {
  res.json(serializeAdmin(await adminService.getAdmin(parseId(req.params.id))));
});

adminsRouter.post('/', validateBody(createSchema), async (req, res) => {
  const body = req.body as z.infer<typeof createSchema>;
  const admin = await adminService.createAdmin(body, req.admin!);
  res.status(201).json(serializeAdmin(admin));
});

adminsRouter.patch('/:id', validateBody(updateSchema), async (req, res) => {
  const admin = await adminService.updateAdmin(
    parseId(req.params.id),
    req.body as z.infer<typeof updateSchema>,
    req.admin!,
  );
  res.json(serializeAdmin(admin));
});

adminsRouter.delete('/:id', async (req, res) => {
  await adminService.deleteAdmin(parseId(req.params.id), req.admin!);
  res.json({ ok: true });
});

adminsRouter.post('/:id/reset-password', validateBody(resetSchema), async (req, res) => {
  const { password } = req.body as z.infer<typeof resetSchema>;
  await adminService.resetPassword(parseId(req.params.id), password, req.admin!);
  res.json({ ok: true });
});
