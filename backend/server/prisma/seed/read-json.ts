import fs from 'node:fs';

/**
 * Decodes a text file that may be UTF-8 (with or without BOM) or UTF-16 (LE/BE, with or without
 * BOM). Windows tools sometimes save JSON as UTF-16, which is why some mock files looked "binary".
 */
export function decodeText(buf: Buffer): string {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8');
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le');
  }
  if (buf.length >= 4 && buf[0] === 0xfe && buf[1] === 0xff) {
    const body = Buffer.from(buf.subarray(2, buf.length - ((buf.length - 2) % 2)));
    return body.swap16().toString('utf16le');
  }
  // UTF-16LE without BOM: ASCII characters alternate with zero bytes.
  if (buf.length >= 4 && buf[0] !== 0 && buf[1] === 0 && buf[2] !== 0 && buf[3] === 0) {
    return buf.toString('utf16le');
  }
  return buf.toString('utf8');
}

export function readJsonFile<T = unknown>(file: string): T {
  return JSON.parse(decodeText(fs.readFileSync(file))) as T;
}
