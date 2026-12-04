import crypto from 'node:crypto';

/** Root folder for everything this app stores; the driver never deletes outside it. */
export const ROOT_FOLDER = 'smsc';

/** "My Notice (final).PDF" -> { base: "my-notice-final", ext: "pdf" } (Bangla letters are kept). */
export function splitName(filename: string): { base: string; ext: string } {
  const leaf = filename.split(/[\\/]/).pop() ?? '';
  const dot = leaf.lastIndexOf('.');
  const rawBase = dot > 0 ? leaf.slice(0, dot) : leaf;
  const ext =
    dot > 0
      ? leaf
          .slice(dot + 1)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
      : '';
  const base =
    rawBase
      .normalize('NFC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'file';
  return { base, ext };
}

/** A unique, readable stored name: "<base>-<8 random hex>[.ext]". */
export function uniqueName(filename: string, withExt: boolean): string {
  const { base, ext } = splitName(filename);
  const suffix = crypto.randomBytes(4).toString('hex');
  return `${base}-${suffix}${withExt && ext ? `.${ext}` : ''}`;
}
