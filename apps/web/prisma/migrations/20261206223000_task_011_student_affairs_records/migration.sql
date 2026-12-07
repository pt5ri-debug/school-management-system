-- Rebuild students and student_status_history to extend status checks.
-- SQLite cannot alter CHECK constraints in place; existing rows and all indexes/triggers are preserved.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "students_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "person_profile_id" TEXT NOT NULL,
    "student_number" TEXT NOT NULL,
    "date_of_birth" DATETIME NOT NULL,
    "place_of_birth" TEXT,
    "gender" TEXT NOT NULL,
    "nationality" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "previous_school" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "photo_attachment_id" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "students_gender_check" CHECK ("gender" IN ('MALE', 'FEMALE', 'UNSPECIFIED')),
    CONSTRAINT "students_status_check" CHECK ("status" IN ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'GRADUATED', 'WITHDRAWN', 'TRANSFERRED', 'ARCHIVED')),
    CONSTRAINT "students_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_person_profile_id_fkey" FOREIGN KEY ("organization_id", "person_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_photo_attachment_id_fkey" FOREIGN KEY ("organization_id", "photo_attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "students_new" SELECT * FROM "students";
DROP TABLE "students";
ALTER TABLE "students_new" RENAME TO "students";
CREATE INDEX "students_organization_id_branch_id_status_idx" ON "students"("organization_id", "branch_id", "status");
CREATE UNIQUE INDEX "students_organization_id_id_key" ON "students"("organization_id", "id");
CREATE UNIQUE INDEX "students_organization_id_person_profile_id_key" ON "students"("organization_id", "person_profile_id");
CREATE INDEX "students_organization_id_student_number_idx" ON "students"("organization_id", "student_number");
CREATE UNIQUE INDEX "students_organization_id_student_number_key" ON "students"("organization_id", "student_number");
CREATE UNIQUE INDEX "students_person_profile_id_key" ON "students"("person_profile_id");
CREATE TRIGGER "students_profile_type_insert" BEFORE INSERT ON "students" WHEN NOT EXISTS (SELECT 1 FROM "person_profiles" p WHERE p."organization_id" = NEW."organization_id" AND p."id" = NEW."person_profile_id" AND p."profile_type" = 'STUDENT') BEGIN SELECT RAISE(ABORT, 'student must reference a STUDENT person profile'); END;
CREATE TRIGGER "students_profile_type_update" BEFORE UPDATE OF "organization_id", "person_profile_id" ON "students" WHEN NOT EXISTS (SELECT 1 FROM "person_profiles" p WHERE p."organization_id" = NEW."organization_id" AND p."id" = NEW."person_profile_id" AND p."profile_type" = 'STUDENT') BEGIN SELECT RAISE(ABORT, 'student must reference a STUDENT person profile'); END;
CREATE TRIGGER "students_no_delete" BEFORE DELETE ON "students" BEGIN SELECT RAISE(ABORT, 'students are permanent records and cannot be deleted'); END;
CREATE TRIGGER "students_permanent_fields_update" BEFORE UPDATE OF "organization_id", "person_profile_id", "student_number" ON "students" WHEN NEW."organization_id" <> OLD."organization_id" OR NEW."person_profile_id" <> OLD."person_profile_id" OR NEW."student_number" <> OLD."student_number" BEGIN SELECT RAISE(ABORT, 'student identity fields are immutable'); END;

CREATE TABLE "student_status_history_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "effective_date" DATETIME,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_status_history_to_status_check" CHECK ("to_status" IN ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'GRADUATED', 'WITHDRAWN', 'TRANSFERRED', 'ARCHIVED')),
    CONSTRAINT "student_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_status_history_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_status_history_organization_id_changed_by_fkey" FOREIGN KEY ("organization_id", "changed_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "student_status_history_new" ("id", "organization_id", "student_id", "from_status", "to_status", "reason", "changed_by", "created_at")
SELECT "id", "organization_id", "student_id", "from_status", "to_status", "reason", "changed_by", "created_at" FROM "student_status_history";
DROP TABLE "student_status_history";
ALTER TABLE "student_status_history_new" RENAME TO "student_status_history";
CREATE INDEX "student_status_history_organization_id_student_id_created_at_idx" ON "student_status_history"("organization_id", "student_id", "created_at");
CREATE TRIGGER "student_status_history_no_update" BEFORE UPDATE ON "student_status_history" BEGIN SELECT RAISE(ABORT, 'student status history is append-only'); END;
CREATE TRIGGER "student_status_history_no_delete" BEFORE DELETE ON "student_status_history" BEGIN SELECT RAISE(ABORT, 'student status history is append-only'); END;

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
-- CreateTable
CREATE TABLE "student_affairs_request_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_affairs_request_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_affairs_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "request_type_id" TEXT NOT NULL,
    "request_number" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "description" TEXT NOT NULL,
    "submitted_by" TEXT,
    "assigned_to" TEXT,
    "review_comments" TEXT,
    "decision" TEXT,
    "rejection_reason" TEXT,
    "submitted_at" DATETIME,
    "due_date" DATETIME,
    "completed_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_affairs_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_affairs_requests_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_affairs_requests_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_affairs_requests_organization_id_request_type_id_fkey" FOREIGN KEY ("organization_id", "request_type_id") REFERENCES "student_affairs_request_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_affairs_request_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "comment" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_affairs_request_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_affairs_request_status_history_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "student_affairs_requests" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_affairs_request_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_affairs_request_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_affairs_request_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_affairs_request_documents_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "student_affairs_requests" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_affairs_request_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_transfers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "request_id" TEXT,
    "transfer_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "from_enrollment_id" TEXT NOT NULL,
    "to_branch_id" TEXT,
    "to_grade_id" TEXT,
    "to_section_id" TEXT,
    "destination_school" TEXT,
    "effective_date" DATETIME NOT NULL,
    "reason" TEXT NOT NULL,
    "rejection_reason" TEXT,
    "requested_by" TEXT NOT NULL,
    "reviewed_by" TEXT,
    "approved_by" TEXT,
    "completed_at" DATETIME,
    "enrollment_transfer_id" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_transfers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_from_enrollment_id_fkey" FOREIGN KEY ("organization_id", "from_enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_to_branch_id_fkey" FOREIGN KEY ("organization_id", "to_branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_to_grade_id_fkey" FOREIGN KEY ("organization_id", "to_grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_to_section_id_fkey" FOREIGN KEY ("organization_id", "to_section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_enrollment_transfer_id_fkey" FOREIGN KEY ("organization_id", "enrollment_transfer_id") REFERENCES "enrollment_transfers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfers_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "student_affairs_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_transfer_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "transfer_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_transfer_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfer_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_transfer_documents_organization_id_transfer_id_fkey" FOREIGN KEY ("organization_id", "transfer_id") REFERENCES "student_transfers" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_transfer_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "clearance_requirements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "clearance_requirements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_withdrawals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "request_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reason" TEXT NOT NULL,
    "requested_effective_date" DATETIME NOT NULL,
    "final_withdrawal_date" DATETIME,
    "rejection_reason" TEXT,
    "requested_by" TEXT NOT NULL,
    "reviewed_by" TEXT,
    "approved_by" TEXT,
    "completed_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_withdrawals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_withdrawals_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_withdrawals_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_withdrawals_organization_id_enrollment_id_fkey" FOREIGN KEY ("organization_id", "enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_withdrawals_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "student_affairs_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_clearances" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "withdrawal_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "completed_at" DATETIME,
    "completed_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_clearances_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_clearances_organization_id_withdrawal_id_fkey" FOREIGN KEY ("organization_id", "withdrawal_id") REFERENCES "student_withdrawals" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_clearances_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_clearance_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "clearance_id" TEXT NOT NULL,
    "requirement_id" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_clearance_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_clearance_items_organization_id_clearance_id_fkey" FOREIGN KEY ("organization_id", "clearance_id") REFERENCES "student_clearances" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_clearance_items_organization_id_requirement_id_fkey" FOREIGN KEY ("organization_id", "requirement_id") REFERENCES "clearance_requirements" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_re_admissions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "withdrawal_id" TEXT NOT NULL,
    "request_id" TEXT,
    "section_id" TEXT,
    "new_enrollment_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reason" TEXT NOT NULL,
    "effective_date" DATETIME NOT NULL,
    "rejection_reason" TEXT,
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "completed_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_re_admissions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_re_admissions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_re_admissions_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_re_admissions_organization_id_withdrawal_id_fkey" FOREIGN KEY ("organization_id", "withdrawal_id") REFERENCES "student_withdrawals" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_re_admissions_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "student_affairs_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_re_admissions_organization_id_section_id_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_re_admissions_organization_id_new_enrollment_id_fkey" FOREIGN KEY ("organization_id", "new_enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "official_document_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "official_document_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "official_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "document_number" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "issue_date" DATETIME NOT NULL,
    "issued_by" TEXT NOT NULL,
    "recipient" TEXT,
    "destination" TEXT,
    "snapshot" TEXT NOT NULL,
    "verification_code" TEXT NOT NULL,
    "revoked_at" DATETIME,
    "revoked_by" TEXT,
    "revocation_reason" TEXT,
    "reprint_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "official_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "official_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "official_documents_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "official_documents_organization_id_template_id_fkey" FOREIGN KEY ("organization_id", "template_id") REFERENCES "official_document_templates" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "official_document_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "note" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "official_document_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "official_document_events_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "official_documents" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_administrative_notes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "confidentiality" TEXT NOT NULL DEFAULT 'NORMAL',
    "author_id" TEXT NOT NULL,
    "updated_by" TEXT,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_administrative_notes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_administrative_notes_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_administrative_notes_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_administrative_note_attachments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "note_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_administrative_note_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_administrative_note_attachments_organization_id_note_id_fkey" FOREIGN KEY ("organization_id", "note_id") REFERENCES "student_administrative_notes" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_administrative_note_attachments_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "student_affairs_request_types_organization_id_is_active_display_order_idx" ON "student_affairs_request_types"("organization_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "student_affairs_request_types_organization_id_code_key" ON "student_affairs_request_types"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "student_affairs_request_types_organization_id_id_key" ON "student_affairs_request_types"("organization_id", "id");

-- CreateIndex
CREATE INDEX "student_affairs_requests_organization_id_branch_id_status_created_at_idx" ON "student_affairs_requests"("organization_id", "branch_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "student_affairs_requests_organization_id_student_id_created_at_idx" ON "student_affairs_requests"("organization_id", "student_id", "created_at");

-- CreateIndex
CREATE INDEX "student_affairs_requests_organization_id_request_type_id_status_idx" ON "student_affairs_requests"("organization_id", "request_type_id", "status");

-- CreateIndex
CREATE INDEX "student_affairs_requests_organization_id_assigned_to_status_idx" ON "student_affairs_requests"("organization_id", "assigned_to", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_affairs_requests_organization_id_request_number_key" ON "student_affairs_requests"("organization_id", "request_number");

-- CreateIndex
CREATE UNIQUE INDEX "student_affairs_requests_organization_id_id_key" ON "student_affairs_requests"("organization_id", "id");

-- CreateIndex
CREATE INDEX "student_affairs_request_status_history_organization_id_request_id_created_at_idx" ON "student_affairs_request_status_history"("organization_id", "request_id", "created_at");

-- CreateIndex
CREATE INDEX "student_affairs_request_documents_organization_id_request_id_created_at_idx" ON "student_affairs_request_documents"("organization_id", "request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_affairs_request_documents_organization_id_request_id_attachment_id_key" ON "student_affairs_request_documents"("organization_id", "request_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_affairs_request_documents_organization_id_id_key" ON "student_affairs_request_documents"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_transfers_request_id_key" ON "student_transfers"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_transfers_enrollment_transfer_id_key" ON "student_transfers"("enrollment_transfer_id");

-- CreateIndex
CREATE INDEX "student_transfers_organization_id_branch_id_status_created_at_idx" ON "student_transfers"("organization_id", "branch_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "student_transfers_organization_id_student_id_created_at_idx" ON "student_transfers"("organization_id", "student_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_transfers_organization_id_id_key" ON "student_transfers"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_transfers_organization_id_request_id_key" ON "student_transfers"("organization_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_transfers_organization_id_enrollment_transfer_id_key" ON "student_transfers"("organization_id", "enrollment_transfer_id");

-- CreateIndex
CREATE INDEX "student_transfer_documents_organization_id_transfer_id_created_at_idx" ON "student_transfer_documents"("organization_id", "transfer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_transfer_documents_organization_id_transfer_id_attachment_id_key" ON "student_transfer_documents"("organization_id", "transfer_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_transfer_documents_organization_id_id_key" ON "student_transfer_documents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "clearance_requirements_organization_id_is_active_display_order_idx" ON "clearance_requirements"("organization_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "clearance_requirements_organization_id_code_key" ON "clearance_requirements"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "clearance_requirements_organization_id_id_key" ON "clearance_requirements"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_withdrawals_request_id_key" ON "student_withdrawals"("request_id");

-- CreateIndex
CREATE INDEX "student_withdrawals_organization_id_branch_id_status_created_at_idx" ON "student_withdrawals"("organization_id", "branch_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "student_withdrawals_organization_id_student_id_created_at_idx" ON "student_withdrawals"("organization_id", "student_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_withdrawals_organization_id_enrollment_id_key" ON "student_withdrawals"("organization_id", "enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_withdrawals_organization_id_id_key" ON "student_withdrawals"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_withdrawals_organization_id_request_id_key" ON "student_withdrawals"("organization_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_clearances_withdrawal_id_key" ON "student_clearances"("withdrawal_id");

-- CreateIndex
CREATE INDEX "student_clearances_organization_id_student_id_status_idx" ON "student_clearances"("organization_id", "student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_clearances_organization_id_id_key" ON "student_clearances"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_clearances_organization_id_withdrawal_id_key" ON "student_clearances"("organization_id", "withdrawal_id");

-- CreateIndex
CREATE INDEX "student_clearance_items_organization_id_clearance_id_status_idx" ON "student_clearance_items"("organization_id", "clearance_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_clearance_items_organization_id_clearance_id_requirement_id_key" ON "student_clearance_items"("organization_id", "clearance_id", "requirement_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_clearance_items_organization_id_id_key" ON "student_clearance_items"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_re_admissions_request_id_key" ON "student_re_admissions"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_re_admissions_new_enrollment_id_key" ON "student_re_admissions"("new_enrollment_id");

-- CreateIndex
CREATE INDEX "student_re_admissions_organization_id_branch_id_status_created_at_idx" ON "student_re_admissions"("organization_id", "branch_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "student_re_admissions_organization_id_student_id_created_at_idx" ON "student_re_admissions"("organization_id", "student_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_re_admissions_organization_id_withdrawal_id_key" ON "student_re_admissions"("organization_id", "withdrawal_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_re_admissions_organization_id_id_key" ON "student_re_admissions"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_re_admissions_organization_id_request_id_key" ON "student_re_admissions"("organization_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_re_admissions_organization_id_new_enrollment_id_key" ON "student_re_admissions"("organization_id", "new_enrollment_id");

-- CreateIndex
CREATE INDEX "official_document_templates_organization_id_is_active_display_order_idx" ON "official_document_templates"("organization_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "official_document_templates_organization_id_code_key" ON "official_document_templates"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "official_document_templates_organization_id_id_key" ON "official_document_templates"("organization_id", "id");

-- CreateIndex
CREATE INDEX "official_documents_organization_id_branch_id_status_issue_date_idx" ON "official_documents"("organization_id", "branch_id", "status", "issue_date");

-- CreateIndex
CREATE INDEX "official_documents_organization_id_student_id_issue_date_idx" ON "official_documents"("organization_id", "student_id", "issue_date");

-- CreateIndex
CREATE UNIQUE INDEX "official_documents_organization_id_document_number_key" ON "official_documents"("organization_id", "document_number");

-- CreateIndex
CREATE UNIQUE INDEX "official_documents_organization_id_verification_code_key" ON "official_documents"("organization_id", "verification_code");

-- CreateIndex
CREATE UNIQUE INDEX "official_documents_organization_id_id_key" ON "official_documents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "official_document_events_organization_id_document_id_created_at_idx" ON "official_document_events"("organization_id", "document_id", "created_at");

-- CreateIndex
CREATE INDEX "student_administrative_notes_organization_id_branch_id_student_id_created_at_idx" ON "student_administrative_notes"("organization_id", "branch_id", "student_id", "created_at");

-- CreateIndex
CREATE INDEX "student_administrative_notes_organization_id_confidentiality_created_at_idx" ON "student_administrative_notes"("organization_id", "confidentiality", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_administrative_notes_organization_id_id_key" ON "student_administrative_notes"("organization_id", "id");

-- CreateIndex
CREATE INDEX "student_administrative_note_attachments_organization_id_note_id_created_at_idx" ON "student_administrative_note_attachments"("organization_id", "note_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_administrative_note_attachments_organization_id_note_id_attachment_id_key" ON "student_administrative_note_attachments"("organization_id", "note_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_administrative_note_attachments_organization_id_id_key" ON "student_administrative_note_attachments"("organization_id", "id");
-- Append-only and permanent-record protections for student affairs data.
CREATE TRIGGER "student_affairs_requests_no_delete" BEFORE DELETE ON "student_affairs_requests" BEGIN SELECT RAISE(ABORT, 'student affairs requests are permanent records'); END;
CREATE TRIGGER "student_affairs_request_status_history_no_update" BEFORE UPDATE ON "student_affairs_request_status_history" BEGIN SELECT RAISE(ABORT, 'request status history is append-only'); END;
CREATE TRIGGER "student_affairs_request_status_history_no_delete" BEFORE DELETE ON "student_affairs_request_status_history" BEGIN SELECT RAISE(ABORT, 'request status history is append-only'); END;
CREATE TRIGGER "student_affairs_request_documents_no_delete" BEFORE DELETE ON "student_affairs_request_documents" BEGIN SELECT RAISE(ABORT, 'request documents are permanent records'); END;
CREATE TRIGGER "student_transfers_no_delete" BEFORE DELETE ON "student_transfers" BEGIN SELECT RAISE(ABORT, 'student transfers are permanent records'); END;
CREATE TRIGGER "student_transfer_documents_no_delete" BEFORE DELETE ON "student_transfer_documents" BEGIN SELECT RAISE(ABORT, 'transfer documents are permanent records'); END;
CREATE TRIGGER "student_withdrawals_no_delete" BEFORE DELETE ON "student_withdrawals" BEGIN SELECT RAISE(ABORT, 'student withdrawals are permanent records'); END;
CREATE TRIGGER "student_clearances_no_delete" BEFORE DELETE ON "student_clearances" BEGIN SELECT RAISE(ABORT, 'student clearances are permanent records'); END;
CREATE TRIGGER "student_clearance_items_no_delete" BEFORE DELETE ON "student_clearance_items" BEGIN SELECT RAISE(ABORT, 'student clearance items are permanent records'); END;
CREATE TRIGGER "student_re_admissions_no_delete" BEFORE DELETE ON "student_re_admissions" BEGIN SELECT RAISE(ABORT, 'student re-admissions are permanent records'); END;
CREATE TRIGGER "official_documents_no_delete" BEFORE DELETE ON "official_documents" BEGIN SELECT RAISE(ABORT, 'official documents are permanent records'); END;
CREATE TRIGGER "official_documents_immutable" BEFORE UPDATE OF "organization_id", "branch_id", "student_id", "template_id", "document_number", "document_type", "issue_date", "issued_by", "snapshot", "verification_code" ON "official_documents" WHEN NEW."organization_id" <> OLD."organization_id" OR NEW."branch_id" <> OLD."branch_id" OR NEW."student_id" <> OLD."student_id" OR NEW."template_id" <> OLD."template_id" OR NEW."document_number" <> OLD."document_number" OR NEW."document_type" <> OLD."document_type" OR NEW."issue_date" <> OLD."issue_date" OR NEW."issued_by" <> OLD."issued_by" OR NEW."snapshot" <> OLD."snapshot" OR NEW."verification_code" <> OLD."verification_code" BEGIN SELECT RAISE(ABORT, 'issued official documents are immutable except status and reprint metadata'); END;
CREATE TRIGGER "official_document_events_no_update" BEFORE UPDATE ON "official_document_events" BEGIN SELECT RAISE(ABORT, 'official document events are append-only'); END;
CREATE TRIGGER "official_document_events_no_delete" BEFORE DELETE ON "official_document_events" BEGIN SELECT RAISE(ABORT, 'official document events are append-only'); END;
CREATE TRIGGER "student_administrative_notes_no_delete" BEFORE DELETE ON "student_administrative_notes" BEGIN SELECT RAISE(ABORT, 'administrative notes are archived, not deleted'); END;
CREATE TRIGGER "student_administrative_note_attachments_no_delete" BEFORE DELETE ON "student_administrative_note_attachments" BEGIN SELECT RAISE(ABORT, 'administrative note attachments are permanent records'); END;
-- Student affairs permissions. New installations also synchronize these definitions at runtime.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description", "created_at") VALUES
('perm-student-affairs-record-view', 'student-affairs.record.view', 'student-affairs.record', 'view', 'branch', 'View student affairs records', 'عرض سجلات شؤون الطلاب', 'View consolidated student affairs records and history.', CURRENT_TIMESTAMP),
('perm-student-affairs-confidential-view', 'student-affairs.confidential.view', 'student-affairs.confidential', 'view', 'branch', 'View confidential student affairs records', 'عرض سجلات شؤون الطلاب السرية', 'View restricted and confidential administrative notes.', CURRENT_TIMESTAMP),
('perm-student-affairs-request-view', 'student-affairs.request.view', 'student-affairs.request', 'view', 'branch', 'View student affairs requests', 'عرض طلبات شؤون الطلاب', 'View requests, documents, and status history.', CURRENT_TIMESTAMP),
('perm-student-affairs-request-create', 'student-affairs.request.create', 'student-affairs.request', 'create', 'branch', 'Create student affairs requests', 'إنشاء طلبات شؤون الطلاب', 'Create and submit administrative requests.', CURRENT_TIMESTAMP),
('perm-student-affairs-request-review', 'student-affairs.request.review', 'student-affairs.request', 'update', 'branch', 'Review student affairs requests', 'مراجعة طلبات شؤون الطلاب', 'Review, assign, and return requests for correction.', CURRENT_TIMESTAMP),
('perm-student-affairs-request-approve', 'student-affairs.request.approve', 'student-affairs.request', 'approve', 'branch', 'Approve student affairs requests', 'اعتماد طلبات شؤون الطلاب', 'Approve requests and complete approved workflows.', CURRENT_TIMESTAMP),
('perm-student-affairs-request-reject', 'student-affairs.request.reject', 'student-affairs.request', 'approve', 'branch', 'Reject student affairs requests', 'رفض طلبات شؤون الطلاب', 'Reject requests with a mandatory reason.', CURRENT_TIMESTAMP),
('perm-student-affairs-transfer-manage', 'student-affairs.transfer.manage', 'student-affairs.transfer', 'manage', 'branch', 'Manage student transfers', 'إدارة نقل الطلاب', 'Create, approve, and complete section, grade, branch, and external transfers.', CURRENT_TIMESTAMP),
('perm-student-affairs-withdrawal-manage', 'student-affairs.withdrawal.manage', 'student-affairs.withdrawal', 'manage', 'branch', 'Manage student withdrawals', 'إدارة سحب الطلاب', 'Create, approve, complete withdrawals and update clearance items.', CURRENT_TIMESTAMP),
('perm-student-affairs-readmission-approve', 'student-affairs.readmission.approve', 'student-affairs.readmission', 'approve', 'branch', 'Approve student re-admissions', 'اعتماد إعادة قبول الطلاب', 'Approve and complete re-admission into a new enrollment.', CURRENT_TIMESTAMP),
('perm-student-affairs-document-issue', 'student-affairs.document.issue', 'student-affairs.document', 'create', 'branch', 'Issue official documents', 'إصدار المستندات الرسمية', 'Issue and reprint authorized official documents and certificates.', CURRENT_TIMESTAMP),
('perm-student-affairs-document-revoke', 'student-affairs.document.revoke', 'student-affairs.document', 'approve', 'branch', 'Revoke official documents', 'إلغاء المستندات الرسمية', 'Revoke issued documents with a mandatory reason.', CURRENT_TIMESTAMP),
('perm-student-affairs-note-view', 'student-affairs.note.view', 'student-affairs.note', 'view', 'branch', 'View administrative notes', 'عرض الملاحظات الإدارية', 'View non-confidential administrative notes.', CURRENT_TIMESTAMP),
('perm-student-affairs-note-manage', 'student-affairs.note.manage', 'student-affairs.note', 'manage', 'branch', 'Manage administrative notes', 'إدارة الملاحظات الإدارية', 'Create, update, archive, and attach files to administrative notes.', CURRENT_TIMESTAMP),
('perm-student-affairs-report-view', 'student-affairs.report.view', 'student-affairs.report', 'view', 'branch', 'View student affairs reports', 'عرض تقارير شؤون الطلاب', 'View aggregate student affairs reports.', CURRENT_TIMESTAMP),
('perm-student-affairs-report-export', 'student-affairs.report.export', 'student-affairs.report', 'export', 'branch', 'Export student affairs reports', 'تصدير تقارير شؤون الطلاب', 'Export aggregate reports to CSV.', CURRENT_TIMESTAMP),
('perm-student-affairs-settings-manage', 'student-affairs.settings.manage', 'student-affairs.settings', 'manage', 'organization', 'Manage student affairs settings', 'إدارة إعدادات شؤون الطلاب', 'Manage request types, clearance requirements, and document templates.', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON p."code" LIKE 'student-affairs.%'
WHERE r."code" = 'administrator' AND r."is_system" = 1;

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON p."code" IN (
  'student-affairs.record.view', 'student-affairs.request.view', 'student-affairs.request.create',
  'student-affairs.note.view', 'student-affairs.report.view'
)
WHERE r."code" = 'staff' AND r."is_system" = 1;
-- Starter request types and bilingual document templates for existing organizations.
WITH defaults(code, name_en, name_ar, category, requires_approval, display_order) AS (
  VALUES
    ('ENROLLMENT_CERTIFICATE', 'Enrollment certificate request', 'طلب شهادة قيد', 'CERTIFICATE', true, 10),
    ('STATUS_CERTIFICATE', 'Student status certificate request', 'طلب شهادة حالة طالب', 'CERTIFICATE', true, 20),
    ('ACADEMIC_STATEMENT', 'Academic statement request', 'طلب بيان أكاديمي', 'CERTIFICATE', true, 30),
    ('TRANSFER', 'Transfer request', 'طلب نقل', 'TRANSFER', true, 40),
    ('WITHDRAWAL', 'Withdrawal request', 'طلب سحب', 'WITHDRAWAL', true, 50),
    ('RE_ADMISSION', 'Re-admission request', 'طلب إعادة قبول', 'RE_ADMISSION', true, 60),
    ('DATA_CORRECTION', 'Personal data correction request', 'طلب تصحيح بيانات شخصية', 'RECORDS', true, 70),
    ('CONTACT_UPDATE', 'Contact information update request', 'طلب تحديث بيانات الاتصال', 'RECORDS', false, 80),
    ('DOCUMENT_COLLECTION', 'Document collection request', 'طلب استلام مستند', 'DOCUMENTS', false, 90),
    ('OFFICIAL_LETTER', 'Official letter request', 'طلب خطاب رسمي', 'LETTER', true, 100),
    ('OTHER', 'Other administrative request', 'طلب إداري آخر', 'GENERAL', true, 110)
)
INSERT OR IGNORE INTO "student_affairs_request_types" ("id", "organization_id", "code", "name_en", "name_ar", "category", "requires_approval", "is_active", "display_order", "created_at", "updated_at")
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  o."id", d.code, d.name_en, d.name_ar, d.category, d.requires_approval, true, d.display_order, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" o CROSS JOIN defaults d;

WITH templates(code, name_en, name_ar, document_type, title_en, title_ar, body_en, body_ar, display_order) AS (
  VALUES
    ('ENROLLMENT_CERTIFICATE', 'Student enrollment certificate', 'شهادة قيد طالب', 'ENROLLMENT_CERTIFICATE', 'STUDENT ENROLLMENT CERTIFICATE', 'شهادة قيد طالب',
     'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) is enrolled at {{branchNameEn}} for the academic year {{academicYearName}}, grade {{gradeNameEn}}, section {{sectionNameEn}}.',
     'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) مسجل في {{branchNameAr}} للعام الدراسي {{academicYearName}}، الصف {{gradeNameAr}}، الشعبة {{sectionNameAr}}.', 10),
    ('STATUS_CERTIFICATE', 'Student status certificate', 'شهادة حالة طالب', 'STATUS_CERTIFICATE', 'STUDENT STATUS CERTIFICATE', 'شهادة حالة طالب',
     'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) has the administrative status {{studentStatus}} as of {{issueDate}}.',
     'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) حالته الإدارية {{studentStatusAr}} بتاريخ {{issueDate}}.', 20),
    ('TRANSFER_CERTIFICATE', 'Transfer certificate', 'شهادة نقل', 'TRANSFER_CERTIFICATE', 'TRANSFER CERTIFICATE', 'شهادة نقل',
     'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) has completed the transfer process from {{branchNameEn}} effective {{effectiveDate}}.',
     'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) أكمل إجراءات النقل من {{branchNameAr}} اعتباراً من {{effectiveDate}}.', 30),
    ('WITHDRAWAL_CERTIFICATE', 'Withdrawal certificate', 'شهادة سحب', 'WITHDRAWAL_CERTIFICATE', 'WITHDRAWAL CERTIFICATE', 'شهادة سحب',
     'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) withdrew from {{branchNameEn}} effective {{effectiveDate}}.',
     'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) انسحب من {{branchNameAr}} اعتباراً من {{effectiveDate}}.', 40),
    ('CLEARANCE_LETTER', 'Student clearance letter', 'خطاب براءة ذمة طالب', 'CLEARANCE_LETTER', 'STUDENT CLEARANCE LETTER', 'خطاب براءة ذمة طالب',
     'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) has completed the configured school clearance checklist for the withdrawal dated {{effectiveDate}}.',
     'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) أكمل قائمة البراءة المكونة من {{clearanceSummaryAr}} بتاريخ {{effectiveDate}}.', 50),
    ('OFFICIAL_LETTER', 'Official administrative letter', 'خطاب إداري رسمي', 'OFFICIAL_LETTER', 'OFFICIAL LETTER', 'خطاب رسمي',
     'To whom it may concern: this letter confirms the student affairs record of {{studentNameEn}} (student number {{studentNumber}}) at {{branchNameEn}}.',
     'إلى من يهمه الأمر: يفيد هذا الخطاب بالسجل الإداري للطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) في {{branchNameAr}}.', 60)
)
INSERT OR IGNORE INTO "official_document_templates" ("id", "organization_id", "code", "name_en", "name_ar", "document_type", "title_en", "title_ar", "body_en", "body_ar", "requires_approval", "is_active", "display_order", "created_at", "updated_at")
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  o."id", t.code, t.name_en, t.name_ar, t.document_type, t.title_en, t.title_ar, t.body_en, t.body_ar, true, true, t.display_order, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" o CROSS JOIN templates t;
