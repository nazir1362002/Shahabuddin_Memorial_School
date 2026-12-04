import { z } from 'zod';
import type { AuthAdmin } from '../middleware/authenticate';
import { AppError, errors } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { getStorage, type FileKind } from '../storage/storage';
import { splitName } from '../storage/naming';
import { recordAudit } from './audit.service';
import { logger } from '../lib/logger';

/**
 * Upload contexts (plan 6.5): each says which file types it takes, the size limit from the frontend
 * configs, where it is stored, and which admin modules may use it. `modules` is the least-privilege
 * reading of "any assigned module": a Notices editor can upload notice attachments, not logos.
 */
export interface UploadContext {
  extensions: readonly string[];
  maxBytes: number;
  folder: string;
  /** null = Super Admin only */
  modules: readonly string[] | null;
}

const MB = 1024 * 1024;
const IMAGES = ['jpg', 'jpeg', 'png', 'webp'] as const;

export const UPLOAD_CONTEXTS = {
  photo: {
    extensions: IMAGES,
    maxBytes: 2 * MB,
    folder: 'people',
    modules: ['teachers', 'leadership'],
  },
  cover: { extensions: IMAGES, maxBytes: 2 * MB, folder: 'covers', modules: ['gallery', 'news'] },
  'gallery-image': {
    extensions: IMAGES,
    maxBytes: 3 * MB,
    folder: 'gallery',
    modules: ['gallery'],
  },
  logo: { extensions: [...IMAGES, 'svg'], maxBytes: 1 * MB, folder: 'branding', modules: null },
  attachment: {
    extensions: ['pdf', 'jpg', 'jpeg', 'png'],
    maxBytes: 5 * MB,
    folder: 'notices',
    modules: ['notices'],
  },
  'document-pdf': {
    extensions: ['pdf'],
    maxBytes: 10 * MB,
    folder: 'documents',
    modules: ['results', 'downloads'],
  },
} as const satisfies Record<string, UploadContext>;

export type UploadContextKey = keyof typeof UPLOAD_CONTEXTS;

/** The biggest limit: multer's hard cap (a context's own limit is checked after parsing). */
export const MAX_UPLOAD_BYTES = Math.max(...Object.values(UPLOAD_CONTEXTS).map((c) => c.maxBytes));

export const contextSchema = z.enum(
  Object.keys(UPLOAD_CONTEXTS) as [UploadContextKey, ...UploadContextKey[]],
  {
    errorMap: () => ({ message: 'invalid' }),
  },
);

const MIME_BY_EXT: Record<string, readonly string[]> = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  webp: ['image/webp'],
  pdf: ['application/pdf'],
  svg: ['image/svg+xml'],
};

const startsWith = (buf: Buffer, bytes: number[], offset = 0): boolean =>
  bytes.every((b, i) => buf[offset + i] === b);

/** The bytes must really be what the extension claims (a renamed .exe is not a PDF). */
function contentMatches(ext: string, buf: Buffer): boolean {
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return startsWith(buf, [0xff, 0xd8, 0xff]);
    case 'png':
      return startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'webp':
      return (
        startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case 'pdf':
      return startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case 'svg': {
      const text = buf.toString('utf8');
      return /<svg[\s>]/i.test(text);
    }
    default:
      return false;
  }
}

/** An SVG is XML that can carry script; the logo is served as an image, but refuse active content. */
function svgIsSafe(buf: Buffer): boolean {
  const text = buf.toString('utf8');
  return !/<script|<foreignObject|javascript:|\son\w+\s*=|<!ENTITY/i.test(text);
}

const fail = (status: number, code: string, field: string, detail: string): AppError =>
  new AppError(
    status,
    status === 413
      ? 'PAYLOAD_TOO_LARGE'
      : status === 415
        ? 'UNSUPPORTED_MEDIA_TYPE'
        : 'VALIDATION_ERROR',
    detail,
    [{ field, code }],
  );

export interface IncomingFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export function canUpload(admin: AuthAdmin, context: UploadContextKey): boolean {
  if (admin.role === 'SUPER_ADMIN') return true;
  const ctx: UploadContext = UPLOAD_CONTEXTS[context];
  return ctx.modules !== null && ctx.modules.some((m) => admin.modules.includes(m));
}

/** Validate and store one file, write the UPLOAD audit row, answer {name, url, size}. */
export async function uploadFile(
  contextKey: UploadContextKey,
  file: IncomingFile,
  admin: AuthAdmin,
): Promise<{ name: string; url: string; size: number }> {
  if (!canUpload(admin, contextKey)) throw errors.forbidden();
  const ctx: UploadContext = UPLOAD_CONTEXTS[contextKey];

  if (file.size === 0) throw fail(400, 'required', 'file', 'The file is empty.');
  const { base, ext } = splitName(file.originalname);
  if (!ctx.extensions.includes(ext))
    throw fail(
      415,
      'invalidType',
      'file',
      `Only ${ctx.extensions.join(', ')} files are allowed here.`,
    );
  if (file.size > ctx.maxBytes)
    throw fail(413, 'tooLarge', 'file', `The file is larger than ${ctx.maxBytes / MB} MB.`);
  const mimes = MIME_BY_EXT[ext] ?? [];
  if (!mimes.includes(file.mimetype.toLowerCase()))
    throw fail(415, 'invalidType', 'file', 'The file type does not match its extension.');
  if (!contentMatches(ext, file.buffer) || (ext === 'svg' && !svgIsSafe(file.buffer)))
    throw fail(
      415,
      'invalidType',
      'file',
      'The file content is not a valid ' + ext.toUpperCase() + ' file.',
    );

  const kind: FileKind = ext === 'pdf' ? 'raw' : 'image';
  const storage = getStorage();
  let stored;
  try {
    stored = await storage.put({
      buffer: file.buffer,
      folder: ctx.folder,
      filename: `${base}.${ext}`,
      kind,
    });
  } catch (err) {
    logger.error({ err }, 'Storage upload failed');
    throw new AppError(502, 'STORAGE_ERROR', 'The file could not be stored. Please try again.');
  }

  try {
    await prisma.$transaction((tx) => recordAudit(tx, admin, 'UPLOAD', 'File', stored.publicId));
  } catch (err) {
    // No audit row, no upload: do not leave an untracked file behind.
    await storage.delete(stored.url).catch(() => undefined);
    throw err;
  }

  // The name the admin sees is the one they chose, tidied (no path, no angle brackets).
  const name =
    file.originalname.split(/[\\/]/).pop()!.replace(/[<>]/g, '').trim().slice(0, 200) ||
    `${base}.${ext}`;
  return { name, url: stored.url, size: stored.size };
}
