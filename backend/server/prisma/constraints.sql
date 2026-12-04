-- CHECK constraints from the plan's DDL (section 5.3). Prisma cannot express these, so they ship
-- as a hand-written migration (installed by `npm run migrate:constraints`, applied by `migrate deploy`).

-- Accounts and audit trail
ALTER TABLE "admins" ADD CONSTRAINT "admins_role_check"
  CHECK ("role" IN ('SUPER_ADMIN', 'CONTENT_ADMIN'));
ALTER TABLE "admins" ADD CONSTRAINT "admins_modules_check"
  CHECK ("role" = 'SUPER_ADMIN' OR jsonb_typeof("modules") = 'array');
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_action_check"
  CHECK ("action" IN ('CREATE', 'UPDATE', 'PUBLISH', 'UNPUBLISH', 'DELETE', 'UPLOAD', 'LOGIN'));

-- DRAFT / PUBLISHED on every status-bearing table
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'notices', 'teachers', 'leadership_members', 'news', 'events', 'gallery_albums',
    'academic_sections', 'documents', 'pages', 'achievements', 'academic_performance'
  ]
  LOOP
    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I CHECK (status IN (''DRAFT'', ''PUBLISHED''))',
      t, t || '_status_check'
    );
  END LOOP;
END $$;

-- People
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_position_check"
  CHECK ("position" IN ('headmaster', 'teacher', 'staff'));
ALTER TABLE "leadership_members" ADD CONSTRAINT "leadership_members_hierarchy_check"
  CHECK ("hierarchy_level" BETWEEN 1 AND 4);
ALTER TABLE "leadership_members" ADD CONSTRAINT "leadership_members_display_order_check"
  CHECK ("display_order" BETWEEN 1 AND 10);

-- Gallery and academics
ALTER TABLE "gallery_albums" ADD CONSTRAINT "gallery_albums_category_check"
  CHECK ("category" IN ('sports', 'academic', 'cultural', 'campus'));
ALTER TABLE "classes" ADD CONSTRAINT "classes_sort_order_check"
  CHECK ("sort_order" BETWEEN 1 AND 10);

-- Documents: results need year/exam/class, resources need a category
ALTER TABLE "documents" ADD CONSTRAINT "documents_kind_check"
  CHECK ("kind" IN ('result', 'resource'));
ALTER TABLE "documents" ADD CONSTRAINT "documents_exam_check"
  CHECK ("exam" IN ('half-yearly', 'annual', 'model-test'));
ALTER TABLE "documents" ADD CONSTRAINT "documents_category_check"
  CHECK ("category" IN ('syllabus', 'routine', 'calendar', 'form', 'other'));
ALTER TABLE "documents" ADD CONSTRAINT "documents_shape_check"
  CHECK (
    ("kind" = 'result' AND "year" IS NOT NULL AND "exam" IS NOT NULL AND "class_id" IS NOT NULL)
    OR ("kind" = 'resource' AND "category" IS NOT NULL)
  );

-- Pages and statistics
ALTER TABLE "pages" ADD CONSTRAINT "pages_slug_check"
  CHECK ("slug" IN ('history', 'mission', 'vision', 'headteacher-message', 'admission-info', 'facilities'));
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_icon_check"
  CHECK ("icon" IN ('users', 'check-circle', 'graduation-cap', 'trophy', 'user-round', 'award'));
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_value_check"
  CHECK ("value" >= 0);
ALTER TABLE "academic_performance" ADD CONSTRAINT "academic_performance_exam_check"
  CHECK ("exam" IN ('SSC', 'HSC'));
ALTER TABLE "academic_performance" ADD CONSTRAINT "academic_performance_counts_check"
  CHECK ("total_students" >= 0 AND "passed_students" >= 0 AND "gpa5_students" >= 0);
ALTER TABLE "academic_performance" ADD CONSTRAINT "academic_performance_passed_check"
  CHECK ("passed_students" <= "total_students");
ALTER TABLE "academic_performance" ADD CONSTRAINT "academic_performance_gpa5_check"
  CHECK ("gpa5_students" <= "total_students");

-- Public forms and settings
ALTER TABLE "admission_enquiries" ADD CONSTRAINT "admission_enquiries_status_check"
  CHECK ("status" IN ('NEW', 'REVIEWED', 'CLOSED'));
ALTER TABLE "contact_messages" ADD CONSTRAINT "contact_messages_status_check"
  CHECK ("status" IN ('NEW', 'REVIEWED', 'CLOSED'));
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_singleton_check"
  CHECK ("id" = 1);
