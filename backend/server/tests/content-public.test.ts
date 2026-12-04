import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { truncateAll } from './helpers/db';
import {
  bi,
  day,
  makeEvent,
  makeLeader,
  makeNews,
  makeNotice,
  makeTeacher,
  seedCategories,
} from './helpers/content';

const app = createApp();
const NOT_A_ROW = '99999999-9999-4999-8999-999999999999';

beforeAll(async () => {
  await truncateAll();
  await seedCategories();
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

describe('public notices', () => {
  let n1: { id: string };
  let n2: { id: string };
  let draft: { id: string };

  beforeAll(async () => {
    n1 = await makeNotice({
      title: bi('Annual Exam Routine', 'বার্ষিক পরীক্ষার রুটিন'),
      body: bi('Collect your admit card.', 'প্রবেশপত্র সংগ্রহ করুন।'),
      categoryId: 'exam',
      date: day('2026-11-10'),
      attachment: {
        name: 'routine.pdf',
        url: 'https://res.cloudinary.com/x/raw/upload/routine.pdf',
        size: 1200,
        publicId: 'smsc/notices/routine',
      },
    });
    n2 = await makeNotice({
      title: bi('Admission 2027', 'ভর্তি ২০২৭'),
      categoryId: 'admission',
      date: day('2026-11-08'),
    });
    draft = await makeNotice({
      title: bi('Secret Draft Notice', 'গোপন খসড়া'),
      categoryId: 'exam',
      date: day('2026-11-12'),
      status: 'DRAFT',
    });
  });

  it('lists published notices only, newest first, as a plain array with X-Total-Count', async () => {
    const res = await request(app).get('/api/notices');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.map((n: { id: string }) => n.id)).toEqual([n1.id, n2.id]);
    expect(res.headers['x-total-count']).toBe('2');
    expect(JSON.stringify(res.body)).not.toContain(draft.id);
  });

  it('returns the exact mock shape and never the storage publicId', async () => {
    const res = await request(app).get(`/api/notices/${n1.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: n1.id,
      title: { en: 'Annual Exam Routine', bn: 'বার্ষিক পরীক্ষার রুটিন' },
      body: { en: 'Collect your admit card.', bn: 'প্রবেশপত্র সংগ্রহ করুন।' },
      categoryId: 'exam',
      date: '2026-11-10',
      attachment: {
        name: 'routine.pdf',
        url: 'https://res.cloudinary.com/x/raw/upload/routine.pdf',
        size: 1200,
      },
      status: 'PUBLISHED',
    });
  });

  it('answers 404 for a draft, an unknown id and a malformed id (NFR-008)', async () => {
    for (const id of [draft.id, NOT_A_ROW, 'not-a-uuid']) {
      const res = await request(app).get(`/api/notices/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });

  it('ignores a status filter: drafts cannot be asked for', async () => {
    const res = await request(app).get('/api/notices?status=DRAFT');
    expect(res.status).toBe(200);
    expect(res.body.map((n: { id: string }) => n.id)).not.toContain(draft.id);
  });

  it('searches title and body in both languages, never finds drafts', async () => {
    const ids = async (q: string): Promise<string[]> =>
      (await request(app).get('/api/notices').query({ q })).body.map((n: { id: string }) => n.id);

    expect(await ids('routine')).toEqual([n1.id]); // English title
    expect(await ids('ROUTINE')).toEqual([n1.id]); // case-insensitive
    expect(await ids('বার্ষিক')).toEqual([n1.id]); // Bangla title
    expect(await ids('admit card')).toEqual([n1.id]); // English body
    expect(await ids('secret')).toEqual([]); // a draft title
  });

  it('treats search text as plain text (LIKE wildcards and SQL are inert)', async () => {
    const ids = async (q: string): Promise<string[]> =>
      (await request(app).get('/api/notices').query({ q })).body.map((n: { id: string }) => n.id);

    expect(await ids('%')).toEqual([]);
    expect(await ids('_')).toEqual([]);
    expect(await ids("'; DROP TABLE notices; --")).toEqual([]);
    expect(await prisma.notice.count()).toBe(3);
  });

  it('filters by category and paginates', async () => {
    const byCategory = await request(app).get('/api/notices?categoryId=admission');
    expect(byCategory.body.map((n: { id: string }) => n.id)).toEqual([n2.id]);

    const first = await request(app).get('/api/notices?limit=1');
    expect(first.body.map((n: { id: string }) => n.id)).toEqual([n1.id]);
    expect(first.headers['x-total-count']).toBe('2');

    const second = await request(app).get('/api/notices?limit=1&page=2');
    expect(second.body.map((n: { id: string }) => n.id)).toEqual([n2.id]);
  });

  it('rejects malformed query parameters with the error envelope', async () => {
    const res = await request(app).get('/api/notices?limit=abc');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('public notice categories', () => {
  it('lists every category in the order the notice filter shows them', async () => {
    const res = await request(app).get('/api/notice-categories');
    expect(res.status).toBe(200);
    expect(res.body.map((c: { id: string }) => c.id)).toEqual([
      'general',
      'exam',
      'admission',
      'holiday',
      'event',
    ]);
    expect(res.body[0]).toEqual({ id: 'general', name: { en: 'General', bn: 'সাধারণ' } });
  });

  it('has a detail route by slug and 404s for an unknown slug', async () => {
    expect((await request(app).get('/api/notice-categories/exam')).status).toBe(200);
    expect((await request(app).get('/api/notice-categories/nope')).status).toBe(404);
  });
});

describe('public news and events', () => {
  let published: { id: string };
  let draftNews: { id: string };
  let event: { id: string };
  let draftEvent: { id: string };

  beforeAll(async () => {
    published = await makeNews({
      title: bi('Science Fair', 'বিজ্ঞান মেলা'),
      summary: bi('We won', 'আমরা জিতেছি'),
      date: day('2026-11-06'),
    });
    await makeNews({ title: bi('Older news', 'পুরনো সংবাদ'), date: day('2026-10-01') });
    draftNews = await makeNews({
      title: bi('Hidden news', 'লুকানো'),
      status: 'DRAFT',
      date: day('2026-11-20'),
    });
    event = await makeEvent({
      title: bi('Sports Day', 'ক্রীড়া দিবস'),
      location: bi('School ground', 'স্কুল মাঠ'),
    });
    draftEvent = await makeEvent({ title: bi('Hidden event', 'লুকানো'), status: 'DRAFT' });
  });

  it('lists published news newest first and never a draft', async () => {
    const res = await request(app).get('/api/news');
    expect(res.status).toBe(200);
    expect(res.body.map((n: { title: { en: string } }) => n.title.en)).toEqual([
      'Science Fair',
      'Older news',
    ]);
    expect(res.headers['x-total-count']).toBe('2');
  });

  it('returns the news shape with date, image and complete {en, bn} objects', async () => {
    const res = await request(app).get(`/api/news/${published.id}`);
    expect(res.body).toEqual({
      id: published.id,
      title: { en: 'Science Fair', bn: 'বিজ্ঞান মেলা' },
      summary: { en: 'We won', bn: 'আমরা জিতেছি' },
      body: { en: '', bn: '' },
      image: null,
      date: '2026-11-06',
      status: 'PUBLISHED',
    });
  });

  it('returns the event shape with eventDate and location', async () => {
    const res = await request(app).get(`/api/events/${event.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: event.id,
      eventDate: '2026-12-16',
      location: { en: 'School ground', bn: 'স্কুল মাঠ' },
      status: 'PUBLISHED',
    });
  });

  it('404s on draft news and draft events', async () => {
    expect((await request(app).get(`/api/news/${draftNews.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/events/${draftEvent.id}`)).status).toBe(404);
    expect(
      (
        await request(app)
          .get('/api/events')
          .then((r) => r.body)
      ).map((e: { id: string }) => e.id),
    ).toEqual([event.id]);
  });

  it('searches news by title or summary in either language', async () => {
    const find = async (q: string) =>
      (await request(app).get('/api/news').query({ q })).body.length;
    expect(await find('science')).toBe(1);
    expect(await find('বিজ্ঞান')).toBe(1);
    expect(await find('we won')).toBe(1);
    expect(await find('hidden')).toBe(0);
  });
});

describe('public teachers', () => {
  beforeAll(async () => {
    await makeTeacher({
      name: bi('Zahid Staff', 'জাহিদ'),
      designation: bi('Office Assistant', 'অফিস সহকারী'),
      position: 'staff',
    });
    await makeTeacher({ name: bi('Abdul Karim', 'আব্দুল করিম'), position: 'teacher' });
    await makeTeacher({
      name: bi('Rahima Akter', 'রহিমা আক্তার'),
      designation: bi('Headteacher', 'প্রধান শিক্ষক'),
      position: 'headmaster',
    });
    await makeTeacher({ name: bi('Draft Teacher', 'খসড়া'), status: 'DRAFT' });
  });

  it('lists published people: headmaster first, then teachers, then staff', async () => {
    const res = await request(app).get('/api/teachers');
    expect(res.body.map((t: { name: { en: string } }) => t.name.en)).toEqual([
      'Rahima Akter',
      'Abdul Karim',
      'Zahid Staff',
    ]);
    expect(res.headers['x-total-count']).toBe('3');
  });

  it('derives type from position and keeps the mock fields', async () => {
    const res = await request(app).get('/api/teachers');
    const [head, teacher, staff] = res.body;
    expect(head).toMatchObject({
      type: 'teacher',
      position: 'headmaster',
      bio: { en: '', bn: '' },
      photo: null,
      status: 'PUBLISHED',
    });
    expect(teacher.type).toBe('teacher');
    expect(staff).toMatchObject({ type: 'staff', position: 'staff' });
  });

  it('filters by type', async () => {
    const staff = await request(app).get('/api/teachers?type=staff');
    expect(staff.body.map((t: { position: string }) => t.position)).toEqual(['staff']);
    const teachers = await request(app).get('/api/teachers?type=teacher');
    expect(teachers.body.map((t: { position: string }) => t.position)).toEqual([
      'headmaster',
      'teacher',
    ]);
    expect((await request(app).get('/api/teachers?type=bogus')).status).toBe(400);
  });
});

describe('public leadership members', () => {
  let draftLeader: { id: string };

  beforeAll(async () => {
    await makeLeader({
      name: bi('Board Member', 'বোর্ড সদস্য'),
      hierarchyLevel: 2,
      displayOrder: 1,
    });
    await makeLeader({ name: bi('Vice Chair', 'ভাইস চেয়ার'), hierarchyLevel: 1, displayOrder: 2 });
    await makeLeader({ name: bi('Chairman', 'চেয়ারম্যান'), hierarchyLevel: 1, displayOrder: 1 });
    draftLeader = await makeLeader({ name: bi('Draft Leader', 'খসড়া'), status: 'DRAFT' });
  });

  it('orders by hierarchy level then display order and returns both as strings', async () => {
    const res = await request(app).get('/api/leadership-members');
    expect(res.body.map((l: { name: { en: string } }) => l.name.en)).toEqual([
      'Chairman',
      'Vice Chair',
      'Board Member',
    ]);
    expect(res.body[0]).toMatchObject({
      hierarchyLevel: '1',
      displayOrder: '1',
      photo: '/assets/leader.jpg',
      status: 'PUBLISHED',
    });
  });

  it('404s on a draft leader', async () => {
    expect((await request(app).get(`/api/leadership-members/${draftLeader.id}`)).status).toBe(404);
  });
});
