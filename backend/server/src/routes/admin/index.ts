import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import type { LoginLimits } from '../../middleware/rate-limit';
import {
  requireAnyModule,
  requireModule,
  requireSuperAdmin,
} from '../../middleware/require-module';
import { eventsEngine, newsEngine } from '../../content/definitions/news';
import { leadershipEngine } from '../../content/definitions/leadership';
import { noticeCategoriesEngine } from '../../content/definitions/notice-categories';
import { noticesEngine } from '../../content/definitions/notices';
import { teachersEngine } from '../../content/definitions/teachers';
import { classesEngine, sectionsEngine, subjectsEngine } from '../../content/definitions/academics';
import { pagesEngine } from '../../content/definitions/pages';
import { achievementsEngine, performanceEngine } from '../../content/definitions/statistics';
import { albumsEngine, imagesEngine } from '../../content/definitions/gallery';
import { documentsAdminRouter } from './documents.routes';
import { uploadsRouter } from './uploads.routes';
import { admissionEnquiriesAdminRouter, contactMessagesAdminRouter } from './enquiries.routes';
import { siteSettingsAdminRouter } from './site-settings.routes';
import { getSummary } from '../../services/summary.service';
import { adminsRouter } from './admins.routes';
import { auditLogsRouter } from './audit-logs.routes';
import { createAuthRouter } from './auth.routes';
import { adminContentRouter } from './content.routes';

/** Everything under /api/admin. Content modules are mounted here phase by phase. */
export function createAdminRouter(loginLimits: LoginLimits): Router {
  const router = Router();

  router.use('/auth', createAuthRouter(loginLimits));

  // Every signed-in admin; the numbers are scoped to the caller's modules (plan 6.6).
  router.get('/summary', authenticate(), async (req, res) => {
    res.json(await getSummary(req.admin!));
  });

  // Super Admin only (module keys: users, logs).
  router.use('/admins', authenticate(), requireSuperAdmin, adminsRouter);
  router.use('/audit-logs', authenticate(), requireSuperAdmin, auditLogsRouter);

  // Content modules (plan 6.6): authenticate first, then the module check, so a Content Admin
  // without the module gets 403 on every method and path below the prefix.
  const guard = (key: Parameters<typeof requireModule>[0]) => [authenticate(), requireModule(key)];
  router.use('/notices', ...guard('notices'), adminContentRouter(noticesEngine));
  router.use('/notice-categories', ...guard('notices'), adminContentRouter(noticeCategoriesEngine));
  router.use('/news', ...guard('news'), adminContentRouter(newsEngine));
  router.use('/events', ...guard('news'), adminContentRouter(eventsEngine));
  router.use('/teachers', ...guard('teachers'), adminContentRouter(teachersEngine));
  router.use('/leadership-members', ...guard('leadership'), adminContentRouter(leadershipEngine));

  // Phase 4: structure data (module keys per plan 6.6).
  router.use('/academic-sections', ...guard('academics'), adminContentRouter(sectionsEngine));
  router.use('/classes', ...guard('academics'), adminContentRouter(classesEngine));
  router.use('/subjects', ...guard('academics'), adminContentRouter(subjectsEngine));
  router.use('/achievements', ...guard('statistics'), adminContentRouter(achievementsEngine));
  router.use(
    '/academic-performance',
    ...guard('statistics'),
    adminContentRouter(performanceEngine),
  );
  router.use('/pages', ...guard('content'), adminContentRouter(pagesEngine));

  // Phase 5. Documents: a result needs `results`, a download needs `downloads` (narrowed per kind
  // inside the router). Uploads: every context checks its own modules inside the service.
  router.use('/gallery/albums', ...guard('gallery'), adminContentRouter(albumsEngine));
  router.use('/gallery/images', ...guard('gallery'), adminContentRouter(imagesEngine));
  router.use(
    '/documents',
    authenticate(),
    requireAnyModule(['results', 'downloads']),
    documentsAdminRouter,
  );
  router.use('/uploads', authenticate(), uploadsRouter);

  // Phase 6: Enquiries module (list, read, change status; no create, no delete).
  router.use('/admission-enquiries', ...guard('enquiries'), admissionEnquiriesAdminRouter);
  router.use('/contact-messages', ...guard('enquiries'), contactMessagesAdminRouter);

  // Super Admin only (module key: settings).
  router.use('/site-settings', authenticate(), requireSuperAdmin, siteSettingsAdminRouter);

  return router;
}
