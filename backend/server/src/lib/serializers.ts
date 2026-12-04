import type { Admin, AuditLog } from '@prisma/client';
import type { AdminRole } from '../config/modules';

/** Exactly the admin shape the frontend stores: {id, name, email, role, modules, active}. */
export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  modules: string[];
  active: boolean;
}

export const serializeAdmin = (a: Admin): AdminProfile => ({
  id: a.id,
  name: a.name,
  email: a.email,
  role: a.role as AdminRole,
  modules: Array.isArray(a.modules) ? a.modules.map(String) : [],
  active: a.active,
});

/** The Activity Logs screen reads: id, action, entityType, entityId, admin, timestamp. */
export const serializeAuditLog = (l: AuditLog) => ({
  id: l.id.toString(), // bigint -> string (JSON cannot carry bigint; ids are opaque to the UI)
  action: l.action,
  entityType: l.entityType,
  entityId: l.entityId,
  admin: l.adminName,
  timestamp: l.loggedAt.toISOString(),
});
