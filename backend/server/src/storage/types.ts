export interface ProbeResult {
  status: 'up' | 'down' | 'unconfigured';
  detail?: string;
}

/** Cloudinary stores images as "image" and PDFs as "raw" (bytes untouched, plan 6.5). */
export type FileKind = 'image' | 'raw';

export interface PutInput {
  buffer: Buffer;
  /** Folder under the storage root, e.g. "notices" -> smsc/notices. */
  folder: string;
  /** Already sanitised original name; its base becomes the readable part of the stored name. */
  filename: string;
  kind: FileKind;
}

export interface StoredFile {
  url: string;
  publicId: string;
  size: number;
}

/**
 * Storage adapter (plan 4.2): one interface, a Cloudinary implementation for every environment and a
 * local-disk driver for offline development. `delete` takes the public URL, so rows only need to keep
 * the URL; `owns` says whether a URL is one of ours (anything else is never touched).
 */
export interface StorageDriver {
  readonly name: 'cloudinary' | 'local' | 'memory';
  ping(): Promise<ProbeResult>;
  put(input: PutInput): Promise<StoredFile>;
  owns(url: string): boolean;
  delete(url: string): Promise<void>;
}
