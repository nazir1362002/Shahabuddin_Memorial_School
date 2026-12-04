import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { errors } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { pagination, parseId } from '../../lib/validation';
import { ENQUIRY_STATUSES, statusBody } from '../../forms/schemas';
import { recordAudit } from '../../services/audit.service';

/**
 * Enquiries module (FR-029, plan 6.3): list, read and change the status. There is no POST here (the
 * public form creates them) and no DELETE. Mounted behind authenticate() + requireModule('enquiries').
 */
type Row = Record<string, unknown> & { id: string; createdAt: Date; status: string };

interface Kind {
  entityType: 'AdmissionEnquiry' | 'ContactMessage';
  model: (tx: Prisma.TransactionClient | typeof prisma) => {
    findMany(args: Record<string, unknown>): Promise<Row[]>;
    findUnique(args: Record<string, unknown>): Promise<Row | null>;
    count(args: Record<string, unknown>): Promise<number>;
    update(args: Record<string, unknown>): Promise<Row>;
  };
  searchFields: string[];
  extraFilters?: z.ZodRawShape;
  toApi(r: Row): Record<string, unknown>;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

const admission: Kind = {
  entityType: 'AdmissionEnquiry',
  model: (c) => c.admissionEnquiry as never,
  searchFields: ['name', 'guardianName', 'phone', 'email', 'message'],
  extraFilters: { classApplied: z.string().uuid('invalid').optional() },
  toApi: (r) => ({
    id: r.id,
    name: r.name,
    guardianName: r.guardianName,
    phone: r.phone,
    email: str(r.email),
    classApplied: r.classApplied,
    message: str(r.message),
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }),
};

const contact: Kind = {
  entityType: 'ContactMessage',
  model: (c) => c.contactMessage as never,
  searchFields: ['name', 'email', 'subject', 'message'],
  toApi: (r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: str(r.phone),
    subject: r.subject,
    message: r.message,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }),
};

function enquiriesRouter(kind: Kind): Router {
  const router = Router();
  const query = z.object({
    q: z.string().trim().max(100, 'maxLength').optional(),
    status: z.enum(ENQUIRY_STATUSES, { errorMap: () => ({ message: 'invalid' }) }).optional(),
    ...(kind.extraFilters ?? {}),
    ...pagination,
  });

  router.get('/', async (req, res) => {
    const { q, status, page, limit, ...rest } = query.parse(req.query) as unknown as {
      q?: string;
      status?: string;
      page: number;
      limit: number;
    } & Record<string, unknown>;
    const where: Record<string, unknown> = {
      ...(status ? { status } : {}),
      ...(typeof rest.classApplied === 'string' ? { classApplied: rest.classApplied } : {}),
      ...(q
        ? { OR: kind.searchFields.map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })) }
        : {}),
    };
    const delegate = kind.model(prisma);
    const [rows, total] = await Promise.all([
      delegate.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], // newest first, like the screen
        skip: (page - 1) * limit,
        take: limit,
      }),
      delegate.count({ where }),
    ]);
    res.setHeader('X-Total-Count', String(total));
    res.json(rows.map(kind.toApi));
  });

  router.get('/:id', async (req, res) => {
    const row = await kind.model(prisma).findUnique({ where: { id: parseId(req.params.id) } });
    if (!row) throw errors.notFound();
    res.json(kind.toApi(row));
  });

  // Status only: anything else in the body is ignored, so a message can never be edited here.
  router.patch('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const { status } = statusBody.parse(req.body ?? {});
    const updated = await prisma.$transaction(async (tx) => {
      const delegate = kind.model(tx);
      if (!(await delegate.findUnique({ where: { id } }))) throw errors.notFound();
      const row = await delegate.update({ where: { id }, data: { status } });
      await recordAudit(tx, req.admin!, 'UPDATE', kind.entityType, id);
      return row;
    });
    res.json(kind.toApi(updated));
  });

  return router;
}

export const admissionEnquiriesAdminRouter = enquiriesRouter(admission);
export const contactMessagesAdminRouter = enquiriesRouter(contact);
