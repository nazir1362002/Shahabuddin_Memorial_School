import { v5 as uuidv5 } from 'uuid';

// Fixed namespace: the same mock id always maps to the same UUID, so the seed is idempotent
// and every reference (classId, albumId, categoryId...) keeps resolving after the remap.
const NAMESPACE = '6f0f4d3e-5a52-4d1e-9c1c-7b1f3f1a2c10';

export const KIND = {
  admin: 'admin',
  notice: 'notice',
  teacher: 'teacher',
  leadership: 'leadership',
  news: 'news',
  event: 'event',
  album: 'album',
  image: 'image',
  section: 'section',
  class: 'class',
  subject: 'subject',
  document: 'document',
  page: 'page',
  achievement: 'achievement',
  performance: 'performance',
  admissionEnquiry: 'admissionEnquiry',
  contactMessage: 'contactMessage',
} as const;

export type Kind = (typeof KIND)[keyof typeof KIND];

export const uid = (kind: Kind, mockId: string | number): string =>
  uuidv5(`${kind}:${mockId}`, NAMESPACE);
