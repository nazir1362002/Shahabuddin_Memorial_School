import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT_FOLDER, uniqueName } from './naming';
import type { ProbeResult, PutInput, StorageDriver, StoredFile } from './types';

export const LOCAL_URL_PREFIX = '/uploads/';

/** Offline development only. Never durable: the hosting platform's disk is ephemeral. */
export class LocalDriver implements StorageDriver {
  readonly name = 'local' as const;

  constructor(private readonly dir: string) {}

  async ping(): Promise<ProbeResult> {
    try {
      const target = path.resolve(this.dir);
      await fs.mkdir(target, { recursive: true });
      await fs.access(target, fs.constants.W_OK);
      return { status: 'up' };
    } catch {
      return { status: 'down', detail: 'Local upload directory is not writable' };
    }
  }

  async put(input: PutInput): Promise<StoredFile> {
    const name = uniqueName(input.filename, true);
    const relative = `${input.folder}/${name}`;
    const target = path.resolve(this.dir, input.folder, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, input.buffer);
    return {
      url: `${LOCAL_URL_PREFIX}${relative}`,
      publicId: `${ROOT_FOLDER}/${relative}`,
      size: input.buffer.length,
    };
  }

  private resolveUrl(url: string): string | null {
    if (!url.startsWith(LOCAL_URL_PREFIX)) return null;
    const root = path.resolve(this.dir);
    const target = path.resolve(root, url.slice(LOCAL_URL_PREFIX.length));
    return target.startsWith(root + path.sep) ? target : null; // no ../ escapes
  }

  owns(url: string): boolean {
    return this.resolveUrl(url) !== null;
  }

  async delete(url: string): Promise<void> {
    const target = this.resolveUrl(url);
    if (target) await fs.rm(target, { force: true });
  }
}
