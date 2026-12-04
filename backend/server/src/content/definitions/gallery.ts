import { z } from 'zod';
import {
  assetUrl,
  bilingualNullable,
  bilingualOrNull,
  readBilingual,
  statusField,
} from '../common';
import { errors } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { createContentEngine, type ContentDef, type Delegate, type Row } from '../engine';

export const GALLERY_CATEGORIES = ['sports', 'academic', 'cultural', 'campus'] as const;

const invalid = { errorMap: () => ({ message: 'invalid' }) };

/* ---------- albums (draft / publish) ---------- */

const albumDef: ContentDef = {
  entityType: 'GalleryAlbum',
  fileUrls: (r: Row) => [(r.cover as string | null) ?? null],
  // Deleting an album takes its images with it (ON DELETE CASCADE), so their files go too.
  async cascadeFileUrls(tx, id) {
    const images = await tx.galleryImage.findMany({
      where: { albumId: id },
      select: { src: true },
    });
    return images.map((i) => i.src);
  },
  table: 'gallery_albums',
  searchColumns: ["title->>'en'", "title->>'bn'"],
  hasStatus: true,
  model: (c) => c.galleryAlbum as unknown as Delegate,
  orderBy: [{ createdAt: 'asc' }],
  schema: z.object({
    title: bilingualNullable(200),
    category: z.enum(GALLERY_CATEGORIES, invalid).optional(),
    cover: assetUrl,
    status: statusField,
  }),
  requiredFields: ['category'],
  requiredBilingual: ['title'],
  filters: {
    shape: { category: z.enum(GALLERY_CATEGORIES, invalid).optional() },
    where: (f) => (f.category ? { category: f.category } : {}),
  },

  toApi: (r: Row) => ({
    id: r.id,
    title: readBilingual(r.title as never),
    category: r.category,
    cover: r.cover ?? null,
    status: r.status,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.category !== undefined) data.category = input.category;
    if (input.cover !== undefined) data.cover = input.cover;
    return data;
  },
};

/* ---------- images (no status: they follow their album, plan 5.1 / 7.1) ---------- */

const imageDef: ContentDef = {
  entityType: 'GalleryImage',
  fileUrls: (r: Row) => [(r.src as string | null) ?? null],
  table: 'gallery_images',
  searchColumns: ["caption->>'en'", "caption->>'bn'"],
  hasStatus: false,
  model: (c) => c.galleryImage as unknown as Delegate,
  orderBy: [{ createdAt: 'asc' }],
  schema: z.object({
    albumId: z.string({ invalid_type_error: 'invalid' }).uuid('invalid').optional(),
    caption: bilingualNullable(300),
    src: assetUrl,
  }),
  requiredFields: ['albumId', 'src'],
  requiredBilingual: [], // the caption is optional
  filters: {
    shape: { albumId: z.string().uuid('invalid').optional() },
    where: (f) => (f.albumId ? { albumId: f.albumId } : {}),
  },
  // Public reads only see images of PUBLISHED albums: the join is part of the query.
  publicWhere: { album: { status: 'PUBLISHED' } },

  async checkRefs(tx, input) {
    if (typeof input.albumId !== 'string') return;
    const found = await tx.galleryAlbum.findUnique({ where: { id: input.albumId } });
    if (!found) throw errors.validation([{ field: 'albumId', code: 'invalid' }]);
  },

  toApi: (r: Row) => ({
    id: r.id,
    albumId: r.albumId,
    caption: readBilingual(r.caption as never),
    src: r.src,
  }),

  toDb(input) {
    const data: Record<string, unknown> = {};
    if (input.albumId !== undefined) data.albumId = input.albumId;
    if (input.caption !== undefined)
      data.caption = bilingualOrNull(input.caption as { en: string; bn: string });
    if (input.src !== undefined) data.src = input.src;
    return data;
  },
};

export const albumsEngine = createContentEngine(albumDef);
export const imagesEngine = createContentEngine(imageDef);

/** The public album page: the album plus its images (plan 6.2). Draft album -> 404. */
export async function publicAlbumWithImages(id: string): Promise<Record<string, unknown>> {
  const album = await albumsEngine.publicGet(id);
  const images = await prisma.galleryImage.findMany({
    where: { albumId: id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return { ...album, images: images.map((r) => imageDef.toApi(r as unknown as Row)) };
}
