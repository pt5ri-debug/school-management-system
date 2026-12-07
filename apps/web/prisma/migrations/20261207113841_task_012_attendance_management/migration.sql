-- CreateTable
CREATE TABLE "attendance_configurations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'DAILY',
    "school_start_time" TEXT NOT NULL DEFAULT '08:00',
    "school_end_time" TEXT NOT NULL DEFAULT '14:00',
    "late_threshold_minutes" INTEGER NOT NULL DEFAULT 15,
    "early_departure_threshold_minutes" INTEGER NOT NULL DEFAULT 15,
    "require_complete_register" BOOLEAN NOT NULL DEFAULT true,
    "allow_reopen" BOOLEAN NOT NULL DEFAULT true,
    "repeated_absence_threshold" INTEGER NOT NULL DEFAULT 3,
    "consecutive_absence_threshold" INTEGER NOT NULL DEFAULT 3,
    "notify_guardians_on_absence" BOOLEAN NOT NULL DEFAULT true,
    "notify_guardians_on_late" BOOLEAN NOT NULL DEFAULT true,
    "notify_guardians_on_early_leave" BOOLEAN NOT NULL DEFAULT true,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "attendance_configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_configurations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_configurations_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_registers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "grade_id" TEXT NOT NULL,
    "section_id" TEXT NOT NULL,
    "attendance_date" DATETIME NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'DAILY',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "is_exception" BOOLEAN NOT NULL DEFAULT false,
    "exception_reason" TEXT,
    "expected_count" INTEGER NOT NULL DEFAULT 0,
    "recorded_count" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submitted_by" TEXT,
    "submitted_at" DATETIME,
    "finalized_by" TEXT,
    "finalized_at" DATETIME,
    "reopened_by" TEXT,
    "reopened_at" DATETIME,
    "reopen_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "attendance_registers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_grade_id_fkey" FOREIGN KEY ("organization_id", "grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_section_id_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_submitted_by_fkey" FOREIGN KEY ("organization_id", "submitted_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_finalized_by_fkey" FOREIGN KEY ("organization_id", "finalized_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_registers_organization_id_reopened_by_fkey" FOREIGN KEY ("organization_id", "reopened_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "grade_id" TEXT NOT NULL,
    "section_id" TEXT NOT NULL,
    "register_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "attendance_date" DATETIME NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'DAILY',
    "status" TEXT NOT NULL DEFAULT 'NOT_RECORDED',
    "arrival_time" TEXT,
    "early_departure_time" TEXT,
    "late_minutes" INTEGER,
    "early_leave_minutes" INTEGER,
    "remarks" TEXT,
    "recorded_by" TEXT,
    "recorded_at" DATETIME,
    "updated_by" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "attendance_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_grade_id_fkey" FOREIGN KEY ("organization_id", "grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_section_id_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_register_id_fkey" FOREIGN KEY ("organization_id", "register_id") REFERENCES "attendance_registers" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_enrollment_id_fkey" FOREIGN KEY ("organization_id", "enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_recorded_by_fkey" FOREIGN KEY ("organization_id", "recorded_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_records_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_record_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "change_type" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "from_arrival_time" TEXT,
    "to_arrival_time" TEXT,
    "from_early_departure_time" TEXT,
    "to_early_departure_time" TEXT,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attendance_record_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_record_history_organization_id_record_id_fkey" FOREIGN KEY ("organization_id", "record_id") REFERENCES "attendance_records" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_register_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "register_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attendance_register_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_register_status_history_organization_id_register_id_fkey" FOREIGN KEY ("organization_id", "register_id") REFERENCES "attendance_registers" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_excuses" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "enrollment_id" TEXT,
    "attendance_record_id" TEXT,
    "date_from" DATETIME NOT NULL,
    "date_to" DATETIME NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "source" TEXT NOT NULL DEFAULT 'OTHER',
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "submitted_by" TEXT NOT NULL,
    "submitted_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewer_id" TEXT,
    "reviewed_at" DATETIME,
    "decision_at" DATETIME,
    "review_comments" TEXT,
    "rejection_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "attendance_excuses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuses_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuses_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuses_organization_id_enrollment_id_fkey" FOREIGN KEY ("organization_id", "enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuses_organization_id_attendance_record_id_fkey" FOREIGN KEY ("organization_id", "attendance_record_id") REFERENCES "attendance_records" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuses_organization_id_submitted_by_fkey" FOREIGN KEY ("organization_id", "submitted_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuses_organization_id_reviewer_id_fkey" FOREIGN KEY ("organization_id", "reviewer_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_excuse_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "excuse_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attendance_excuse_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuse_documents_organization_id_excuse_id_fkey" FOREIGN KEY ("organization_id", "excuse_id") REFERENCES "attendance_excuses" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuse_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_excuse_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "excuse_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "comment" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attendance_excuse_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attendance_excuse_status_history_organization_id_excuse_id_fkey" FOREIGN KEY ("organization_id", "excuse_id") REFERENCES "attendance_excuses" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attendance_notifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "user_id" TEXT NOT NULL,
    "student_id" TEXT,
    "type" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNREAD',
    "read_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attendance_notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_notifications_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_notifications_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_notifications_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "attendance_configurations_organization_id_idx" ON "attendance_configurations"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_configurations_organization_id_branch_id_key" ON "attendance_configurations"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_configurations_organization_id_id_key" ON "attendance_configurations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "attendance_registers_organization_id_branch_id_attendance_date_status_idx" ON "attendance_registers"("organization_id", "branch_id", "attendance_date", "status");

-- CreateIndex
CREATE INDEX "attendance_registers_organization_id_academic_year_id_attendance_date_idx" ON "attendance_registers"("organization_id", "academic_year_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_registers_organization_id_section_id_attendance_date_idx" ON "attendance_registers"("organization_id", "section_id", "attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_registers_organization_id_section_id_attendance_date_mode_key" ON "attendance_registers"("organization_id", "section_id", "attendance_date", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_registers_organization_id_id_key" ON "attendance_registers"("organization_id", "id");

-- CreateIndex
CREATE INDEX "attendance_records_organization_id_branch_id_attendance_date_status_idx" ON "attendance_records"("organization_id", "branch_id", "attendance_date", "status");

-- CreateIndex
CREATE INDEX "attendance_records_organization_id_student_id_attendance_date_idx" ON "attendance_records"("organization_id", "student_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_records_organization_id_section_id_attendance_date_idx" ON "attendance_records"("organization_id", "section_id", "attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_organization_id_register_id_student_id_key" ON "attendance_records"("organization_id", "register_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_organization_id_student_id_attendance_date_mode_key" ON "attendance_records"("organization_id", "student_id", "attendance_date", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_organization_id_id_key" ON "attendance_records"("organization_id", "id");

-- CreateIndex
CREATE INDEX "attendance_record_history_organization_id_record_id_created_at_idx" ON "attendance_record_history"("organization_id", "record_id", "created_at");

-- CreateIndex
CREATE INDEX "attendance_register_status_history_organization_id_register_id_created_at_idx" ON "attendance_register_status_history"("organization_id", "register_id", "created_at");

-- CreateIndex
CREATE INDEX "attendance_excuses_organization_id_branch_id_status_created_at_idx" ON "attendance_excuses"("organization_id", "branch_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "attendance_excuses_organization_id_student_id_date_from_date_to_idx" ON "attendance_excuses"("organization_id", "student_id", "date_from", "date_to");

-- CreateIndex
CREATE INDEX "attendance_excuses_organization_id_attendance_record_id_idx" ON "attendance_excuses"("organization_id", "attendance_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_excuses_organization_id_id_key" ON "attendance_excuses"("organization_id", "id");

-- CreateIndex
CREATE INDEX "attendance_excuse_documents_organization_id_excuse_id_created_at_idx" ON "attendance_excuse_documents"("organization_id", "excuse_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_excuse_documents_organization_id_excuse_id_attachment_id_key" ON "attendance_excuse_documents"("organization_id", "excuse_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_excuse_documents_organization_id_id_key" ON "attendance_excuse_documents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "attendance_excuse_status_history_organization_id_excuse_id_created_at_idx" ON "attendance_excuse_status_history"("organization_id", "excuse_id", "created_at");

-- CreateIndex
CREATE INDEX "attendance_notifications_organization_id_user_id_status_created_at_idx" ON "attendance_notifications"("organization_id", "user_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "attendance_notifications_organization_id_student_id_created_at_idx" ON "attendance_notifications"("organization_id", "student_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_notifications_organization_id_user_id_dedupe_key_key" ON "attendance_notifications"("organization_id", "user_id", "dedupe_key");

-- Task 012 integrity rules. SQLite cannot add CHECK constraints to existing tables,
-- so these checks are included at table creation time in the generated definitions above
-- where possible; the triggers below protect lifecycle and append-only rules.
CREATE UNIQUE INDEX "attendance_excuses_active_record_key"
  ON "attendance_excuses"("organization_id", "attendance_record_id")
  WHERE "attendance_record_id" IS NOT NULL
    AND "status" IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED');

CREATE TRIGGER "attendance_registers_no_delete"
BEFORE DELETE ON "attendance_registers"
BEGIN SELECT RAISE(ABORT, 'attendance registers are permanent records'); END;

CREATE TRIGGER "attendance_registers_finalized_guard"
BEFORE UPDATE ON "attendance_registers"
WHEN OLD."status" = 'FINALIZED' AND NEW."status" = 'FINALIZED'
BEGIN SELECT RAISE(ABORT, 'finalized registers must be reopened before modification'); END;

CREATE TRIGGER "attendance_records_no_delete"
BEFORE DELETE ON "attendance_records"
BEGIN SELECT RAISE(ABORT, 'attendance records are permanent records'); END;

CREATE TRIGGER "attendance_records_finalized_guard"
BEFORE UPDATE ON "attendance_records"
WHEN EXISTS (
  SELECT 1 FROM "attendance_registers" r
  WHERE r."organization_id" = OLD."organization_id"
    AND r."id" = OLD."register_id"
    AND r."status" = 'FINALIZED'
)
BEGIN SELECT RAISE(ABORT, 'finalized attendance records cannot be modified without reopening the register'); END;

CREATE TRIGGER "attendance_records_no_insert_into_finalized"
BEFORE INSERT ON "attendance_records"
WHEN EXISTS (
  SELECT 1 FROM "attendance_registers" r
  WHERE r."organization_id" = NEW."organization_id"
    AND r."id" = NEW."register_id"
    AND r."status" = 'FINALIZED'
)
BEGIN SELECT RAISE(ABORT, 'cannot add records to a finalized register'); END;

CREATE TRIGGER "attendance_record_history_no_update"
BEFORE UPDATE ON "attendance_record_history"
BEGIN SELECT RAISE(ABORT, 'attendance record history is append-only'); END;

CREATE TRIGGER "attendance_record_history_no_delete"
BEFORE DELETE ON "attendance_record_history"
BEGIN SELECT RAISE(ABORT, 'attendance record history is append-only'); END;

CREATE TRIGGER "attendance_register_status_history_no_update"
BEFORE UPDATE ON "attendance_register_status_history"
BEGIN SELECT RAISE(ABORT, 'attendance register status history is append-only'); END;

CREATE TRIGGER "attendance_register_status_history_no_delete"
BEFORE DELETE ON "attendance_register_status_history"
BEGIN SELECT RAISE(ABORT, 'attendance register status history is append-only'); END;

CREATE TRIGGER "attendance_excuses_no_delete"
BEFORE DELETE ON "attendance_excuses"
BEGIN SELECT RAISE(ABORT, 'attendance excuses are permanent records'); END;

CREATE TRIGGER "attendance_excuse_documents_no_delete"
BEFORE DELETE ON "attendance_excuse_documents"
BEGIN SELECT RAISE(ABORT, 'attendance excuse documents are permanent records'); END;

CREATE TRIGGER "attendance_excuse_status_history_no_update"
BEFORE UPDATE ON "attendance_excuse_status_history"
BEGIN SELECT RAISE(ABORT, 'attendance excuse status history is append-only'); END;

CREATE TRIGGER "attendance_excuse_status_history_no_delete"
BEFORE DELETE ON "attendance_excuse_status_history"
BEGIN SELECT RAISE(ABORT, 'attendance excuse status history is append-only'); END;

-- Default attendance policy for existing branches. Existing rows are preserved.
INSERT OR IGNORE INTO "attendance_configurations" (
  "id", "organization_id", "branch_id", "mode", "school_start_time", "school_end_time",
  "late_threshold_minutes", "early_departure_threshold_minutes", "require_complete_register",
  "allow_reopen", "repeated_absence_threshold", "consecutive_absence_threshold",
  "notify_guardians_on_absence", "notify_guardians_on_late", "notify_guardians_on_early_leave",
  "created_at", "updated_at"
)
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  b."organization_id", b."id", 'DAILY', '08:00', '14:00', 15, 15, true, true, 3, 3, true, true, true,
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "branches" b;

INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description", "created_at") VALUES
('perm-attendance-register-view', 'attendance.register.view', 'attendance.register', 'view', 'branch', 'View attendance registers', 'عرض سجلات الحضور', 'View daily attendance registers and records.', CURRENT_TIMESTAMP),
('perm-attendance-record-create', 'attendance.record.create', 'attendance.record', 'create', 'branch', 'Record attendance', 'تسجيل الحضور', 'Create daily attendance records and mark students.', CURRENT_TIMESTAMP),
('perm-attendance-record-update', 'attendance.record.update', 'attendance.record', 'update', 'branch', 'Edit attendance', 'تعديل الحضور', 'Edit attendance records before or after authorized reopening.', CURRENT_TIMESTAMP),
('perm-attendance-record-bulk', 'attendance.record.bulk', 'attendance.record', 'update', 'branch', 'Bulk mark attendance', 'تسجيل الحضور الجماعي', 'Bulk mark unrecorded students in an open register.', CURRENT_TIMESTAMP),
('perm-attendance-register-submit', 'attendance.register.submit', 'attendance.register', 'update', 'branch', 'Submit attendance register', 'إرسال سجل الحضور', 'Submit a register for review.', CURRENT_TIMESTAMP),
('perm-attendance-register-finalize', 'attendance.register.finalize', 'attendance.register', 'approve', 'branch', 'Finalize attendance register', 'اعتماد سجل الحضور', 'Finalize a complete attendance register.', CURRENT_TIMESTAMP),
('perm-attendance-register-reopen', 'attendance.register.reopen', 'attendance.register', 'approve', 'branch', 'Reopen attendance register', 'إعادة فتح سجل الحضور', 'Reopen a finalized register with a mandatory reason.', CURRENT_TIMESTAMP),
('perm-attendance-exception-record', 'attendance.exception.record', 'attendance.exception', 'create', 'branch', 'Record attendance on an exception day', 'تسجيل الحضور في يوم استثنائي', 'Record attendance on a non-working day with a mandatory reason.', CURRENT_TIMESTAMP),
('perm-attendance-excuse-submit', 'attendance.excuse.submit', 'attendance.excuse', 'create', 'branch', 'Submit absence excuses', 'تقديم أعذار الغياب', 'Submit an excuse for an absence.', CURRENT_TIMESTAMP),
('perm-attendance-excuse-review', 'attendance.excuse.review', 'attendance.excuse', 'update', 'branch', 'Review absence excuses', 'مراجعة أعذار الغياب', 'Review and return absence excuses for correction.', CURRENT_TIMESTAMP),
('perm-attendance-excuse-approve', 'attendance.excuse.approve', 'attendance.excuse', 'approve', 'branch', 'Approve absence excuses', 'اعتماد أعذار الغياب', 'Approve an absence excuse without erasing the absence.', CURRENT_TIMESTAMP),
('perm-attendance-excuse-reject', 'attendance.excuse.reject', 'attendance.excuse', 'approve', 'branch', 'Reject absence excuses', 'رفض أعذار الغياب', 'Reject an absence excuse with a mandatory reason.', CURRENT_TIMESTAMP),
('perm-attendance-report-view', 'attendance.report.view', 'attendance.report', 'view', 'branch', 'View attendance reports', 'عرض تقارير الحضور', 'View attendance summaries and registers.', CURRENT_TIMESTAMP),
('perm-attendance-report-export', 'attendance.report.export', 'attendance.report', 'export', 'branch', 'Export attendance reports', 'تصدير تقارير الحضور', 'Export attendance reports to CSV.', CURRENT_TIMESTAMP),
('perm-attendance-settings-manage', 'attendance.settings.manage', 'attendance.settings', 'manage', 'branch', 'Manage attendance settings', 'إدارة إعدادات الحضور', 'Manage attendance mode, times, thresholds, and notification preferences.', CURRENT_TIMESTAMP),
('perm-attendance-parent-view', 'attendance.parent.view', 'attendance.parent', 'view', 'branch', 'View linked student attendance', 'عرض حضور الطلاب المرتبطين', 'Read-only attendance visibility for linked guardians and students.', CURRENT_TIMESTAMP),
('perm-attendance-notification-view', 'attendance.notification.view', 'attendance.notification', 'view', 'branch', 'View attendance notifications', 'عرض إشعارات الحضور', 'View internal attendance notifications for the current user.', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON p."code" LIKE 'attendance.%'
WHERE r."code" = 'administrator' AND r."is_system" = 1;

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON p."code" IN (
  'attendance.register.view', 'attendance.record.create', 'attendance.record.update',
  'attendance.record.bulk', 'attendance.register.submit', 'attendance.excuse.submit',
  'attendance.report.view', 'attendance.notification.view'
)
WHERE r."code" = 'staff' AND r."is_system" = 1;

CREATE TRIGGER "attendance_configurations_validate_insert"
BEFORE INSERT ON "attendance_configurations"
WHEN NEW."mode" NOT IN ('DAILY', 'PERIOD')
  OR NEW."school_start_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]'
  OR NEW."school_end_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]'
  OR NEW."late_threshold_minutes" < 0
  OR NEW."early_departure_threshold_minutes" < 0
  OR NEW."repeated_absence_threshold" < 1
  OR NEW."consecutive_absence_threshold" < 1
BEGIN SELECT RAISE(ABORT, 'invalid attendance configuration'); END;

CREATE TRIGGER "attendance_configurations_validate_update"
BEFORE UPDATE ON "attendance_configurations"
WHEN NEW."mode" NOT IN ('DAILY', 'PERIOD')
  OR NEW."school_start_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]'
  OR NEW."school_end_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]'
  OR NEW."late_threshold_minutes" < 0
  OR NEW."early_departure_threshold_minutes" < 0
  OR NEW."repeated_absence_threshold" < 1
  OR NEW."consecutive_absence_threshold" < 1
BEGIN SELECT RAISE(ABORT, 'invalid attendance configuration'); END;

CREATE TRIGGER "attendance_registers_validate_insert"
BEFORE INSERT ON "attendance_registers"
WHEN NEW."mode" NOT IN ('DAILY', 'PERIOD')
  OR NEW."status" NOT IN ('OPEN', 'IN_PROGRESS', 'SUBMITTED', 'FINALIZED', 'REOPENED')
  OR NEW."expected_count" < 0
  OR NEW."recorded_count" < 0
  OR NEW."recorded_count" > NEW."expected_count"
  OR (NEW."is_exception" = true AND (NEW."exception_reason" IS NULL OR length(trim(NEW."exception_reason")) = 0))
BEGIN SELECT RAISE(ABORT, 'invalid attendance register'); END;

CREATE TRIGGER "attendance_registers_validate_update"
BEFORE UPDATE ON "attendance_registers"
WHEN NEW."mode" NOT IN ('DAILY', 'PERIOD')
  OR NEW."status" NOT IN ('OPEN', 'IN_PROGRESS', 'SUBMITTED', 'FINALIZED', 'REOPENED')
  OR NEW."expected_count" < 0
  OR NEW."recorded_count" < 0
  OR NEW."recorded_count" > NEW."expected_count"
  OR (NEW."is_exception" = true AND (NEW."exception_reason" IS NULL OR length(trim(NEW."exception_reason")) = 0))
BEGIN SELECT RAISE(ABORT, 'invalid attendance register'); END;

CREATE TRIGGER "attendance_records_validate_insert"
BEFORE INSERT ON "attendance_records"
WHEN NEW."mode" NOT IN ('DAILY', 'PERIOD')
  OR NEW."status" NOT IN ('NOT_RECORDED', 'PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'EARLY_LEAVE')
  OR (NEW."arrival_time" IS NOT NULL AND NEW."arrival_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]')
  OR (NEW."early_departure_time" IS NOT NULL AND NEW."early_departure_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]')
  OR (NEW."late_minutes" IS NOT NULL AND NEW."late_minutes" < 0)
  OR (NEW."early_leave_minutes" IS NOT NULL AND NEW."early_leave_minutes" < 0)
BEGIN SELECT RAISE(ABORT, 'invalid attendance record'); END;

CREATE TRIGGER "attendance_records_validate_update"
BEFORE UPDATE ON "attendance_records"
WHEN NEW."mode" NOT IN ('DAILY', 'PERIOD')
  OR NEW."status" NOT IN ('NOT_RECORDED', 'PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'EARLY_LEAVE')
  OR (NEW."arrival_time" IS NOT NULL AND NEW."arrival_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]')
  OR (NEW."early_departure_time" IS NOT NULL AND NEW."early_departure_time" NOT GLOB '[0-2][0-9]:[0-5][0-9]')
  OR (NEW."late_minutes" IS NOT NULL AND NEW."late_minutes" < 0)
  OR (NEW."early_leave_minutes" IS NOT NULL AND NEW."early_leave_minutes" < 0)
BEGIN SELECT RAISE(ABORT, 'invalid attendance record'); END;

CREATE TRIGGER "attendance_excuses_validate_insert"
BEFORE INSERT ON "attendance_excuses"
WHEN NEW."status" NOT IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION')
  OR NEW."date_from" > NEW."date_to"
  OR length(trim(NEW."reason")) = 0
BEGIN SELECT RAISE(ABORT, 'invalid attendance excuse'); END;

CREATE TRIGGER "attendance_excuses_validate_update"
BEFORE UPDATE ON "attendance_excuses"
WHEN NEW."status" NOT IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION')
  OR NEW."date_from" > NEW."date_to"
  OR length(trim(NEW."reason")) = 0
BEGIN SELECT RAISE(ABORT, 'invalid attendance excuse'); END;

CREATE TRIGGER "attendance_notifications_validate_insert"
BEFORE INSERT ON "attendance_notifications"
WHEN NEW."status" NOT IN ('UNREAD', 'READ')
BEGIN SELECT RAISE(ABORT, 'invalid attendance notification status'); END;

CREATE TRIGGER "attendance_notifications_validate_update"
BEFORE UPDATE ON "attendance_notifications"
WHEN NEW."status" NOT IN ('UNREAD', 'READ')
BEGIN SELECT RAISE(ABORT, 'invalid attendance notification status'); END;
