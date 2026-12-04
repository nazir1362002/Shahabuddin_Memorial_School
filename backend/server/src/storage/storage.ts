import { env } from '../config/env';
import { CloudinaryDriver } from './cloudinary.driver';
import { LocalDriver } from './local.driver';
import type { StorageDriver } from './types';

export type { ProbeResult, StorageDriver, FileKind, PutInput, StoredFile } from './types';

export function createStorage(): StorageDriver {
  return env.STORAGE_DRIVER === 'local'
    ? new LocalDriver(env.STORAGE_LOCAL_DIR)
    : new CloudinaryDriver(env.CLOUDINARY_URL);
}

let current: StorageDriver = createStorage();

/** The active driver. Call it at use time (not at import time) so tests can swap it. */
export const getStorage = (): StorageDriver => current;

/** Tests only: replace the driver (e.g. with the in-memory one). */
export function setStorage(driver: StorageDriver): void {
  current = driver;
}
