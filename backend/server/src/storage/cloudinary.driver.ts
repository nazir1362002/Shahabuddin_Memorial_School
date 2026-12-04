import { v2 as cloudinary } from 'cloudinary';
import { ROOT_FOLDER, uniqueName } from './naming';
import type { ProbeResult, PutInput, StorageDriver, StoredFile } from './types';

/** Parts of a Cloudinary delivery URL we need to delete the object again. */
export function parseCloudinaryUrl(
  url: string,
  cloudName: string,
): { publicId: string; resourceType: 'image' | 'raw' } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') return null;
  // /<cloud>/<image|raw>/upload/[v123/]<public id>
  const match = /^\/([^/]+)\/(image|raw)\/upload\/(?:v\d+\/)?(.+)$/.exec(parsed.pathname);
  if (!match || match[1] !== cloudName) return null;
  const [, , resourceType, rest] = match;
  let publicId = decodeURIComponent(rest);
  if (!publicId.startsWith(`${ROOT_FOLDER}/`) || publicId.includes('..')) return null;
  // Images are addressed without their extension; raw files keep it in the public id.
  if (resourceType === 'image') publicId = publicId.replace(/\.[A-Za-z0-9]+$/, '');
  return { publicId, resourceType: resourceType as 'image' | 'raw' };
}

export class CloudinaryDriver implements StorageDriver {
  readonly name = 'cloudinary' as const;
  private configured = false;
  private configError: string | null = null;
  private cloudName = '';

  /** @param url cloudinary://API_KEY:API_SECRET@CLOUD_NAME */
  constructor(url: string | undefined) {
    if (!url) return;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'cloudinary:') throw new Error('wrong scheme');
      this.cloudName = parsed.hostname;
      cloudinary.config({
        cloud_name: parsed.hostname,
        api_key: decodeURIComponent(parsed.username),
        api_secret: decodeURIComponent(parsed.password),
        secure: true,
      });
      this.configured = true;
    } catch {
      // Never echo the URL: it contains the API secret.
      this.configError = 'CLOUDINARY_URL is not a valid cloudinary:// URL';
    }
  }

  async ping(): Promise<ProbeResult> {
    if (this.configError) return { status: 'down', detail: this.configError };
    if (!this.configured) return { status: 'unconfigured', detail: 'CLOUDINARY_URL is not set' };
    try {
      await cloudinary.api.ping();
      return { status: 'up' };
    } catch (err) {
      const message = (err as { error?: { message?: string }; message?: string })?.error?.message;
      return { status: 'down', detail: message ?? 'Cloudinary ping failed' };
    }
  }

  private requireConfigured(): void {
    if (!this.configured) throw new Error('Cloudinary is not configured (set CLOUDINARY_URL).');
  }

  async put(input: PutInput): Promise<StoredFile> {
    this.requireConfigured();
    // Raw files (PDFs) keep their extension in the public id; images get theirs from Cloudinary.
    const publicId = `${ROOT_FOLDER}/${input.folder}/${uniqueName(input.filename, input.kind === 'raw')}`;
    const result = await new Promise<{ secure_url: string; public_id: string; bytes: number }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { public_id: publicId, resource_type: input.kind, overwrite: false },
          (err, res) =>
            err || !res ? reject(err ?? new Error('Empty Cloudinary response')) : resolve(res),
        );
        stream.end(input.buffer);
      },
    );
    return { url: result.secure_url, publicId: result.public_id, size: result.bytes };
  }

  owns(url: string): boolean {
    return this.configured && parseCloudinaryUrl(url, this.cloudName) !== null;
  }

  async delete(url: string): Promise<void> {
    this.requireConfigured();
    const target = parseCloudinaryUrl(url, this.cloudName);
    if (!target) return;
    await cloudinary.uploader.destroy(target.publicId, {
      resource_type: target.resourceType,
      invalidate: true,
    });
  }
}
