import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { getStorage } from '../storage/storage';

type MaybeUrl = string | null | undefined;

/** The URL inside a stored file object ({name, url, size, ...}) or null. */
export function urlOfFile(value: unknown): string | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const url = (value as Record<string, unknown>).url;
    if (typeof url === 'string' && url) return url;
  }
  return null;
}

/** Is any stored row still pointing at this URL? (A file used twice must survive one delete.) */
export async function isStillReferenced(url: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ used: boolean }>>`
    SELECT (
      EXISTS (SELECT 1 FROM teachers WHERE photo = ${url})
      OR EXISTS (SELECT 1 FROM leadership_members WHERE photo = ${url})
      OR EXISTS (SELECT 1 FROM news WHERE image = ${url})
      OR EXISTS (SELECT 1 FROM events WHERE image = ${url})
      OR EXISTS (SELECT 1 FROM gallery_albums WHERE cover = ${url})
      OR EXISTS (SELECT 1 FROM gallery_images WHERE src = ${url})
      OR EXISTS (SELECT 1 FROM site_settings WHERE logo = ${url})
      OR EXISTS (SELECT 1 FROM notices WHERE attachment ->> 'url' = ${url})
      OR EXISTS (SELECT 1 FROM documents WHERE file ->> 'url' = ${url})
    ) AS used`;
  return rows[0]?.used === true;
}

/**
 * Best-effort cleanup (plan 6.5): remove stored files that no row uses any more. Call it AFTER the
 * database change has committed. It never throws: a storage hiccup must not fail a request whose
 * data change already succeeded, so failures are only logged.
 *
 * Only files this storage driver owns are touched (our own Cloudinary cloud, under smsc/); seed
 * paths like /assets/sample.pdf and foreign URLs are skipped.
 */
export async function releaseFiles(urls: MaybeUrl[]): Promise<void> {
  const unique = [...new Set(urls.filter((u): u is string => typeof u === 'string' && u !== ''))];
  const storage = getStorage();
  for (const url of unique) {
    try {
      if (!storage.owns(url)) continue;
      if (await isStillReferenced(url)) continue;
      await storage.delete(url);
    } catch (err) {
      logger.warn({ err, url }, 'Could not delete a stored file (left for manual cleanup)');
    }
  }
}

/** URLs in `before` that `after` no longer has. */
export const dropped = (before: MaybeUrl[], after: MaybeUrl[]): string[] =>
  before.filter((u): u is string => !!u && !after.includes(u));
