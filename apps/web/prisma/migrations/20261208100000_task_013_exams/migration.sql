-- CreateTable
CREATE TABLE "subjects" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "subjects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "grading_scales" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "grading_scales_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "grading_scale_bands" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "grading_scale_id" TEXT NOT NULL,
    "label_en" TEXT NOT NULL,
    "label_ar" TEXT NOT NULL,
    "min_basis_points" INTEGER NOT NULL,
    "max_basis_points" INTEGER NOT NULL,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "grading_scale_bands_range_check" CHECK ("min_basis_points" >= 0 AND "max_basis_points" <= 10000 AND "min_basis_points" <= "max_basis_points"),
    CONSTRAINT "grading_scale_bands_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "grading_scale_bands_organization_id_grading_scale_id_fkey" FOREIGN KEY ("organization_id", "grading_scale_id") REFERENCES "grading_scales" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "exams" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "section_id" TEXT NOT NULL,
    "term_id" TEXT,
    "grading_scale_id" TEXT,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "assessment_type" TEXT NOT NULL,
    "exam_date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "published_by" TEXT,
    "published_at" DATETIME,
    "closed_by" TEXT,
    "closed_at" DATETIME,
    "reopen_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "exams_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'CLOSED')),
    CONSTRAINT "exams_version_check" CHECK ("version" >= 1),
    CONSTRAINT "exams_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_organization_id_section_id_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_organization_id_term_id_fkey" FOREIGN KEY ("organization_id", "term_id") REFERENCES "academic_terms" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_organization_id_grading_scale_id_fkey" FOREIGN KEY ("organization_id", "grading_scale_id") REFERENCES "grading_scales" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exams_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "exam_subjects" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "max_mark_centi" INTEGER NOT NULL,
    "pass_mark_centi" INTEGER,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "exam_subjects_marks_check" CHECK ("max_mark_centi" > 0 AND ("pass_mark_centi" IS NULL OR ("pass_mark_centi" >= 0 AND "pass_mark_centi" <= "max_mark_centi"))),
    CONSTRAINT "exam_subjects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_subjects_organization_id_exam_id_fkey" FOREIGN KEY ("organization_id", "exam_id") REFERENCES "exams" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_subjects_organization_id_subject_id_fkey" FOREIGN KEY ("organization_id", "subject_id") REFERENCES "subjects" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "exam_marks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "exam_subject_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "score_centi" INTEGER,
    "is_absent" BOOLEAN NOT NULL DEFAULT false,
    "remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "entered_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "exam_marks_score_check" CHECK (("score_centi" IS NULL OR "score_centi" >= 0) AND NOT ("is_absent" = 1 AND "score_centi" IS NOT NULL)),
    CONSTRAINT "exam_marks_version_check" CHECK ("version" >= 1),
    CONSTRAINT "exam_marks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_marks_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_marks_organization_id_exam_id_fkey" FOREIGN KEY ("organization_id", "exam_id") REFERENCES "exams" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_marks_organization_id_exam_subject_id_fkey" FOREIGN KEY ("organization_id", "exam_subject_id") REFERENCES "exam_subjects" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exam_marks_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_marks_organization_id_enrollment_id_fkey" FOREIGN KEY ("organization_id", "enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_marks_organization_id_entered_by_fkey" FOREIGN KEY ("organization_id", "entered_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_marks_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "exam_mark_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "exam_mark_id" TEXT NOT NULL,
    "change_type" TEXT NOT NULL,
    "from_score_centi" INTEGER,
    "to_score_centi" INTEGER,
    "from_is_absent" BOOLEAN,
    "to_is_absent" BOOLEAN,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exam_mark_history_change_type_check" CHECK ("change_type" IN ('ENTERED', 'UPDATED')),
    CONSTRAINT "exam_mark_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_mark_history_organization_id_exam_mark_id_fkey" FOREIGN KEY ("organization_id", "exam_mark_id") REFERENCES "exam_marks" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "exam_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exam_status_history_status_check" CHECK (("from_status" IS NULL OR "from_status" IN ('DRAFT', 'PUBLISHED', 'CLOSED')) AND "to_status" IN ('DRAFT', 'PUBLISHED', 'CLOSED')),
    CONSTRAINT "exam_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exam_status_history_organization_id_exam_id_fkey" FOREIGN KEY ("organization_id", "exam_id") REFERENCES "exams" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "subjects_organization_id_is_active_idx" ON "subjects"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_organization_id_code_key" ON "subjects"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_organization_id_name_en_key" ON "subjects"("organization_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_organization_id_name_ar_key" ON "subjects"("organization_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_organization_id_id_key" ON "subjects"("organization_id", "id");

-- CreateIndex
CREATE INDEX "grading_scales_organization_id_is_active_idx" ON "grading_scales"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "grading_scales_organization_id_code_key" ON "grading_scales"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "grading_scales_organization_id_name_en_key" ON "grading_scales"("organization_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "grading_scales_organization_id_name_ar_key" ON "grading_scales"("organization_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "grading_scales_organization_id_id_key" ON "grading_scales"("organization_id", "id");

-- CreateIndex
CREATE INDEX "grading_scale_bands_organization_id_grading_scale_id_display_order_idx" ON "grading_scale_bands"("organization_id", "grading_scale_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "grading_scale_bands_organization_id_grading_scale_id_min_basis_points_key" ON "grading_scale_bands"("organization_id", "grading_scale_id", "min_basis_points");

-- CreateIndex
CREATE UNIQUE INDEX "grading_scale_bands_organization_id_id_key" ON "grading_scale_bands"("organization_id", "id");

-- CreateIndex
CREATE INDEX "exams_organization_id_branch_id_academic_year_id_status_idx" ON "exams"("organization_id", "branch_id", "academic_year_id", "status");

-- CreateIndex
CREATE INDEX "exams_organization_id_section_id_exam_date_idx" ON "exams"("organization_id", "section_id", "exam_date");

-- CreateIndex
CREATE UNIQUE INDEX "exams_organization_id_section_id_academic_year_id_code_key" ON "exams"("organization_id", "section_id", "academic_year_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "exams_organization_id_id_key" ON "exams"("organization_id", "id");

-- CreateIndex
CREATE INDEX "exam_subjects_organization_id_subject_id_idx" ON "exam_subjects"("organization_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_subjects_organization_id_exam_id_subject_id_key" ON "exam_subjects"("organization_id", "exam_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_subjects_organization_id_id_key" ON "exam_subjects"("organization_id", "id");

-- CreateIndex
CREATE INDEX "exam_marks_organization_id_exam_id_student_id_idx" ON "exam_marks"("organization_id", "exam_id", "student_id");

-- CreateIndex
CREATE INDEX "exam_marks_organization_id_branch_id_exam_id_idx" ON "exam_marks"("organization_id", "branch_id", "exam_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_marks_organization_id_exam_subject_id_student_id_key" ON "exam_marks"("organization_id", "exam_subject_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_marks_organization_id_id_key" ON "exam_marks"("organization_id", "id");

-- CreateIndex
CREATE INDEX "exam_mark_history_organization_id_exam_mark_id_created_at_idx" ON "exam_mark_history"("organization_id", "exam_mark_id", "created_at");

-- CreateIndex
CREATE INDEX "exam_status_history_organization_id_exam_id_created_at_idx" ON "exam_status_history"("organization_id", "exam_id", "created_at");


-- Append-only exam history and mark protection.
CREATE TRIGGER "exam_mark_history_no_update"
BEFORE UPDATE ON "exam_mark_history"
BEGIN SELECT RAISE(ABORT, 'exam mark history is append-only'); END;

CREATE TRIGGER "exam_mark_history_no_delete"
BEFORE DELETE ON "exam_mark_history"
BEGIN SELECT RAISE(ABORT, 'exam mark history is append-only'); END;

CREATE TRIGGER "exam_status_history_no_update"
BEFORE UPDATE ON "exam_status_history"
BEGIN SELECT RAISE(ABORT, 'exam status history is append-only'); END;

CREATE TRIGGER "exam_status_history_no_delete"
BEFORE DELETE ON "exam_status_history"
BEGIN SELECT RAISE(ABORT, 'exam status history is append-only'); END;

CREATE TRIGGER "exam_marks_no_delete"
BEFORE DELETE ON "exam_marks"
BEGIN SELECT RAISE(ABORT, 'exam marks are retained; use a correction'); END;

-- Examination permissions.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
    ('perm-exam-view', 'exam.view', 'exam', 'view', 'branch', 'View exams', 'عرض الاختبارات', 'View exams, subjects, and marks in authorized branches'),
    ('perm-exam-manage', 'exam.manage', 'exam', 'manage', 'branch', 'Manage exams', 'إدارة الاختبارات', 'Create and edit draft exams and their subjects'),
    ('perm-exam-mark-create', 'exam.mark.create', 'exam.mark', 'create', 'branch', 'Enter exam marks', 'إدخال درجات الاختبارات', 'Enter marks for draft exams'),
    ('perm-exam-mark-update', 'exam.mark.update', 'exam.mark', 'update', 'branch', 'Update exam marks', 'تحديث درجات الاختبارات', 'Correct marks after an authorized exam reopening'),
    ('perm-exam-publish', 'exam.publish', 'exam', 'manage', 'branch', 'Publish exams', 'نشر الاختبارات', 'Publish and close exams'),
    ('perm-exam-correction', 'exam.correction', 'exam', 'update', 'branch', 'Reopen exams for correction', 'إعادة فتح الاختبارات للتصحيح', 'Reopen published or closed exams with a mandatory reason'),
    ('perm-exam-report-view', 'exam.report.view', 'exam.report', 'view', 'branch', 'View exam results', 'عرض نتائج الاختبارات', 'View and export exam result summaries'),
    ('perm-exam-settings-manage', 'exam.settings.manage', 'exam.settings', 'manage', 'organization', 'Manage exam settings', 'إدارة إعدادات الاختبارات', 'Manage subjects, grading scales, and grading bands');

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
  AND p."code" IN ('exam.view', 'exam.report.view');
