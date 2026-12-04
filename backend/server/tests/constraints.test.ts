import { prisma } from '../src/lib/prisma';

const json = (value: unknown): string => JSON.stringify(value);
const bilingual = json({ en: 'A', bn: 'B' });

afterAll(async () => {
  await prisma.$disconnect();
});

// Every row below is invalid in exactly one way. CHECK constraints fire before foreign keys,
// so the error always names the constraint under test.
describe('database CHECK constraints', () => {
  it('rejects an unknown content status', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO notices (title, category_id, date, status)
        VALUES (${bilingual}::jsonb, 'general', '2026-01-01'::date, 'LIVE')`,
    ).rejects.toThrow(/notices_status_check/);
  });

  it('rejects an unknown admin role', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO admins (name, email, role) VALUES ('X', 'x@example.com', 'OWNER')`,
    ).rejects.toThrow(/admins_role_check/);
  });

  it('rejects a Content Admin whose modules are not an array', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO admins (name, email, role, modules)
        VALUES ('X', 'y@example.com', 'CONTENT_ADMIN', '{"a":1}'::jsonb)`,
    ).rejects.toThrow(/admins_modules_check/);
  });

  it('rejects passed students above the total', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO academic_performance (year, exam, total_students, passed_students, gpa5_students)
        VALUES (2030, 'SSC', 10, 11, 1)`,
    ).rejects.toThrow(/academic_performance_passed_check/);
  });

  it('rejects a result document without year, exam and class', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO documents (kind, title, file, date)
        VALUES ('result', ${bilingual}::jsonb, ${json({ name: 'a.pdf', url: 'u', size: 1 })}::jsonb, '2026-01-01'::date)`,
    ).rejects.toThrow(/documents_shape_check/);
  });

  it('rejects a resource document without a category', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO documents (kind, title, file, date)
        VALUES ('resource', ${bilingual}::jsonb, ${json({ name: 'a.pdf', url: 'u', size: 1 })}::jsonb, '2026-01-01'::date)`,
    ).rejects.toThrow(/documents_shape_check/);
  });

  it('rejects a leadership hierarchy level outside 1-4', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO leadership_members (name, designation, message, photo, hierarchy_level, display_order)
        VALUES (${bilingual}::jsonb, ${bilingual}::jsonb, ${bilingual}::jsonb, 'p.jpg', 5, 1)`,
    ).rejects.toThrow(/leadership_members_hierarchy_check/);
  });

  it('rejects an unknown page slug', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO pages (slug, title, body)
        VALUES ('secret', ${bilingual}::jsonb, ${bilingual}::jsonb)`,
    ).rejects.toThrow(/pages_slug_check/);
  });

  it('rejects an unknown enquiry status', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO admission_enquiries (name, guardian_name, phone, class_applied, status)
        VALUES ('A', 'B', '01712345678', 'x', 'DONE')`,
    ).rejects.toThrow(/admission_enquiries_status_check/);
  });

  it('allows only one site_settings row (id = 1)', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO site_settings (id, school_name) VALUES (2, ${bilingual}::jsonb)`,
    ).rejects.toThrow(/site_settings_singleton_check/);
  });

  it('treats admin emails as case-insensitive (citext)', async () => {
    await prisma.$executeRaw`INSERT INTO admins (name, email) VALUES ('Case', 'Case.Test@Example.com')`;
    await expect(
      prisma.$executeRaw`INSERT INTO admins (name, email) VALUES ('Case 2', 'case.test@example.com')`,
    ).rejects.toThrow(/admins_email_key|Unique constraint|already exists|unique/i);
    await prisma.$executeRaw`DELETE FROM admins WHERE email = 'case.test@example.com'`;
  });
});
