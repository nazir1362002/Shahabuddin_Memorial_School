import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { getStorage, type ProbeResult } from '../storage/storage';

export interface HealthReport {
  status: 'ok' | 'degraded' | 'down';
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    database: { status: 'up' | 'down'; latencyMs?: number };
    storage: ProbeResult & { driver: string };
  };
}

// Neon can take a few seconds to wake after autosuspend, so the DB probe is generous.
const DB_TIMEOUT_MS = 10_000;
// The storage probe calls an external API, so its result is cached briefly.
const STORAGE_CACHE_MS = 60_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function checkDatabase(): Promise<HealthReport['checks']['database']> {
  const started = Date.now();
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, DB_TIMEOUT_MS);
    return { status: 'up', latencyMs: Date.now() - started };
  } catch (err) {
    logger.warn({ err }, 'Health: database probe failed');
    return { status: 'down' };
  }
}

let storageCache: { at: number; result: ProbeResult } | null = null;

async function checkStorage(): Promise<HealthReport['checks']['storage']> {
  const now = Date.now();
  if (!storageCache || now - storageCache.at > STORAGE_CACHE_MS) {
    storageCache = { at: now, result: await getStorage().ping() };
  }
  return { ...storageCache.result, driver: getStorage().name };
}

export async function getHealth(): Promise<{ httpStatus: number; report: HealthReport }> {
  const [database, storageCheck] = await Promise.all([checkDatabase(), checkStorage()]);

  const status: HealthReport['status'] =
    database.status === 'down' ? 'down' : storageCheck.status === 'up' ? 'ok' : 'degraded';

  return {
    // Only a dead database fails the probe; storage trouble is reported as "degraded".
    httpStatus: status === 'down' ? 503 : 200,
    report: {
      status,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      checks: { database, storage: storageCheck },
    },
  };
}
