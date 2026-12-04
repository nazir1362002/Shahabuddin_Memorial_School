import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { errors } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { HONEYPOT_FIELD, admissionSchema, contactSchema } from '../../forms/schemas';

/**
 * The two public forms (plan 6.2, 7.3, 7.5): POST only, no reads. Every submission is stored as
 * status NEW and the client can never choose the status, id or timestamps (the schemas do not
 * know those keys). Public submissions have no acting admin, so they write no audit row.
 *
 * Spam protection: one limiter shared by both forms (RATE_LIMIT_FORMS_PER_HOUR per IP per hour,
 * every attempt counts, valid or not) plus the honeypot: a filled hidden `website` field answers
 * the same success but stores nothing, so a bot learns nothing from the response.
 */
export function createFormsRouter(limitPerHour: number): Router {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 60 * 60_000,
    limit: limitPerHour,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(errors.tooManyRequests()),
  });

  const trapped = (body: unknown): boolean => {
    const v = (body as Record<string, unknown> | undefined)?.[HONEYPOT_FIELD];
    return typeof v === 'string' ? v.trim() !== '' : v !== undefined && v !== null && v !== '';
  };

  router.post('/admission-enquiries', limiter, async (req, res) => {
    if (trapped(req.body)) return void res.status(201).json({ ok: true });
    const input = admissionSchema.parse(req.body ?? {});

    // class_applied must be an existing class (plan 7.3).
    const cls = await prisma.schoolClass.findUnique({ where: { id: input.classApplied } });
    if (!cls) throw errors.validation([{ field: 'classApplied', code: 'invalid' }]);

    await prisma.admissionEnquiry.create({
      data: {
        name: input.name,
        guardianName: input.guardianName,
        phone: input.phone,
        email: input.email || null,
        classApplied: input.classApplied,
        message: input.message || null,
        status: 'NEW',
      },
    });
    res.status(201).json({ ok: true });
  });

  router.post('/contact-messages', limiter, async (req, res) => {
    if (trapped(req.body)) return void res.status(201).json({ ok: true });
    const input = contactSchema.parse(req.body ?? {});
    await prisma.contactMessage.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone || null,
        subject: input.subject,
        message: input.message,
        status: 'NEW',
      },
    });
    res.status(201).json({ ok: true });
  });

  return router;
}
