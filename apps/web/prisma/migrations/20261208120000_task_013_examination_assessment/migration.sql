-- Task 013: examination and assessment management extension.
-- The existing exam foundation is extended, not duplicated.

ALTER TABLE "organizations" ADD COLUMN "mark_precision" INTEGER NOT NULL DEFAULT 2
  CHECK ("mark_precision" >= 0 AND "mark_precision" <= 2);

ALTER TABLE "exams" ADD COLUMN "period_id" TEXT;
ALTER TABLE "exams" ADD COLUMN "assessment_category_id" TEXT;
ALTER TABLE "exams" ADD COLUMN "start_time" TEXT;
ALTER TABLE "exams" ADD COLUMN "duration_minutes" INTEGER;
ALTER TABLE "exams" ADD COLUMN "room_id" TEXT;
ALTER TABLE "exams" ADD COLUMN "term_exception_reason" TEXT;
ALTER TABLE "exams" ADD COLUMN "is_cancelled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "exams" ADD COLUMN "is_makeup" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "exams" ADD COLUMN "cancelled_by" TEXT;
ALTER TABLE "exams" ADD COLUMN "cancelled_at" DATETIME;
ALTER TABLE "exams" ADD COLUMN "cancel_reason" TEXT;

ALTER TABLE "exam_subjects" ADD COLUMN "weight_basis_points" INTEGER
  CHECK ("weight_basis_points" IS NULL OR ("weight_basis_points" >= 0 AND "weight_basis_points" <= 10000));

ALTER TABLE "exam_marks" ADD COLUMN "exam_status" TEXT NOT NULL DEFAULT 'NOT_ENTERED'
  CHECK ("exam_status" IN ('NOT_ENTERED', 'PRESENT', 'ABSENT', 'EXCUSED', 'MAKEUP_REQUIRED', 'MAKEUP_COMPLETED'));
ALTER TABLE "exam_marks" ADD COLUMN "excuse_id" TEXT;

ALTER TABLE "exam_mark_history" ADD COLUMN "from_exam_status" TEXT;
ALTER TABLE "exam_mark_history" ADD COLUMN "to_exam_status" TEXT;
ALTER TABLE "exam_mark_history" ADD COLUMN "from_excuse_id" TEXT;
ALTER TABLE "exam_mark_history" ADD COLUMN "to_excuse_id" TEXT;

UPDATE "exam_marks"
SET "exam_status" = CASE
  WHEN "is_absent" = 1 THEN 'ABSENT'
  WHEN "score_centi" IS NOT NULL THEN 'PRESENT'
  ELSE 'NOT_ENTERED'
END;

CREATE TABLE "assessment_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "assessment_categories_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "assessment_categories_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "assessment_categories_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "exam_periods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "term_id" TEXT,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "starts_on" DATETIME NOT NULL,
    "ends_on" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_by" TEXT,
    "published_at" DATETIME,
    "cancelled_by" TEXT,
    "cancelled_at" DATETIME,
    "cancel_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "exam_periods_dates_check" CHECK ("starts_on" <= "ends_on"),
    CONSTRAINT "exam_periods_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'CANCELLED')),
    CONSTRAINT "exam_periods_version_check" CHECK ("version" >= 1),
    CONSTRAINT "exam_periods_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_periods_branch_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_periods_year_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_periods_term_fkey" FOREIGN KEY ("organization_id", "term_id") REFERENCES "academic_terms" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_periods_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_periods_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "exam_mark_registers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "exam_subject_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "expected_count" INTEGER NOT NULL DEFAULT 0,
    "entered_count" INTEGER NOT NULL DEFAULT 0,
    "submitted_by" TEXT,
    "submitted_at" DATETIME,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "returned_by" TEXT,
    "returned_at" DATETIME,
    "review_reason" TEXT,
    "locked_by" TEXT,
    "locked_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "exam_mark_registers_status_check" CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'LOCKED')),
    CONSTRAINT "exam_mark_registers_counts_check" CHECK ("expected_count" >= 0 AND "entered_count" >= 0 AND "entered_count" <= "expected_count"),
    CONSTRAINT "exam_mark_registers_version_check" CHECK ("version" >= 1),
    CONSTRAINT "exam_mark_registers_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_mark_registers_branch_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_mark_registers_exam_fkey" FOREIGN KEY ("organization_id", "exam_id") REFERENCES "exams" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_mark_registers_subject_fkey" FOREIGN KEY ("organization_id", "exam_subject_id") REFERENCES "exam_subjects" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_mark_registers_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_mark_registers_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "exam_subject_teachers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "exam_subject_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "assigned_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exam_subject_teachers_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_subject_teachers_subject_fkey" FOREIGN KEY ("organization_id", "exam_subject_id") REFERENCES "exam_subjects" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_subject_teachers_user_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_subject_teachers_assigned_by_fkey" FOREIGN KEY ("organization_id", "assigned_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "exam_makeups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "original_mark_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "exam_subject_id" TEXT NOT NULL,
    "makeup_exam_id" TEXT,
    "makeup_mark_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "include_in_result" BOOLEAN NOT NULL DEFAULT false,
    "decided_by" TEXT,
    "decided_at" DATETIME,
    "completed_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "exam_makeups_status_check" CHECK ("status" IN ('REQUESTED', 'APPROVED', 'SCHEDULED', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT "exam_makeups_reason_check" CHECK (length(trim("reason")) > 0),
    CONSTRAINT "exam_makeups_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_branch_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_original_mark_fkey" FOREIGN KEY ("organization_id", "original_mark_id") REFERENCES "exam_marks" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_student_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_exam_fkey" FOREIGN KEY ("organization_id", "exam_id") REFERENCES "exams" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_subject_fkey" FOREIGN KEY ("organization_id", "exam_subject_id") REFERENCES "exam_subjects" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_makeup_exam_fkey" FOREIGN KEY ("organization_id", "makeup_exam_id") REFERENCES "exams" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_makeup_mark_fkey" FOREIGN KEY ("organization_id", "makeup_mark_id") REFERENCES "exam_marks" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_makeups_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "result_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "term_id" TEXT,
    "section_id" TEXT NOT NULL,
    "exam_period_id" TEXT,
    "grading_scale_id" TEXT,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "subject_weighting" TEXT NOT NULL DEFAULT 'EQUAL',
    "calculated_by" TEXT,
    "calculated_at" DATETIME,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "published_by" TEXT,
    "published_at" DATETIME,
    "locked_by" TEXT,
    "locked_at" DATETIME,
    "revoked_by" TEXT,
    "revoked_at" DATETIME,
    "reason" TEXT,
    "supersedes_batch_id" TEXT,
    "superseded_by_batch_id" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "result_batches_status_check" CHECK ("status" IN ('DRAFT', 'CALCULATED', 'APPROVED', 'PUBLISHED', 'LOCKED', 'REVOKED', 'SUPERSEDED')),
    CONSTRAINT "result_batches_weighting_check" CHECK ("subject_weighting" IN ('EQUAL', 'SCORE')),
    CONSTRAINT "result_batches_version_check" CHECK ("version" >= 1),
    CONSTRAINT "result_batches_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_branch_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_year_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_term_fkey" FOREIGN KEY ("organization_id", "term_id") REFERENCES "academic_terms" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_section_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_period_fkey" FOREIGN KEY ("organization_id", "exam_period_id") REFERENCES "exam_periods" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_scale_fkey" FOREIGN KEY ("organization_id", "grading_scale_id") REFERENCES "grading_scales" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batches_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "result_batch_students" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "total_score_centi" INTEGER NOT NULL DEFAULT 0,
    "total_max_centi" INTEGER NOT NULL DEFAULT 0,
    "percentage_basis_points" INTEGER,
    "grade_label_en" TEXT,
    "grade_label_ar" TEXT,
    "is_pass" BOOLEAN,
    "missing_component_count" INTEGER NOT NULL DEFAULT 0,
    "absent_component_count" INTEGER NOT NULL DEFAULT 0,
    "calculation_json" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "result_batch_students_counts_check" CHECK ("missing_component_count" >= 0 AND "absent_component_count" >= 0 AND "total_score_centi" >= 0 AND "total_max_centi" >= 0),
    CONSTRAINT "result_batch_students_percentage_check" CHECK ("percentage_basis_points" IS NULL OR ("percentage_basis_points" >= 0 AND "percentage_basis_points" <= 10000)),
    CONSTRAINT "result_batch_students_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batch_students_batch_fkey" FOREIGN KEY ("organization_id", "batch_id") REFERENCES "result_batches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "result_batch_students_student_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "result_batch_subjects" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "total_score_centi" INTEGER NOT NULL DEFAULT 0,
    "total_max_centi" INTEGER NOT NULL DEFAULT 0,
    "weighted_percentage_basis_points" INTEGER,
    "grade_label_en" TEXT,
    "grade_label_ar" TEXT,
    "is_pass" BOOLEAN,
    "missing_component_count" INTEGER NOT NULL DEFAULT 0,
    "absent_component_count" INTEGER NOT NULL DEFAULT 0,
    "calculation_json" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "result_batch_subjects_counts_check" CHECK ("missing_component_count" >= 0 AND "absent_component_count" >= 0 AND "total_score_centi" >= 0 AND "total_max_centi" >= 0),
    CONSTRAINT "result_batch_subjects_percentage_check" CHECK ("weighted_percentage_basis_points" IS NULL OR ("weighted_percentage_basis_points" >= 0 AND "weighted_percentage_basis_points" <= 10000)),
    CONSTRAINT "result_batch_subjects_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batch_subjects_batch_fkey" FOREIGN KEY ("organization_id", "batch_id") REFERENCES "result_batches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "result_batch_subjects_student_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "result_batch_subjects_subject_fkey" FOREIGN KEY ("organization_id", "subject_id") REFERENCES "subjects" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "assessment_categories_organization_id_code_key" ON "assessment_categories"("organization_id", "code");
CREATE UNIQUE INDEX "assessment_categories_organization_id_name_en_key" ON "assessment_categories"("organization_id", "name_en");
CREATE UNIQUE INDEX "assessment_categories_organization_id_name_ar_key" ON "assessment_categories"("organization_id", "name_ar");
CREATE UNIQUE INDEX "assessment_categories_organization_id_id_key" ON "assessment_categories"("organization_id", "id");
CREATE INDEX "assessment_categories_organization_id_is_active_display_order_idx" ON "assessment_categories"("organization_id", "is_active", "display_order");

CREATE UNIQUE INDEX "exam_periods_organization_id_branch_id_academic_year_id_code_key" ON "exam_periods"("organization_id", "branch_id", "academic_year_id", "code");
CREATE UNIQUE INDEX "exam_periods_organization_id_id_key" ON "exam_periods"("organization_id", "id");
CREATE INDEX "exam_periods_organization_id_branch_id_academic_year_id_status_idx" ON "exam_periods"("organization_id", "branch_id", "academic_year_id", "status");
CREATE INDEX "exam_periods_organization_id_branch_id_starts_on_ends_on_idx" ON "exam_periods"("organization_id", "branch_id", "starts_on", "ends_on");

CREATE UNIQUE INDEX "exam_mark_registers_organization_id_exam_subject_id_key" ON "exam_mark_registers"("organization_id", "exam_subject_id");
CREATE UNIQUE INDEX "exam_mark_registers_organization_id_id_key" ON "exam_mark_registers"("organization_id", "id");
CREATE INDEX "exam_mark_registers_organization_id_branch_id_status_updated_at_idx" ON "exam_mark_registers"("organization_id", "branch_id", "status", "updated_at");
CREATE INDEX "exam_mark_registers_organization_id_exam_id_status_idx" ON "exam_mark_registers"("organization_id", "exam_id", "status");

CREATE UNIQUE INDEX "exam_subject_teachers_organization_id_exam_subject_id_user_id_key" ON "exam_subject_teachers"("organization_id", "exam_subject_id", "user_id");
CREATE UNIQUE INDEX "exam_subject_teachers_organization_id_id_key" ON "exam_subject_teachers"("organization_id", "id");
CREATE INDEX "exam_subject_teachers_organization_id_user_id_idx" ON "exam_subject_teachers"("organization_id", "user_id");

CREATE UNIQUE INDEX "exam_makeups_original_mark_id_key" ON "exam_makeups"("original_mark_id");
CREATE UNIQUE INDEX "exam_makeups_makeup_mark_id_key" ON "exam_makeups"("makeup_mark_id");
CREATE UNIQUE INDEX "exam_makeups_organization_id_id_key" ON "exam_makeups"("organization_id", "id");
CREATE INDEX "exam_makeups_organization_id_branch_id_status_created_at_idx" ON "exam_makeups"("organization_id", "branch_id", "status", "created_at");
CREATE INDEX "exam_makeups_organization_id_student_id_created_at_idx" ON "exam_makeups"("organization_id", "student_id", "created_at");

CREATE UNIQUE INDEX "result_batches_organization_id_section_id_academic_year_id_term_id_code_key" ON "result_batches"("organization_id", "section_id", "academic_year_id", "term_id", "code");
CREATE UNIQUE INDEX "result_batches_organization_id_id_key" ON "result_batches"("organization_id", "id");
CREATE INDEX "result_batches_organization_id_branch_id_academic_year_id_status_idx" ON "result_batches"("organization_id", "branch_id", "academic_year_id", "status");
CREATE INDEX "result_batches_organization_id_section_id_term_id_status_idx" ON "result_batches"("organization_id", "section_id", "term_id", "status");

CREATE UNIQUE INDEX "result_batch_students_organization_id_batch_id_student_id_key" ON "result_batch_students"("organization_id", "batch_id", "student_id");
CREATE UNIQUE INDEX "result_batch_students_organization_id_id_key" ON "result_batch_students"("organization_id", "id");
CREATE INDEX "result_batch_students_organization_id_student_id_batch_id_idx" ON "result_batch_students"("organization_id", "student_id", "batch_id");

CREATE UNIQUE INDEX "result_batch_subjects_organization_id_batch_id_student_id_subject_id_key" ON "result_batch_subjects"("organization_id", "batch_id", "student_id", "subject_id");
CREATE UNIQUE INDEX "result_batch_subjects_organization_id_id_key" ON "result_batch_subjects"("organization_id", "id");
CREATE INDEX "result_batch_subjects_organization_id_student_id_batch_id_idx" ON "result_batch_subjects"("organization_id", "student_id", "batch_id");

CREATE TRIGGER "exam_periods_validate_update"
BEFORE UPDATE ON "exam_periods"
WHEN NEW."status" NOT IN ('DRAFT', 'PUBLISHED', 'CANCELLED')
  OR NEW."starts_on" > NEW."ends_on"
  OR NEW."version" < 1
BEGIN SELECT RAISE(ABORT, 'invalid exam period'); END;

CREATE TRIGGER "exam_mark_registers_validate_update"
BEFORE UPDATE ON "exam_mark_registers"
WHEN NEW."status" NOT IN ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'LOCKED')
  OR NEW."entered_count" > NEW."expected_count"
  OR NEW."version" < 1
BEGIN SELECT RAISE(ABORT, 'invalid exam mark register'); END;

CREATE TRIGGER "exam_makeups_validate_update"
BEFORE UPDATE ON "exam_makeups"
WHEN NEW."status" NOT IN ('REQUESTED', 'APPROVED', 'SCHEDULED', 'COMPLETED', 'CANCELLED')
  OR length(trim(NEW."reason")) = 0
BEGIN SELECT RAISE(ABORT, 'invalid exam makeup'); END;

CREATE TRIGGER "result_batches_validate_update"
BEFORE UPDATE ON "result_batches"
WHEN NEW."status" NOT IN ('DRAFT', 'CALCULATED', 'APPROVED', 'PUBLISHED', 'LOCKED', 'REVOKED', 'SUPERSEDED')
  OR NEW."subject_weighting" NOT IN ('EQUAL', 'SCORE')
  OR NEW."version" < 1
BEGIN SELECT RAISE(ABORT, 'invalid result batch'); END;

CREATE TRIGGER "result_batches_no_delete"
BEFORE DELETE ON "result_batches"
BEGIN SELECT RAISE(ABORT, 'result batches are retained'); END;

CREATE TRIGGER "result_batch_students_no_delete"
BEFORE DELETE ON "result_batch_students"
BEGIN SELECT RAISE(ABORT, 'result batch student rows are retained'); END;

CREATE TRIGGER "result_batch_subjects_no_delete"
BEFORE DELETE ON "result_batch_subjects"
BEGIN SELECT RAISE(ABORT, 'result batch subject rows are retained'); END;

CREATE TRIGGER "exam_makeups_no_delete"
BEFORE DELETE ON "exam_makeups"
BEGIN SELECT RAISE(ABORT, 'exam makeup records are retained'); END;

CREATE TRIGGER "exam_mark_registers_no_delete"
BEFORE DELETE ON "exam_mark_registers"
BEGIN SELECT RAISE(ABORT, 'exam mark registers are retained'); END;

CREATE TRIGGER "exam_marks_excuse_guard_insert"
BEFORE INSERT ON "exam_marks"
WHEN NEW."excuse_id" IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM "attendance_excuses" e
  WHERE e."organization_id" = NEW."organization_id"
    AND e."id" = NEW."excuse_id"
    AND e."student_id" = NEW."student_id"
    AND e."status" = 'APPROVED'
)
BEGIN SELECT RAISE(ABORT, 'exam excuse must be an approved excuse for the same student'); END;

CREATE TRIGGER "exam_marks_excuse_guard_update"
BEFORE UPDATE ON "exam_marks"
WHEN NEW."excuse_id" IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM "attendance_excuses" e
  WHERE e."organization_id" = NEW."organization_id"
    AND e."id" = NEW."excuse_id"
    AND e."student_id" = NEW."student_id"
    AND e."status" = 'APPROVED'
)
BEGIN SELECT RAISE(ABORT, 'exam excuse must be an approved excuse for the same student'); END;

INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
  ('perm-exam-period-manage', 'exam.period.manage', 'exam.period', 'manage', 'branch', 'Manage examination periods', 'إدارة فترات الاختبارات', 'Create, edit, publish, and cancel examination periods.'),
  ('perm-exam-category-manage', 'exam.category.manage', 'exam.category', 'manage', 'organization', 'Manage assessment categories', 'إدارة فئات التقييم', 'Create and edit assessment categories.'),
  ('perm-exam-schedule-manage', 'exam.schedule.manage', 'exam.schedule', 'manage', 'branch', 'Manage examination schedules', 'إدارة جداول الاختبارات', 'Set dates, times, rooms, and durations for examinations.'),
  ('perm-exam-schedule-publish', 'exam.schedule.publish', 'exam.schedule', 'approve', 'branch', 'Publish examination schedules', 'نشر جداول الاختبارات', 'Publish or cancel approved examination schedules.'),
  ('perm-exam-schedule-exception', 'exam.schedule.exception', 'exam.schedule', 'approve', 'branch', 'Authorize schedule exceptions', 'اعتماد استثناءات الجدول', 'Allow an examination outside its academic term with a recorded reason.'),
  ('perm-exam-assignment-manage', 'exam.assignment.manage', 'exam.assignment', 'manage', 'branch', 'Assign examination teachers', 'إسناد معلمي الاختبارات', 'Assign teachers to examination subjects.'),
  ('perm-exam-mark-submit', 'exam.mark.submit', 'exam.mark', 'update', 'branch', 'Submit marks registers', 'إرسال سجلات الدرجات', 'Submit a complete marks register for review.'),
  ('perm-exam-mark-review', 'exam.mark.review', 'exam.mark', 'update', 'branch', 'Review marks registers', 'مراجعة سجلات الدرجات', 'Review and return submitted marks registers.'),
  ('perm-exam-mark-approve', 'exam.mark.approve', 'exam.mark', 'approve', 'branch', 'Approve marks registers', 'اعتماد سجلات الدرجات', 'Approve submitted marks registers.'),
  ('perm-exam-mark-self-approve', 'exam.mark.self_approve', 'exam.mark', 'approve', 'branch', 'Approve own marks registers', 'اعتماد سجلات الدرجات الخاصة', 'Explicit policy allowing a user to approve marks they submitted.'),
  ('perm-exam-mark-reopen', 'exam.mark.reopen', 'exam.mark', 'approve', 'branch', 'Reopen approved marks', 'إعادة فتح الدرجات المعتمدة', 'Reopen approved or locked marks with a reason.'),
  ('perm-exam-makeup-manage', 'exam.makeup.manage', 'exam.makeup', 'manage', 'branch', 'Manage makeup examinations', 'إدارة اختبارات الإعادة', 'Request, approve, schedule, and complete makeup examinations.'),
  ('perm-exam-result-calculate', 'exam.result.calculate', 'exam.result', 'create', 'branch', 'Calculate result batches', 'احتساب دفعات النتائج', 'Calculate section result batches from approved marks.'),
  ('perm-exam-result-approve', 'exam.result.approve', 'exam.result', 'approve', 'branch', 'Approve result batches', 'اعتماد دفعات النتائج', 'Approve calculated result batches.'),
  ('perm-exam-result-publish', 'exam.result.publish', 'exam.result', 'approve', 'branch', 'Publish result batches', 'نشر دفعات النتائج', 'Publish approved results and make them read-only.'),
  ('perm-exam-result-revoke', 'exam.result.revoke', 'exam.result', 'approve', 'branch', 'Revoke published results', 'إلغاء النتائج المنشورة', 'Revoke or supersede a published result batch with a reason.'),
  ('perm-exam-result-view', 'exam.result.view', 'exam.result', 'view', 'branch', 'View calculated results', 'عرض النتائج المحتسبة', 'Preview calculated results before publication.'),
  ('perm-exam-result-self-approve', 'exam.result.self_approve', 'exam.result', 'approve', 'branch', 'Approve own result batches', 'اعتماد دفعات النتائج الخاصة', 'Explicit policy allowing a user to approve results they calculated.'),
  ('perm-exam-report-export', 'exam.report.export', 'exam.report', 'export', 'branch', 'Export examination reports', 'تصدير تقارير الاختبارات', 'Export examination reports to CSV.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'ADMIN'
  AND p."code" LIKE 'exam.%';

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'STAFF'
  AND p."code" IN ('exam.view', 'exam.report.view', 'exam.result.view');
