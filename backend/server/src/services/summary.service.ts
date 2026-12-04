import type { AssignableModule } from '../config/modules';
import { serializeAuditLog } from '../lib/serializers';
import { prisma } from '../lib/prisma';
import type { AuthAdmin } from '../middleware/authenticate';

export interface Counts {
  total: number;
  published: number;
  draft: number;
}

type StatusGroups = Array<{ status: string; _count: { _all: number } }>;

function sumCounts(...groups: StatusGroups[]): Counts {
  const counts: Counts = { total: 0, published: 0, draft: 0 };
  for (const row of groups.flat()) {
    const n = row._count._all;
    counts.total += n;
    if (row.status === 'PUBLISHED') counts.published += n;
    else if (row.status === 'DRAFT') counts.draft += n;
  }
  return counts;
}

/**
 * Dashboard numbers (FR-021), scoped to the modules the caller may use: a module the admin
 * cannot access is simply absent from the response. Recent activity is for Super Admins only.
 */
export async function getSummary(admin: AuthAdmin): Promise<Record<string, unknown>> {
  const isSuper = admin.role === 'SUPER_ADMIN';
  const can = (key: AssignableModule): boolean => isSuper || admin.modules.includes(key);

  const out: Record<string, unknown> = {};
  const jobs: Array<Promise<void>> = [];
  const add = (key: AssignableModule, load: () => Promise<unknown>): void => {
    if (can(key)) jobs.push(load().then((value) => void (out[key] = value)));
  };

  // Each groupBy result is assigned to a variable first: passing it straight into sumCounts makes
  // TypeScript use the parameter type as the contextual type and Prisma's generics then reject it.
  add('notices', async () => {
    const rows = await prisma.notice.groupBy({ by: ['status'], _count: { _all: true } });
    return sumCounts(rows);
  });
  add('news', async () => {
    const [news, events] = await Promise.all([
      prisma.news.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.event.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return sumCounts(news, events); // the dashboard card is "News & events"
  });
  add('teachers', async () => {
    const rows = await prisma.teacher.groupBy({ by: ['status'], _count: { _all: true } });
    return sumCounts(rows);
  });
  add('leadership', async () => {
    const rows = await prisma.leadershipMember.groupBy({ by: ['status'], _count: { _all: true } });
    return sumCounts(rows);
  });
  add('statistics', async () => {
    const [achievements, performance] = await Promise.all([
      prisma.achievement.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.academicPerformance.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return sumCounts(achievements, performance);
  });
  add('gallery', async () => {
    const rows = await prisma.galleryAlbum.groupBy({ by: ['status'], _count: { _all: true } });
    return sumCounts(rows);
  });
  add('academics', async () => {
    const rows = await prisma.academicSection.groupBy({ by: ['status'], _count: { _all: true } });
    return sumCounts(rows);
  });
  add('content', async () => {
    const rows = await prisma.page.groupBy({ by: ['status'], _count: { _all: true } });
    return sumCounts(rows);
  });
  add('results', async () => {
    const rows = await prisma.schoolDocument.groupBy({
      by: ['status'],
      where: { kind: 'result' },
      _count: { _all: true },
    });
    return sumCounts(rows);
  });
  add('downloads', async () => {
    const rows = await prisma.schoolDocument.groupBy({
      by: ['status'],
      where: { kind: 'resource' },
      _count: { _all: true },
    });
    return sumCounts(rows);
  });
  add('enquiries', async () => {
    const [admissions, admissionsNew, messages, messagesNew] = await Promise.all([
      prisma.admissionEnquiry.count(),
      prisma.admissionEnquiry.count({ where: { status: 'NEW' } }),
      prisma.contactMessage.count(),
      prisma.contactMessage.count({ where: { status: 'NEW' } }),
    ]);
    return { total: admissions + messages, new: admissionsNew + messagesNew };
  });

  if (isSuper) {
    jobs.push(
      prisma.auditLog
        .findMany({ orderBy: [{ loggedAt: 'desc' }, { id: 'desc' }], take: 5 })
        .then((logs) => void (out.recentActivity = logs.map(serializeAuditLog))),
    );
  }

  await Promise.all(jobs);
  return out;
}
