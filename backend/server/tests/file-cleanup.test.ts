import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { MemoryDriver } from '../src/storage/memory.driver';
import { setStorage } from '../src/storage/storage';
import { bearer, makeAdmin, tokenFor } from './helpers/auth';
import { truncateAll } from './helpers/db';
import {
  bi,
  files,
  makeAlbum,
  makeImage,
  makeLeader,
  makeNews,
  makeNotice,
  makeResource,
  makeTeacher,
  seedCategories,
} from './helpers/content';

const memory = new MemoryDriver();
setStorage(memory);
const app = createApp({ loginLimits: { perMinutePerIp: 1000, perHourPerAccount: 1000 } });

let superAuth: Record<string, string>;

beforeEach(async () => {
  await truncateAll();
  memory.reset();
  await seedCategories();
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

/** Put a file into the (fake) storage the way an upload would and return its public URL. */
async function stored(name = 'a.png', kind: 'image' | 'raw' = 'image'): Promise<string> {
  const buffer = kind === 'raw' ? files.pdf() : files.png();
  return (await memory.put({ buffer, folder: 'test', filename: name, kind })).url;
}
const pdfRef = (url: string) => ({ name: 'doc.pdf', url, size: 64 });

describe('stored files are released when nothing uses them any more', () => {
  it('a replaced photo is deleted, the new one is kept', async () => {
    const oldUrl = await stored('old.png');
    const newUrl = await stored('new.png');
    const teacher = await makeTeacher({ photo: oldUrl });
    const res = await request(app)
      .patch(`/api/admin/teachers/${teacher.id}`)
      .set(superAuth)
      .send({ photo: newUrl });
    expect(res.status).toBe(200);
    expect(memory.deleted).toEqual([oldUrl]);
    expect(memory.files.has(newUrl)).toBe(true);
    expect(memory.files.has(oldUrl)).toBe(false);
  });

  it('a cleared photo is deleted', async () => {
    const url = await stored();
    const teacher = await makeTeacher({ photo: url });
    await request(app)
      .patch(`/api/admin/teachers/${teacher.id}`)
      .set(superAuth)
      .send({ photo: '' })
      .expect(200);
    expect(memory.deleted).toEqual([url]);
  });

  it('re-sending the same URL deletes nothing', async () => {
    const url = await stored();
    const teacher = await makeTeacher({ photo: url });
    await request(app)
      .patch(`/api/admin/teachers/${teacher.id}`)
      .set(superAuth)
      .send({ photo: url, designation: bi('Senior', 'জ্যেষ্ঠ') })
      .expect(200);
    expect(memory.deleted).toEqual([]);
    expect(memory.files.has(url)).toBe(true);
  });

  it('deleting the row deletes its file', async () => {
    const url = await stored();
    const teacher = await makeTeacher({ photo: url });
    await request(app).delete(`/api/admin/teachers/${teacher.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([url]);
  });

  it('works for every entity that holds a file (leadership photo, news image)', async () => {
    const photo = await stored('leader.png');
    const image = await stored('news.png');
    const leader = await makeLeader({ photo });
    const news = await makeNews({ image });
    await request(app)
      .delete(`/api/admin/leadership-members/${leader.id}`)
      .set(superAuth)
      .expect(200);
    await request(app).delete(`/api/admin/news/${news.id}`).set(superAuth).expect(200);
    expect(memory.deleted.sort()).toEqual([image, photo].sort());
  });

  it('a file shared by two rows survives until the last one lets go', async () => {
    const url = await stored();
    const a = await makeTeacher({ photo: url });
    const b = await makeTeacher({ photo: url, name: bi('B', 'বি') });
    await request(app).delete(`/api/admin/teachers/${a.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([]);
    expect(memory.files.has(url)).toBe(true);
    await request(app).delete(`/api/admin/teachers/${b.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([url]);
  });

  it('a file used by a different kind of row is not deleted either', async () => {
    const url = await stored();
    const teacher = await makeTeacher({ photo: url });
    await makeNews({ image: url });
    await request(app).delete(`/api/admin/teachers/${teacher.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([]);
  });

  it('notice attachments: removed with the attachment and with the notice', async () => {
    const first = await stored('n1.pdf', 'raw');
    const second = await stored('n2.pdf', 'raw');
    const notice = await makeNotice({ attachment: pdfRef(first) });

    await request(app)
      .patch(`/api/admin/notices/${notice.id}`)
      .set(superAuth)
      .send({ attachment: pdfRef(second) })
      .expect(200);
    expect(memory.deleted).toEqual([first]);

    await request(app)
      .patch(`/api/admin/notices/${notice.id}`)
      .set(superAuth)
      .send({ attachment: null })
      .expect(200);
    expect(memory.deleted).toEqual([first, second]);

    const third = await stored('n3.pdf', 'raw');
    const other = await makeNotice({ attachment: pdfRef(third) });
    await request(app).delete(`/api/admin/notices/${other.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([first, second, third]);
  });

  it('documents: replacing and deleting the PDF', async () => {
    const first = await stored('d1.pdf', 'raw');
    const second = await stored('d2.pdf', 'raw');
    const doc = await makeResource({ file: pdfRef(first) });
    await request(app)
      .patch(`/api/admin/documents/${doc.id}`)
      .set(superAuth)
      .send({ file: pdfRef(second) })
      .expect(200);
    expect(memory.deleted).toEqual([first]);
    await request(app).delete(`/api/admin/documents/${doc.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([first, second]);
  });

  it('gallery: deleting an album removes its cover and every image file', async () => {
    const cover = await stored('cover.png');
    const one = await stored('1.png');
    const two = await stored('2.png');
    const album = await makeAlbum({ cover });
    await makeImage(album.id, { src: one });
    await makeImage(album.id, { src: two });
    await request(app).delete(`/api/admin/gallery/albums/${album.id}`).set(superAuth).expect(200);
    expect(memory.deleted.sort()).toEqual([cover, one, two].sort());
    expect(await prisma.galleryImage.count()).toBe(0);
  });

  it('gallery: replacing and deleting one image, and swapping an album cover', async () => {
    const cover = await stored('cover.png');
    const newCover = await stored('cover2.png');
    const src = await stored('1.png');
    const src2 = await stored('2.png');
    const album = await makeAlbum({ cover });
    const image = await makeImage(album.id, { src });

    await request(app)
      .patch(`/api/admin/gallery/albums/${album.id}`)
      .set(superAuth)
      .send({ cover: newCover })
      .expect(200);
    await request(app)
      .patch(`/api/admin/gallery/images/${image.id}`)
      .set(superAuth)
      .send({ src: src2 })
      .expect(200);
    expect(memory.deleted).toEqual([cover, src]);
    await request(app).delete(`/api/admin/gallery/images/${image.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([cover, src, src2]);
    expect(memory.files.has(newCover)).toBe(true);
  });

  it('site settings: a replaced logo is deleted; the bundled default never is', async () => {
    const logo = await stored('logo.png');
    const body = {
      schoolName: bi('SMSC', 'এসএমএসসি'),
      phone: '01919-047760',
      email: 'info@smscjp.com',
    };
    await request(app).put('/api/admin/site-settings').set(superAuth).send(body).expect(200); // default logo
    expect(memory.deleted).toEqual([]);
    await request(app).put('/api/admin/site-settings').set(superAuth).send({ logo }).expect(200);
    expect(memory.deleted).toEqual([]); // the bundled /assets logo is not ours to delete
    await request(app)
      .put('/api/admin/site-settings')
      .set(superAuth)
      .send({ logo: '/assets/school_logo.jpg' })
      .expect(200);
    expect(memory.deleted).toEqual([logo]);
  });

  it('never touches files it does not own (bundled assets, other sites)', async () => {
    const teacher = await makeTeacher({ photo: '/assets/teacher.jpg' });
    const other = await makeTeacher({
      photo: 'https://example.com/photo.jpg',
      name: bi('B', 'বি'),
    });
    const ours = await makeTeacher({
      photo: 'https://res.cloudinary.com/someone-else/image/upload/v1/smsc/x.png',
      name: bi('C', 'সি'),
    });
    for (const t of [teacher, other, ours])
      await request(app).delete(`/api/admin/teachers/${t.id}`).set(superAuth).expect(200);
    expect(memory.deleted).toEqual([]);
  });

  it('a failed request deletes nothing', async () => {
    const url = await stored();
    const teacher = await makeTeacher({ photo: url });
    const bad = await request(app)
      .patch(`/api/admin/teachers/${teacher.id}`)
      .set(superAuth)
      .send({ photo: 'javascript:alert(1)' });
    expect(bad.status).toBe(400);
    const missing = await request(app)
      .delete('/api/admin/teachers/99999999-9999-4999-8999-999999999999')
      .set(superAuth);
    expect(missing.status).toBe(404);
    expect(memory.deleted).toEqual([]);
    expect(memory.files.has(url)).toBe(true);
  });

  it('a storage failure never fails the request: the data change stands', async () => {
    const url = await stored();
    const teacher = await makeTeacher({ photo: url });
    memory.failDeletes = true;
    const res = await request(app).delete(`/api/admin/teachers/${teacher.id}`).set(superAuth);
    expect(res.status).toBe(200);
    expect(await prisma.teacher.count()).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'DELETE' } })).toBe(1);
    expect(memory.files.has(url)).toBe(true); // left behind for manual cleanup, logged as a warning
  });
});

describe('upload then attach, end to end', () => {
  it('upload a photo, save it on a teacher, replace it: the first file is removed', async () => {
    const up = async (name: string) =>
      (
        await request(app)
          .post('/api/admin/uploads')
          .set(superAuth)
          .field('context', 'photo')
          .attach('file', files.png(), { filename: name, contentType: 'image/png' })
      ).body as { name: string; url: string; size: number };

    const first = await up('first.png');
    const created = await request(app)
      .post('/api/admin/teachers')
      .set(superAuth)
      .send({
        name: bi('Karim', 'করিম'),
        designation: bi('Teacher', 'শিক্ষক'),
        photo: first.url,
      });
    expect(created.status).toBe(201);
    expect(created.body.photo).toBe(first.url);

    const second = await up('second.png');
    await request(app)
      .patch(`/api/admin/teachers/${created.body.id}`)
      .set(superAuth)
      .send({ photo: second.url })
      .expect(200);
    expect(memory.files.has(first.url)).toBe(false);
    expect(memory.files.has(second.url)).toBe(true);
  });
});
