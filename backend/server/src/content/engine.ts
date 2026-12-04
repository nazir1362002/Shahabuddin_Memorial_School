import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { AppError, errors, type ErrorDetail } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { parseId } from '../lib/validation';
import { dropped, releaseFiles } from '../services/file-cleanup.service';
import { recordAudit, type Actor, type AuditAction } from '../services/audit.service';
import { checkBilingual, listBase, searchIds, type Bilingual } from './common';

/**
 * One engine for every status-bearing content type. It owns the rules of plan section 7 so they
 * exist in exactly one place:
 *   - public reads filter status = 'PUBLISHED' IN THE QUERY (drafts never leave the database)
 *     and a draft id is a 404 (7.1, NFR-008);
 *   - publishing, including create-with-PUBLISHED, needs both languages in every required
 *     bilingual field (7.2); drafts need at least one;
 *   - every write and its audit row share one transaction (7.4).
 * A definition (src/content/definitions/*) only describes the fields.
 */

export type Row = Record<string, unknown> & { id: string };
type Data = Record<string, unknown>;
type Input = Record<string, unknown>;

/** The slice of a Prisma model delegate the engine uses (cast once per definition). */
export interface Delegate {
  findMany(args: Data): Promise<Row[]>;
  findFirst(args: Data): Promise<Row | null>;
  findUnique(args: Data): Promise<Row | null>;
  count(args: Data): Promise<number>;
  create(args: { data: Data }): Promise<Row>;
  update(args: { where: { id: string }; data: Data }): Promise<Row>;
  delete(args: { where: { id: string } }): Promise<Row>;
}

export interface ContentDef {
  /** SRS entity name used in the audit log ('Notice', 'LeadershipMember', ...). */
  entityType: string;
  /** Table + text expressions searched by ?q= (jsonb language parts, e.g. "title->>'en'"). */
  table: string;
  searchColumns: readonly string[];
  /** false for always-public lookups (notice categories). */
  hasStatus: boolean;
  idKind?: 'uuid' | 'slug';
  model(client: Prisma.TransactionClient): Delegate;
  orderBy: Array<Record<string, 'asc' | 'desc'>>;
  /** Request body schema. Every key is optional here; `required*` below decide what must be sent. */
  schema: z.ZodTypeAny;
  requiredFields: readonly string[];
  requiredBilingual: readonly string[];
  /** Row (DB) -> API object, exactly the mock's shape. */
  toApi(row: Row): Data;
  /** Parsed input -> DB data, only for the keys present. `existing` is set on updates. */
  toDb(input: Input, existing?: Row): Data;
  /** Extra list filters (query params) -> Prisma where fragment. */
  filters?: { shape: z.ZodRawShape; where(f: Input): Data };
  /** Extra conditions for PUBLIC reads only (gallery images: their album must be published). */
  publicWhere?: Record<string, unknown>;
  /** Post-query ordering that SQL cannot express (e.g. headmaster first). */
  sort?(rows: Row[]): Row[];
  /** Checks that need the database (referenced rows exist, uniqueness). `existing` is set on updates. */
  checkRefs?(tx: Prisma.TransactionClient, input: Input, existing?: Row): Promise<void>;
  /** Stored-file URLs this row holds (photo, cover, attachment...). Used to clean storage up. */
  fileUrls?(row: Row): Array<string | null>;
  /** Files held by rows that a delete takes with it (an album's images). Read before the delete. */
  cascadeFileUrls?(tx: Prisma.TransactionClient, id: string): Promise<string[]>;
  /** Runs before a delete; throw to refuse it (e.g. 409 inUse while other rows still point here). */
  checkDelete?(tx: Prisma.TransactionClient, id: string): Promise<void>;
  /** Cross-field rules on the FINAL state (API shape), e.g. passed students <= total students. */
  validate?(state: Input): void;
  /** Slug ids for lookup tables: the id a new row gets. */
  newId?(input: Input): string | undefined;
}

export interface ContentEngine {
  readonly def: ContentDef;
  publicList(query: unknown): Promise<{ rows: Data[]; total: number }>;
  publicGet(id: string): Promise<Data>;
  /** Public lookup by another unique field (pages are read by slug). Drafts are a 404. */
  publicGetBy(field: string, value: string): Promise<Data>;
  adminList(query: unknown): Promise<{ rows: Data[]; total: number }>;
  adminGet(id: string): Promise<Data>;
  create(body: unknown, actor: Actor): Promise<Data>;
  update(id: string, body: unknown, actor: Actor): Promise<Data>;
  remove(id: string, actor: Actor): Promise<void>;
  publish(id: string, actor: Actor): Promise<Data>;
  unpublish(id: string, actor: Actor): Promise<Data>;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const isMissing = (v: unknown): boolean =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

export const inUse = (): AppError =>
  new AppError(409, 'CONFLICT', 'This item is still used by other content.', [
    { field: 'id', code: 'inUse' },
  ]);

function conflict(field: string, code: string, message: string): AppError {
  return new AppError(409, 'CONFLICT', message, [{ field, code }]);
}

export function createContentEngine(def: ContentDef): ContentEngine {
  const idKind = def.idKind ?? 'uuid';

  const normalizeId = (id: unknown): string => {
    if (idKind === 'uuid') return parseId(id);
    if (typeof id !== 'string' || id.length > 40 || !SLUG.test(id)) throw errors.notFound();
    return id;
  };

  const listQuery = z.object({
    ...listBase,
    ...(def.hasStatus
      ? {
          status: z
            .enum(['DRAFT', 'PUBLISHED'], { errorMap: () => ({ message: 'invalid' }) })
            .optional(),
        }
      : {}),
    ...(def.filters?.shape ?? {}),
  });

  const bilingualOf = (
    data: Input,
    names: readonly string[],
  ): Record<string, Bilingual | undefined> =>
    Object.fromEntries(names.map((n) => [n, data[n] as Bilingual | undefined]));

  /** Required non-bilingual fields. On create every one must be present; on update only those sent. */
  function checkRequired(input: Input, onCreate: boolean): void {
    const details: ErrorDetail[] = [];
    for (const field of def.requiredFields) {
      const sent = input[field] !== undefined;
      if ((onCreate || sent) && isMissing(input[field])) details.push({ field, code: 'required' });
    }
    if (details.length > 0) throw errors.validation(details);
  }

  /** Lookups have no status and are public at once, so they follow the strict (publish) rule. */
  const strict = (status: string | undefined): boolean => !def.hasStatus || status === 'PUBLISHED';

  const actionFor = (before: string | undefined, after: string | undefined): AuditAction => {
    if (before !== after && after === 'PUBLISHED') return 'PUBLISH';
    if (before !== after && before === 'PUBLISHED' && after === 'DRAFT') return 'UNPUBLISH';
    return 'UPDATE';
  };

  /** Prisma constraint errors -> the standard envelope. */
  function mapDbError(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        const target = (err.meta as { target?: unknown } | undefined)?.target;
        const field = Array.isArray(target) && typeof target[0] === 'string' ? target[0] : 'id';
        throw conflict(field, 'duplicate', 'This item already exists.');
      }
      // P2003: foreign key failed; P2014: the change would orphan a required relation.
      if (err.code === 'P2003' || err.code === 'P2014')
        throw conflict('id', 'inUse', 'This item is still used by other content.');
      if (err.code === 'P2025') throw errors.notFound();
    }
    // Whatever shape the driver reports it in, a PostgreSQL foreign-key violation (23503) on a
    // delete means "still used", never a server error.
    if (err instanceof Error && /foreign key constraint|\b23503\b/i.test(err.message))
      throw conflict('id', 'inUse', 'This item is still used by other content.');
    throw err;
  }

  async function runList(
    query: unknown,
    scope: 'public' | 'admin',
  ): Promise<{ rows: Data[]; total: number }> {
    const q = listQuery.parse(query) as unknown as Input & {
      q?: string;
      page: number;
      limit: number;
    };

    const where: Data = { ...(def.filters?.where(q) ?? {}) };
    if (def.hasStatus) {
      // The visibility rule lives in the query itself, never after the fetch (plan 7.1).
      if (scope === 'public') where.status = 'PUBLISHED';
      else if (q.status) where.status = q.status;
    }
    if (scope === 'public' && def.publicWhere) Object.assign(where, def.publicWhere);
    if (q.q) where.id = { in: await searchIds(def.table, def.searchColumns, q.q) };

    const orderBy = [...def.orderBy, { id: 'asc' as const }];
    const client = prisma as unknown as Prisma.TransactionClient;
    const model = def.model(client);
    const skip = (q.page - 1) * q.limit;

    if (def.sort) {
      const all = def.sort(await model.findMany({ where, orderBy }));
      return { rows: all.slice(skip, skip + q.limit).map(def.toApi), total: all.length };
    }
    const [rows, total] = await Promise.all([
      model.findMany({ where, orderBy, skip, take: q.limit }),
      model.count({ where }),
    ]);
    return { rows: rows.map(def.toApi), total };
  }

  async function load(tx: Prisma.TransactionClient, id: string): Promise<Row> {
    const row = await def.model(tx).findUnique({ where: { id } });
    if (!row) throw errors.notFound();
    return row;
  }

  /** Shared by create and update: bilingual rule on the final state, then the write + audit row. */
  const writeAndAudit = async (
    actor: Actor,
    action: AuditAction,
    run: (tx: Prisma.TransactionClient) => Promise<Row>,
  ): Promise<Data> => {
    try {
      return await prisma.$transaction(async (tx) => {
        const row = await run(tx);
        await recordAudit(tx, actor, action, def.entityType, row.id);
        return def.toApi(row);
      });
    } catch (err) {
      return mapDbError(err);
    }
  };

  async function setStatus(
    rawId: string,
    target: 'PUBLISHED' | 'DRAFT',
    actor: Actor,
  ): Promise<Data> {
    if (!def.hasStatus) throw errors.notFound();
    const id = normalizeId(rawId);
    try {
      return await prisma.$transaction(async (tx) => {
        const existing = await load(tx, id);
        if (existing.status === target) return def.toApi(existing); // already there: no write, no audit row

        if (target === 'PUBLISHED') {
          const api = def.toApi(existing);
          checkBilingual(bilingualOf(api, def.requiredBilingual), def.requiredBilingual, true);
        }
        const row = await def.model(tx).update({ where: { id }, data: { status: target } });
        await recordAudit(
          tx,
          actor,
          target === 'PUBLISHED' ? 'PUBLISH' : 'UNPUBLISH',
          def.entityType,
          id,
        );
        return def.toApi(row);
      });
    } catch (err) {
      return mapDbError(err);
    }
  }

  return {
    def,

    publicList: (query) => runList(query, 'public'),
    adminList: (query) => runList(query, 'admin'),

    async publicGet(rawId) {
      const id = normalizeId(rawId);
      const where: Data = {
        id,
        ...(def.hasStatus ? { status: 'PUBLISHED' } : {}),
        ...(def.publicWhere ?? {}),
      };
      const row = await def
        .model(prisma as unknown as Prisma.TransactionClient)
        .findFirst({ where });
      if (!row) throw errors.notFound(); // a draft is indistinguishable from a missing id
      return def.toApi(row);
    },

    async publicGetBy(field, value) {
      const where: Data = { [field]: value, ...(def.hasStatus ? { status: 'PUBLISHED' } : {}) };
      const row = await def
        .model(prisma as unknown as Prisma.TransactionClient)
        .findFirst({ where });
      if (!row) throw errors.notFound();
      return def.toApi(row);
    },

    async adminGet(rawId) {
      const id = normalizeId(rawId);
      const row = await def.model(prisma as unknown as Prisma.TransactionClient).findUnique({
        where: { id },
      });
      if (!row) throw errors.notFound();
      return def.toApi(row);
    },

    async create(body, actor) {
      const input = def.schema.parse(body ?? {}) as Input;
      const status = def.hasStatus ? ((input.status as string | undefined) ?? 'DRAFT') : undefined;

      checkRequired(input, true);
      checkBilingual(
        bilingualOf(input, def.requiredBilingual),
        def.requiredBilingual,
        strict(status),
      );
      def.validate?.(input);

      const id = def.newId?.(input);
      if (def.newId && !id) throw errors.validation([{ field: 'id', code: 'required' }]);

      return writeAndAudit(actor, status === 'PUBLISHED' ? 'PUBLISH' : 'CREATE', async (tx) => {
        await def.checkRefs?.(tx, input);
        return def.model(tx).create({
          data: { ...(id ? { id } : {}), ...def.toDb(input), ...(def.hasStatus ? { status } : {}) },
        });
      });
    },

    async update(rawId, body, actor) {
      const id = normalizeId(rawId);
      const input = def.schema.parse(body ?? {}) as Input;
      checkRequired(input, false);

      let released: string[] = [];
      try {
        const result = await prisma.$transaction(async (tx) => {
          const existing = await load(tx, id);
          const before = def.toApi(existing);
          const status = def.hasStatus
            ? ((input.status as string | undefined) ?? (existing.status as string))
            : undefined;

          // The rule applies to the final state: an already-published item cannot lose a language.
          const merged: Input = { ...before };
          for (const [k, v] of Object.entries(input)) if (v !== undefined) merged[k] = v;
          checkBilingual(
            bilingualOf(merged, def.requiredBilingual),
            def.requiredBilingual,
            strict(status),
          );

          // References first (a document cannot change kind) so that error is not hidden behind
          // the "missing fields" a different kind would report.
          await def.checkRefs?.(tx, input, existing);
          def.validate?.(merged);
          const row = await def.model(tx).update({
            where: { id },
            data: { ...def.toDb(input, existing), ...(def.hasStatus ? { status } : {}) },
          });
          await recordAudit(
            tx,
            actor,
            def.hasStatus ? actionFor(existing.status as string, status) : 'UPDATE',
            def.entityType,
            id,
          );
          // A replaced or cleared file is released once the change has committed.
          released = dropped(def.fileUrls?.(existing) ?? [], def.fileUrls?.(row) ?? []);
          return def.toApi(row);
        });
        await releaseFiles(released);
        return result;
      } catch (err) {
        return mapDbError(err);
      }
    },

    async remove(rawId, actor) {
      const id = normalizeId(rawId);
      let released: string[] = [];
      try {
        await prisma.$transaction(async (tx) => {
          const existing = await load(tx, id);
          await def.checkDelete?.(tx, id);
          released = [
            ...(def.fileUrls?.(existing) ?? []).filter((u): u is string => !!u),
            ...((await def.cascadeFileUrls?.(tx, id)) ?? []),
          ];
          await def.model(tx).delete({ where: { id } });
          await recordAudit(tx, actor, 'DELETE', def.entityType, id);
        });
      } catch (err) {
        mapDbError(err);
      }
      await releaseFiles(released);
    },

    publish: (rawId, actor) => setStatus(rawId, 'PUBLISHED', actor),
    unpublish: (rawId, actor) => setStatus(rawId, 'DRAFT', actor),
  };
}
