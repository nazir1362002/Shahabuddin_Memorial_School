import request from 'supertest';
import { ASSIGNABLE_MODULES } from '../src/config/modules';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { MemoryDriver } from '../src/storage/memory.driver';
import { setStorage } from '../src/storage/storage';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';
import { truncateAll } from './helpers/db';
import { files } from './helpers/content';

const memory = new MemoryDriver();
setStorage(memory);

const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });
const URL_PATH = '/api/admin/uploads';
const MB = 1024 * 1024;

let superAuth: Record<string, string>;
const authFor = async (email: string, modules: string[]) =>
  bearer(tokenFor(await makeAdmin({ email, modules })));

beforeEach(async () => {
  await truncateAll();
  memory.reset();
  superAuth = bearer(
    tokenFor(
      await makeAdmin({
        email: 'super@test.example',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        modules: ['*'],
      }),
    ),
  );
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

const send = (
  auth: Record<string, string>,
  context: string | undefined,
  buffer: Buffer | undefined,
  filename = 'file.png',
  contentType = 'image/png',
) => {
  let req = request(app).post(URL_PATH).set(auth);
  if (context !== undefined) req = req.field('context', context);
  if (buffer) req = req.attach('file', buffer, { filename, contentType });
  return req;
};

describe('POST /api/admin/uploads: the happy path', () => {
  it('stores an image and answers exactly {name, url, size}', async () => {
    const res = await send(superAuth, 'photo', files.png(100), 'Rahim Photo.PNG');
    expect(res.status).toBe(201);
    expect(Object.keys(res.body).sort()).toEqual(['name', 'size', 'url']);
    expect(res.body.name).toBe('Rahim Photo.PNG');
    expect(res.body.size).toBe(100);
    expect(res.body.url).toContain('/image/upload/');
    expect(res.body.url).toContain('/smsc/people/rahim-photo-');
    expect(memory.files.has(res.body.url)).toBe(true);
    expect(memory.files.get(res.body.url)?.length).toBe(100);
  });

  it('stores a PDF as a raw file and keeps its extension', async () => {
    const res = await send(
      superAuth,
      'document-pdf',
      files.pdf(500),
      'Result 2026.pdf',
      'application/pdf',
    );
    expect(res.status).toBe(201);
    expect(res.body.url).toContain('/raw/upload/');
    expect(res.body.url).toMatch(/smsc\/documents\/result-2026-[0-9a-f]{8}\.pdf$/);
  });

  it('two uploads of the same name never collide', async () => {
    const a = await send(superAuth, 'photo', files.png(), 'same.png');
    const b = await send(superAuth, 'photo', files.png(), 'same.png');
    expect(a.body.url).not.toBe(b.body.url);
  });

  it('accepts jpg, jpeg, webp images and a safe SVG logo', async () => {
    expect((await send(superAuth, 'photo', files.jpg(), 'a.jpg', 'image/jpeg')).status).toBe(201);
    expect((await send(superAuth, 'photo', files.jpg(), 'a.jpeg', 'image/jpeg')).status).toBe(201);
    expect((await send(superAuth, 'cover', files.webp(), 'a.webp', 'image/webp')).status).toBe(201);
    expect((await send(superAuth, 'logo', files.svg(), 'logo.svg', 'image/svg+xml')).status).toBe(
      201,
    );
  });

  it('writes one UPLOAD audit row for the acting admin', async () => {
    const res = await send(superAuth, 'gallery-image', files.png(), 'g.png');
    expect(res.status).toBe(201);
    const logs = await prisma.auditLog.findMany();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toEqual(
      expect.objectContaining({ action: 'UPLOAD', entityType: 'File', adminName: 'Super Admin' }),
    );
    expect(res.body.url).toContain(logs[0].entityId);
  });

  it('strips angle brackets from the shown name', async () => {
    const res = await send(
      superAuth,
      'attachment',
      files.pdf(),
      'My <b>Notice.pdf',
      'application/pdf',
    );
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('My bNotice.pdf');
    expect(res.body.url).toMatch(/\/my-b-notice-[0-9a-f]{8}\.pdf$/);
  });
});

describe('POST /api/admin/uploads: who may upload what', () => {
  it('401 without a token', async () => {
    expect((await send({}, 'photo', files.png())).status).toBe(401);
  });

  it('each context needs one of its modules (403 otherwise, nothing stored)', async () => {
    const cases: Array<
      [context: string, module: string, buffer: Buffer, name: string, mime: string]
    > = [
      ['photo', 'teachers', files.png(), 'a.png', 'image/png'],
      ['photo', 'leadership', files.png(), 'a.png', 'image/png'],
      ['cover', 'gallery', files.png(), 'a.png', 'image/png'],
      ['cover', 'news', files.png(), 'a.png', 'image/png'],
      ['gallery-image', 'gallery', files.png(), 'a.png', 'image/png'],
      ['attachment', 'notices', files.pdf(), 'a.pdf', 'application/pdf'],
      ['document-pdf', 'results', files.pdf(), 'a.pdf', 'application/pdf'],
      ['document-pdf', 'downloads', files.pdf(), 'a.pdf', 'application/pdf'],
    ];
    let n = 0;
    for (const [context, module, buffer, name, mime] of cases) {
      n += 1;
      const allowed = await authFor(`ok${n}@test.example`, [module]);
      expect((await send(allowed, context, buffer, name, mime)).status).toBe(201);

      const others = ASSIGNABLE_MODULES.filter(
        (m) => m !== module && !cases.some((c) => c[0] === context && c[1] === m),
      );
      const denied = await authFor(`no${n}@test.example`, [...others]);
      const res = await send(denied, context, buffer, name, mime);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    expect(memory.files.size).toBe(cases.length); // only the allowed uploads were stored
  });

  it('a Content Admin with no module cannot upload anything', async () => {
    const none = await authFor('none@test.example', []);
    expect((await send(none, 'photo', files.png())).status).toBe(403);
  });

  it('the logo is Super Admin only, even with every module', async () => {
    const all = await authFor('all@test.example', [...ASSIGNABLE_MODULES]);
    expect((await send(all, 'logo', files.png())).status).toBe(403);
    expect((await send(superAuth, 'logo', files.png())).status).toBe(201);
  });
});

describe('POST /api/admin/uploads: validation', () => {
  it('needs a file and a known context (400)', async () => {
    const noFile = await send(superAuth, 'photo', undefined);
    expect(noFile.status).toBe(400);
    expect(noFile.body.error.details).toEqual([{ field: 'file', code: 'required' }]);

    const noContext = await send(superAuth, undefined, files.png());
    expect(noContext.body.error.details).toEqual([{ field: 'context', code: 'required' }]);

    const badContext = await send(superAuth, 'avatar', files.png());
    expect(badContext.status).toBe(400);
    expect(badContext.body.error.details).toEqual([{ field: 'context', code: 'invalid' }]);

    const json = await request(app).post(URL_PATH).set(superAuth).send({ context: 'photo' });
    expect(json.status).toBe(400);
    expect(memory.files.size).toBe(0);
  });

  it('rejects an empty file', async () => {
    const res = await send(superAuth, 'photo', Buffer.alloc(0));
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'file', code: 'required' }]);
  });

  it('rejects extensions the context does not take (415 invalidType)', async () => {
    const cases: Array<[string, string, Buffer, string, string]> = [
      ['photo', 'doc.pdf', files.pdf(), 'application/pdf', 'photo takes images only'],
      ['photo', 'a.svg', files.svg(), 'image/svg+xml', 'svg is for the logo only'],
      ['photo', 'a.gif', files.png(), 'image/gif', 'gif is not allowed'],
      ['attachment', 'a.webp', files.webp(), 'image/webp', 'notice attachments: pdf, jpg, png'],
      ['document-pdf', 'a.png', files.png(), 'image/png', 'documents are PDFs'],
      ['photo', 'run.exe', Buffer.from('MZ'), 'application/octet-stream', 'executables'],
      ['photo', 'noextension', files.png(), 'image/png', 'no extension'],
    ];
    for (const [context, name, buffer, mime] of cases) {
      const res = await send(superAuth, context, buffer, name, mime);
      expect(res.status).toBe(415);
      expect(res.body.error.details).toEqual([{ field: 'file', code: 'invalidType' }]);
    }
    expect(memory.files.size).toBe(0);
  });

  it('rejects a file whose bytes are not what its extension says', async () => {
    const png = await send(superAuth, 'photo', files.pdf(), 'fake.png', 'image/png');
    expect(png.status).toBe(415);
    const pdf = await send(superAuth, 'document-pdf', files.png(), 'fake.pdf', 'application/pdf');
    expect(pdf.status).toBe(415);
    const html = await send(
      superAuth,
      'attachment',
      Buffer.from('<html><script>alert(1)</script>'),
      'x.pdf',
      'application/pdf',
    );
    expect(html.status).toBe(415);
    expect(memory.files.size).toBe(0);
  });

  it('rejects a MIME type that does not match the extension', async () => {
    const res = await send(superAuth, 'photo', files.png(), 'a.png', 'text/html');
    expect(res.status).toBe(415);
    expect(res.body.error.details).toEqual([{ field: 'file', code: 'invalidType' }]);
  });

  it('rejects an SVG with script or event handlers', async () => {
    const bad = [
      files.svg('<script>alert(1)</script>'),
      files.svg('<rect onload="alert(1)" width="1" height="1"/>'),
      files.svg('<a href="javascript:alert(1)"><rect/></a>'),
      files.svg('<foreignObject><div/></foreignObject>'),
    ];
    for (const buffer of bad) {
      const res = await send(superAuth, 'logo', buffer, 'logo.svg', 'image/svg+xml');
      expect(res.status).toBe(415);
    }
    expect(memory.files.size).toBe(0);
  });

  it("enforces each context's size limit (413 tooLarge); the limit itself is allowed", async () => {
    const limits: Array<[string, number, Buffer, string, string]> = [
      ['photo', 2 * MB, files.png(2 * MB + 1), 'a.png', 'image/png'],
      ['gallery-image', 3 * MB, files.png(3 * MB + 1), 'a.png', 'image/png'],
      ['logo', 1 * MB, files.png(1 * MB + 1), 'a.png', 'image/png'],
      ['attachment', 5 * MB, files.pdf(5 * MB + 1), 'a.pdf', 'application/pdf'],
    ];
    for (const [context, , tooBig, name, mime] of limits) {
      const res = await send(superAuth, context, tooBig, name, mime);
      expect(res.status).toBe(413);
      expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(res.body.error.details).toEqual([{ field: 'file', code: 'tooLarge' }]);
    }
    expect(memory.files.size).toBe(0);

    const exact = await send(superAuth, 'logo', files.png(1 * MB), 'a.png', 'image/png');
    expect(exact.status).toBe(201);
  });

  it('answers 502 STORAGE_ERROR when the storage fails, with no audit row', async () => {
    memory.failPuts = true;
    const res = await send(superAuth, 'photo', files.png());
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('STORAGE_ERROR');
    expect(await prisma.auditLog.count()).toBe(0);
  });
});
