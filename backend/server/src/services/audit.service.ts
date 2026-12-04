import type { Prisma } from '@prisma/client';

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'PUBLISH'
  | 'UNPUBLISH'
  | 'DELETE'
  | 'UPLOAD'
  | 'LOGIN';

export interface Actor {
  id: string;
  name: string;
}

/**
 * Writes one audit row INSIDE the caller's transaction (plan 7.4), so a write and its trail
 * succeed or fail together. This is the only code that writes audit_logs.
 *
 * The admin id is resolved with a sub-select: if the acting admin was deleted while their token
 * was still valid, the row keeps the name snapshot and a NULL id instead of failing the write.
 */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: AuditAction,
  entityType: string,
  entityId: string,
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO audit_logs (admin_id, admin_name, action, entity_type, entity_id)
    VALUES (
      (SELECT id FROM admins WHERE id = ${actor.id}::uuid),
      ${actor.name}, ${action}, ${entityType}, ${entityId}
    )`;
}
