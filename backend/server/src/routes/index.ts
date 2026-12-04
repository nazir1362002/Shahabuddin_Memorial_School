import { Router } from 'express';
import { DEFAULT_LOGIN_LIMITS, type LoginLimits } from '../middleware/rate-limit';
import { eventsEngine, newsEngine } from '../content/definitions/news';
import { leadershipEngine } from '../content/definitions/leadership';
import { noticeCategoriesEngine } from '../content/definitions/notice-categories';
import { noticesEngine } from '../content/definitions/notices';
import { teachersEngine } from '../content/definitions/teachers';
import { classesEngine, sectionsEngine, subjectsEngine } from '../content/definitions/academics';
import { pagesEngine, PAGE_SLUGS } from '../content/definitions/pages';
import { achievementsEngine, performanceEngine } from '../content/definitions/statistics';
import { documentsEngine } from '../content/definitions/documents';
import { galleryPublicRouter } from './public/gallery.routes';
import { createFormsRouter } from './public/forms.routes';
import { env } from '../config/env';
import { getSettings } from '../services/site-settings.service';
import { errors } from '../lib/errors';
import { createAdminRouter } from './admin';
import { healthRouter } from './health.routes';
import { publicContentRouter } from './public/content.routes';

export interface ApiOptions {
  /** Public form submissions per IP per hour (defaults to RATE_LIMIT_FORMS_PER_HOUR). */
  formLimitPerHour?: number;
  /** Tests override this; production uses the plan's defaults (5/min per IP, 10/h per account). */
  loginLimits?: LoginLimits;
}

export function createApiRouter(options: ApiOptions = {}): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/admin', createAdminRouter(options.loginLimits ?? DEFAULT_LOGIN_LIMITS));

  // Public, published-only reads (plan 6.2). Later phases add their entities here.
  router.use('/notices', publicContentRouter(noticesEngine));
  router.use('/notice-categories', publicContentRouter(noticeCategoriesEngine));
  router.use('/news', publicContentRouter(newsEngine));
  router.use('/events', publicContentRouter(eventsEngine));
  router.use('/teachers', publicContentRouter(teachersEngine));
  router.use('/leadership-members', publicContentRouter(leadershipEngine));

  // Phase 4: structure data.
  router.use('/academic-sections', publicContentRouter(sectionsEngine));
  router.use('/classes', publicContentRouter(classesEngine));
  router.use('/subjects', publicContentRouter(subjectsEngine));
  router.use('/achievements', publicContentRouter(achievementsEngine));
  router.use('/academic-performance', publicContentRouter(performanceEngine));

  // Pages are looked up by their key (history, mission, ...), not by id. A draft answers 404.
  router.get('/pages', async (req, res) => {
    const { rows, total } = await pagesEngine.publicList(req.query);
    res.setHeader('X-Total-Count', String(total));
    res.json(rows);
  });
  router.get('/pages/:slug', async (req, res) => {
    const slug = req.params.slug;
    if (!(PAGE_SLUGS as readonly string[]).includes(slug)) throw errors.notFound();
    res.json(await pagesEngine.publicGetBy('slug', slug));
  });

  // Phase 5: documents and gallery.
  router.use('/documents', publicContentRouter(documentsEngine));
  router.use('/gallery', galleryPublicRouter);

  // Phase 6: the two public forms (POST only).
  router.use(createFormsRouter(options.formLimitPerHour ?? env.RATE_LIMIT_FORMS_PER_HOUR));

  router.get('/site-settings', async (_req, res) => {
    res.json(await getSettings());
  });

  return router;
}
