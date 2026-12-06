/*
  Warnings:

  - The primary key for the `branch_stages` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `stage` on the `branch_stages` table. All the data in the column will be lost.
  - Added the required column `organization_id` to the `branch_stages` table without a default value. This is not possible if the table is not empty.
  - Added the required column `stage_id` to the `branch_stages` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "branches" ADD COLUMN "address_ar" TEXT;
ALTER TABLE "branches" ADD COLUMN "address_en" TEXT;
ALTER TABLE "branches" ADD COLUMN "email" TEXT;
ALTER TABLE "branches" ADD COLUMN "phone" TEXT;

-- CreateTable
CREATE TABLE "educational_stages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "educational_stages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "academic_terms" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "starts_on" DATETIME NOT NULL,
    "ends_on" DATETIME NOT NULL,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "academic_terms_dates_check" CHECK ("ends_on" > "starts_on"),
    CONSTRAINT "academic_terms_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "academic_terms_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "grades" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "grades_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "grades_organization_id_stage_id_fkey" FOREIGN KEY ("organization_id", "stage_id") REFERENCES "educational_stages" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "classrooms" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "capacity" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "classrooms_capacity_check" CHECK ("capacity" IS NULL OR "capacity" > 0),
    CONSTRAINT "classrooms_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "classrooms_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "sections" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "grade_id" TEXT NOT NULL,
    "classroom_id" TEXT,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "enrolled_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "sections_capacity_check" CHECK ("capacity" > 0 AND "enrolled_count" >= 0),
    CONSTRAINT "sections_status_check" CHECK ("status" IN ('ACTIVE', 'INACTIVE', 'CLOSED')),
    CONSTRAINT "sections_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sections_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "sections_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "sections_organization_id_grade_id_fkey" FOREIGN KEY ("organization_id", "grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "sections_organization_id_branch_id_classroom_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "classroom_id") REFERENCES "classrooms" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "school_calendars" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "school_calendars_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "school_calendars_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "school_calendar_days" (
    "organization_id" TEXT NOT NULL,
    "calendar_id" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "is_working" BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY ("calendar_id", "weekday"),
    CONSTRAINT "school_calendar_days_weekday_check" CHECK ("weekday" BETWEEN 0 AND 6),
    CONSTRAINT "school_calendar_days_organization_id_calendar_id_fkey" FOREIGN KEY ("organization_id", "calendar_id") REFERENCES "school_calendars" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "academic_calendar_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "academic_year_id" TEXT,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "description_en" TEXT,
    "description_ar" TEXT,
    "event_type" TEXT NOT NULL,
    "starts_on" DATETIME NOT NULL,
    "ends_on" DATETIME NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "academic_calendar_events_dates_check" CHECK ("ends_on" >= "starts_on"),
    CONSTRAINT "academic_calendar_events_type_check" CHECK ("event_type" IN ('HOLIDAY', 'CLOSURE', 'EVENT', 'OTHER')),
    CONSTRAINT "academic_calendar_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "academic_calendar_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "academic_calendar_events_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_branch_stages" (
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,

    PRIMARY KEY ("branch_id", "stage_id"),
    CONSTRAINT "branch_stages_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "branch_stages_organization_id_stage_id_fkey" FOREIGN KEY ("organization_id", "stage_id") REFERENCES "educational_stages" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Preserve existing branch stage choices by creating the catalog rows first.
INSERT INTO "educational_stages" ("id", "organization_id", "code", "name_en", "name_ar", "display_order", "is_active", "created_at", "updated_at")
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  b."organization_id",
  lower(bs."stage"),
  CASE lower(bs."stage")
    WHEN 'kindergarten' THEN 'Kindergarten'
    WHEN 'primary' THEN 'Primary'
    WHEN 'preparatory' THEN 'Preparatory'
    WHEN 'secondary' THEN 'Secondary'
    ELSE bs."stage"
  END,
  CASE lower(bs."stage")
    WHEN 'kindergarten' THEN 'رياض الأطفال'
    WHEN 'primary' THEN 'الابتدائي'
    WHEN 'preparatory' THEN 'الإعدادي'
    WHEN 'secondary' THEN 'الثانوي'
    ELSE bs."stage"
  END,
  CASE lower(bs."stage")
    WHEN 'kindergarten' THEN 0
    WHEN 'primary' THEN 1
    WHEN 'preparatory' THEN 2
    WHEN 'secondary' THEN 3
    ELSE 99
  END,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "branch_stages" bs
JOIN "branches" b ON b."id" = bs."branch_id"
GROUP BY b."organization_id", lower(bs."stage");

INSERT INTO "new_branch_stages" ("organization_id", "branch_id", "stage_id")
SELECT b."organization_id", bs."branch_id", es."id"
FROM "branch_stages" bs
JOIN "branches" b ON b."id" = bs."branch_id"
JOIN "educational_stages" es ON es."organization_id" = b."organization_id" AND es."code" = lower(bs."stage");
DROP TABLE "branch_stages";
ALTER TABLE "new_branch_stages" RENAME TO "branch_stages";
CREATE INDEX "branch_stages_organization_id_stage_id_idx" ON "branch_stages"("organization_id", "stage_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "educational_stages_organization_id_is_active_display_order_idx" ON "educational_stages"("organization_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "educational_stages_organization_id_code_key" ON "educational_stages"("organization_id", "code");
CREATE UNIQUE INDEX "educational_stages_organization_id_name_en_key" ON "educational_stages"("organization_id", "name_en");
CREATE UNIQUE INDEX "educational_stages_organization_id_name_ar_key" ON "educational_stages"("organization_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "educational_stages_organization_id_id_key" ON "educational_stages"("organization_id", "id");

-- CreateIndex
CREATE INDEX "academic_terms_organization_id_academic_year_id_starts_on_idx" ON "academic_terms"("organization_id", "academic_year_id", "starts_on");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_organization_id_academic_year_id_code_key" ON "academic_terms"("organization_id", "academic_year_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_organization_id_academic_year_id_name_en_key" ON "academic_terms"("organization_id", "academic_year_id", "name_en");
CREATE UNIQUE INDEX "academic_terms_organization_id_academic_year_id_name_ar_key" ON "academic_terms"("organization_id", "academic_year_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_organization_id_id_key" ON "academic_terms"("organization_id", "id");

-- CreateIndex
CREATE INDEX "grades_organization_id_stage_id_is_active_display_order_idx" ON "grades"("organization_id", "stage_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "grades_organization_id_stage_id_code_key" ON "grades"("organization_id", "stage_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "grades_organization_id_stage_id_name_en_key" ON "grades"("organization_id", "stage_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "grades_organization_id_stage_id_name_ar_key" ON "grades"("organization_id", "stage_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "grades_organization_id_id_key" ON "grades"("organization_id", "id");

-- CreateIndex
CREATE INDEX "classrooms_organization_id_branch_id_is_active_idx" ON "classrooms"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_branch_id_code_key" ON "classrooms"("branch_id", "code");
CREATE UNIQUE INDEX "classrooms_branch_id_name_en_key" ON "classrooms"("branch_id", "name_en");
CREATE UNIQUE INDEX "classrooms_branch_id_name_ar_key" ON "classrooms"("branch_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_organization_id_branch_id_id_key" ON "classrooms"("organization_id", "branch_id", "id");

-- CreateIndex
CREATE INDEX "sections_organization_id_branch_id_academic_year_id_status_idx" ON "sections"("organization_id", "branch_id", "academic_year_id", "status");

-- CreateIndex
CREATE INDEX "sections_organization_id_grade_id_idx" ON "sections"("organization_id", "grade_id");

-- CreateIndex
CREATE UNIQUE INDEX "sections_branch_id_academic_year_id_code_key" ON "sections"("branch_id", "academic_year_id", "code");
CREATE UNIQUE INDEX "sections_branch_id_academic_year_id_name_en_key" ON "sections"("branch_id", "academic_year_id", "name_en");
CREATE UNIQUE INDEX "sections_branch_id_academic_year_id_name_ar_key" ON "sections"("branch_id", "academic_year_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "sections_organization_id_id_key" ON "sections"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "school_calendars_branch_id_key" ON "school_calendars"("branch_id");

-- CreateIndex
CREATE INDEX "school_calendars_organization_id_is_active_idx" ON "school_calendars"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "school_calendars_organization_id_branch_id_key" ON "school_calendars"("organization_id", "branch_id");
CREATE UNIQUE INDEX "school_calendars_organization_id_id_key" ON "school_calendars"("organization_id", "id");

-- CreateIndex
CREATE INDEX "school_calendar_days_organization_id_calendar_id_idx" ON "school_calendar_days"("organization_id", "calendar_id");

-- CreateIndex
CREATE INDEX "academic_calendar_events_organization_id_starts_on_idx" ON "academic_calendar_events"("organization_id", "starts_on");

-- CreateIndex
CREATE INDEX "academic_calendar_events_organization_id_branch_id_starts_on_idx" ON "academic_calendar_events"("organization_id", "branch_id", "starts_on");

-- CreateIndex
CREATE INDEX "academic_calendar_events_organization_id_academic_year_id_idx" ON "academic_calendar_events"("organization_id", "academic_year_id");

-- Academic term date, year-bound, and overlap integrity.
CREATE TRIGGER "academic_terms_year_bounds_insert"
BEFORE INSERT ON "academic_terms"
WHEN NOT EXISTS (
  SELECT 1 FROM "academic_years" y
  WHERE y."organization_id" = NEW."organization_id"
    AND y."id" = NEW."academic_year_id"
    AND NEW."starts_on" >= y."starts_on"
    AND NEW."ends_on" <= y."ends_on"
)
BEGIN
  SELECT RAISE(ABORT, 'academic term must be inside its academic year');
END;

CREATE TRIGGER "academic_terms_year_bounds_update"
BEFORE UPDATE OF "organization_id", "academic_year_id", "starts_on", "ends_on" ON "academic_terms"
WHEN NOT EXISTS (
  SELECT 1 FROM "academic_years" y
  WHERE y."organization_id" = NEW."organization_id"
    AND y."id" = NEW."academic_year_id"
    AND NEW."starts_on" >= y."starts_on"
    AND NEW."ends_on" <= y."ends_on"
)
BEGIN
  SELECT RAISE(ABORT, 'academic term must be inside its academic year');
END;

CREATE TRIGGER "academic_terms_no_overlap_insert"
BEFORE INSERT ON "academic_terms"
WHEN EXISTS (
  SELECT 1 FROM "academic_terms" t
  WHERE t."organization_id" = NEW."organization_id"
    AND t."academic_year_id" = NEW."academic_year_id"
    AND NEW."starts_on" <= t."ends_on"
    AND NEW."ends_on" >= t."starts_on"
)
BEGIN
  SELECT RAISE(ABORT, 'academic terms must not overlap in one academic year');
END;

CREATE TRIGGER "academic_terms_no_overlap_update"
BEFORE UPDATE OF "organization_id", "academic_year_id", "starts_on", "ends_on" ON "academic_terms"
WHEN EXISTS (
  SELECT 1 FROM "academic_terms" t
  WHERE t."organization_id" = NEW."organization_id"
    AND t."academic_year_id" = NEW."academic_year_id"
    AND t."id" <> NEW."id"
    AND NEW."starts_on" <= t."ends_on"
    AND NEW."ends_on" >= t."starts_on"
)
BEGIN
  SELECT RAISE(ABORT, 'academic terms must not overlap in one academic year');
END;

-- A section grade must be offered by the section branch.
CREATE TRIGGER "sections_grade_stage_insert"
BEFORE INSERT ON "sections"
WHEN NOT EXISTS (
  SELECT 1 FROM "grades" g
  JOIN "branch_stages" bs ON bs."organization_id" = g."organization_id" AND bs."stage_id" = g."stage_id"
  WHERE g."organization_id" = NEW."organization_id"
    AND g."id" = NEW."grade_id"
    AND bs."branch_id" = NEW."branch_id"
)
BEGIN
  SELECT RAISE(ABORT, 'section grade stage is not offered by the branch');
END;

CREATE TRIGGER "sections_grade_stage_update"
BEFORE UPDATE OF "organization_id", "branch_id", "grade_id" ON "sections"
WHEN NOT EXISTS (
  SELECT 1 FROM "grades" g
  JOIN "branch_stages" bs ON bs."organization_id" = g."organization_id" AND bs."stage_id" = g."stage_id"
  WHERE g."organization_id" = NEW."organization_id"
    AND g."id" = NEW."grade_id"
    AND bs."branch_id" = NEW."branch_id"
)
BEGIN
  SELECT RAISE(ABORT, 'section grade stage is not offered by the branch');
END;

CREATE TRIGGER "sections_capacity_guard_update"
BEFORE UPDATE OF "capacity" ON "sections"
WHEN NEW."capacity" < NEW."enrolled_count"
BEGIN
  SELECT RAISE(ABORT, 'section capacity cannot be below enrolled count');
END;

-- Academic structure permissions. Existing administrators receive the new permissions.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
  ('perm-academic-year-view', 'academic.year.view', 'academic.year', 'view', 'organization', 'View academic years', 'عرض الأعوام الدراسية', 'View academic years and active-year status'),
  ('perm-academic-year-create', 'academic.year.create', 'academic.year', 'create', 'organization', 'Create academic years', 'إنشاء الأعوام الدراسية', 'Create academic years'),
  ('perm-academic-year-update', 'academic.year.update', 'academic.year', 'update', 'organization', 'Update academic years', 'تحديث الأعوام الدراسية', 'Edit academic years'),
  ('perm-academic-year-activate', 'academic.year.activate', 'academic.year', 'manage', 'organization', 'Activate academic years', 'تنشيط الأعوام الدراسية', 'Change the active academic year'),
  ('perm-academic-term-view', 'academic.term.view', 'academic.term', 'view', 'organization', 'View academic terms', 'عرض الفصول الدراسية', 'View academic terms'),
  ('perm-academic-term-create', 'academic.term.create', 'academic.term', 'create', 'organization', 'Create academic terms', 'إنشاء الفصول الدراسية', 'Create academic terms'),
  ('perm-academic-term-update', 'academic.term.update', 'academic.term', 'update', 'organization', 'Update academic terms', 'تحديث الفصول الدراسية', 'Edit academic terms'),
  ('perm-academic-term-archive', 'academic.term.archive', 'academic.term', 'manage', 'organization', 'Archive academic terms', 'أرشفة الفصول الدراسية', 'Deactivate academic terms without deleting history'),
  ('perm-academic-stage-view', 'academic.stage.view', 'academic.stage', 'view', 'organization', 'View educational stages', 'عرض المراحل التعليمية', 'View educational stages'),
  ('perm-academic-stage-create', 'academic.stage.create', 'academic.stage', 'create', 'organization', 'Create educational stages', 'إنشاء المراحل التعليمية', 'Create educational stages'),
  ('perm-academic-stage-update', 'academic.stage.update', 'academic.stage', 'update', 'organization', 'Update educational stages', 'تحديث المراحل التعليمية', 'Edit educational stages'),
  ('perm-academic-stage-activate', 'academic.stage.activate', 'academic.stage', 'manage', 'organization', 'Activate educational stages', 'تنشيط المراحل التعليمية', 'Activate or deactivate educational stages'),
  ('perm-academic-grade-view', 'academic.grade.view', 'academic.grade', 'view', 'organization', 'View grades', 'عرض الصفوف', 'View grades'),
  ('perm-academic-grade-create', 'academic.grade.create', 'academic.grade', 'create', 'organization', 'Create grades', 'إنشاء الصفوف', 'Create grades'),
  ('perm-academic-grade-update', 'academic.grade.update', 'academic.grade', 'update', 'organization', 'Update grades', 'تحديث الصفوف', 'Edit grades'),
  ('perm-academic-grade-activate', 'academic.grade.activate', 'academic.grade', 'manage', 'organization', 'Activate grades', 'تنشيط الصفوف', 'Activate or deactivate grades'),
  ('perm-academic-section-view', 'academic.section.view', 'academic.section', 'view', 'branch', 'View sections', 'عرض الشعب', 'View sections'),
  ('perm-academic-section-create', 'academic.section.create', 'academic.section', 'create', 'branch', 'Create sections', 'إنشاء الشعب', 'Create sections'),
  ('perm-academic-section-update', 'academic.section.update', 'academic.section', 'update', 'branch', 'Update sections', 'تحديث الشعب', 'Edit sections and capacity'),
  ('perm-academic-section-archive', 'academic.section.archive', 'academic.section', 'manage', 'branch', 'Archive sections', 'أرشفة الشعب', 'Close or archive sections without deleting history'),
  ('perm-academic-classroom-view', 'academic.classroom.view', 'academic.classroom', 'view', 'branch', 'View classrooms', 'عرض الفصول', 'View classrooms'),
  ('perm-academic-classroom-create', 'academic.classroom.create', 'academic.classroom', 'create', 'branch', 'Create classrooms', 'إنشاء الفصول', 'Create classrooms'),
  ('perm-academic-classroom-update', 'academic.classroom.update', 'academic.classroom', 'update', 'branch', 'Update classrooms', 'تحديث الفصول', 'Edit classrooms'),
  ('perm-academic-classroom-archive', 'academic.classroom.archive', 'academic.classroom', 'manage', 'branch', 'Archive classrooms', 'أرشفة الفصول', 'Deactivate classrooms without deleting history'),
  ('perm-academic-calendar-view', 'academic.calendar.view', 'academic.calendar', 'view', 'branch', 'View academic calendar', 'عرض التقويم الأكاديمي', 'View calendar events and holidays'),
  ('perm-academic-calendar-create', 'academic.calendar.create', 'academic.calendar', 'create', 'branch', 'Create calendar events', 'إنشاء أحداث التقويم', 'Create calendar events and holidays'),
  ('perm-academic-calendar-update', 'academic.calendar.update', 'academic.calendar', 'update', 'branch', 'Update calendar events', 'تحديث أحداث التقويم', 'Edit calendar events and holidays'),
  ('perm-academic-calendar-archive', 'academic.calendar.archive', 'academic.calendar', 'manage', 'branch', 'Archive calendar events', 'أرشفة أحداث التقويم', 'Deactivate calendar events without deleting history'),
  ('perm-academic-settings-manage', 'academic.settings.manage', 'academic.settings', 'manage', 'organization', 'Manage academic settings', 'إدارة الإعدادات الأكاديمية', 'Manage working days and academic configuration'),
  ('perm-organization-branch-manage', 'organization.branch.manage', 'organization.branch', 'manage', 'organization', 'Manage branches', 'إدارة الفروع', 'Create, edit, activate, and deactivate branches');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" LIKE 'academic.%' OR p."code" = 'organization.branch.manage'
WHERE r."code" = 'administrator' AND r."is_system" = 1;

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN (
  'academic.year.view', 'academic.term.view', 'academic.stage.view', 'academic.grade.view',
  'academic.section.view', 'academic.classroom.view', 'academic.calendar.view'
)
WHERE r."code" = 'staff' AND r."is_system" = 1;

-- Seed the configurable starter stage catalog for every existing organization.
WITH defaults(code, name_en, name_ar, display_order) AS (
  VALUES
    ('kindergarten', 'Kindergarten', 'رياض الأطفال', 0),
    ('primary', 'Primary', 'الابتدائي', 1),
    ('preparatory', 'Preparatory', 'الإعدادي', 2),
    ('secondary', 'Secondary', 'الثانوي', 3)
)
INSERT INTO "educational_stages" ("id", "organization_id", "code", "name_en", "name_ar", "display_order", "is_active", "created_at", "updated_at")
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  o."id", d.code, d.name_en, d.name_ar, d.display_order, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" o
CROSS JOIN defaults d
WHERE NOT EXISTS (
  SELECT 1 FROM "educational_stages" es
  WHERE es."organization_id" = o."id" AND es."code" = d.code
);

