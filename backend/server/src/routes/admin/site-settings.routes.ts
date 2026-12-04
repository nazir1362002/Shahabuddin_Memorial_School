import { Router } from 'express';
import { validateBody } from '../../middleware/validate';
import { getSettings, settingsSchema, updateSettings } from '../../services/site-settings.service';

/** /api/admin/site-settings, Super Admin only (mounted behind authenticate() + requireSuperAdmin). */
export const siteSettingsAdminRouter = Router();

siteSettingsAdminRouter.get('/', async (_req, res) => {
  res.json(await getSettings());
});

// PUT merges onto the stored settings, like the mock's updateSettings.
siteSettingsAdminRouter.put('/', validateBody(settingsSchema), async (req, res) => {
  res.json(await updateSettings(req.body, req.admin!));
});
