import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { serializeAuditLog } from '../../lib/serializers';
import { pagination } from '../../lib/validation';

const query = z.object({
  q: z.string().trim().max(100).optional(), // matches the admin name or the entity id
  entityType: z.string().trim().max(40).optional(),
  adminName: z.string().trim().max(120).optional(),
  entityId: z.string().trim().max(100).optional(),
  ...pagination,
});

export const auditLogsRouter = Router();

// Read-only (plan 7.4): there is no endpoint that changes or deletes audit rows.
auditLogsRouter.get('/', async (req, res) => {
  const { q, entityType, adminName, entityId, page, limit } = query.parse(req.query);

  const where: Prisma.AuditLogWhereInput = {
    ...(entityType ? { entityType } : {}),
    ...(entityId ? { entityId } : {}),
    ...(adminName ? { adminName: { contains: adminName, mode: 'insensitive' } } : {}),
    ...(q
      ? {
          OR: [
            { adminName: { contains: q, mode: 'insensitive' } },
            { entityId: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: [{ loggedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);
  res.setHeader('X-Total-Count', String(total));
  res.json(rows.map(serializeAuditLog));
});
