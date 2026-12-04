import { ROOT_FOLDER, uniqueName } from './naming';
import type { ProbeResult, PutInput, StorageDriver, StoredFile } from './types';

export const MEMORY_URL_PREFIX = 'https://res.cloudinary.com/test-cloud/';

/**
 * In-memory driver for the test suite: the same contract as Cloudinary (URLs shaped like its
 * delivery URLs) with nothing leaving the process. Tests read `files` and `deleted`.
 */
export class MemoryDriver implements StorageDriver {
  readonly name = 'memory' as const;
  readonly files = new Map<string, Buffer>();
  readonly deleted: string[] = [];
  failDeletes = false;
  failPuts = false;

  async ping(): Promise<ProbeResult> {
    return { status: 'up' };
  }

  async put(input: PutInput): Promise<StoredFile> {
    if (this.failPuts) throw new Error('simulated storage failure');
    const publicId = `${ROOT_FOLDER}/${input.folder}/${uniqueName(input.filename, input.kind === 'raw')}`;
    const url = `${MEMORY_URL_PREFIX}${input.kind}/upload/v1/${publicId}`;
    this.files.set(url, input.buffer);
    return { url, publicId, size: input.buffer.length };
  }

  owns(url: string): boolean {
    return url.startsWith(MEMORY_URL_PREFIX) && url.includes('/upload/v1/smsc/');
  }

  async delete(url: string): Promise<void> {
    if (this.failDeletes) throw new Error('simulated storage failure');
    this.files.delete(url);
    this.deleted.push(url);
  }

  reset(): void {
    this.files.clear();
    this.deleted.length = 0;
    this.failDeletes = false;
    this.failPuts = false;
  }
}
