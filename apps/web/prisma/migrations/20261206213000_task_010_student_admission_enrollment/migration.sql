-- CreateTable
CREATE TABLE "number_sequences" (
    "organization_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "next_value" INTEGER NOT NULL DEFAULT 1,
    "updated_at" DATETIME NOT NULL,

    PRIMARY KEY ("organization_id", "key"),
    CONSTRAINT "number_sequences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "admission_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "application_prefix" TEXT NOT NULL DEFAULT 'APP',
    "student_prefix" TEXT NOT NULL DEFAULT 'STU',
    "guardian_prefix" TEXT NOT NULL DEFAULT 'GRD',
    "require_documents_for_approval" BOOLEAN NOT NULL DEFAULT true,
    "duplicate_name_dob_warning" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "admission_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "admission_document_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "admission_document_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "students" (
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
    CONSTRAINT "students_status_check" CHECK ("status" IN ('ACTIVE', 'INACTIVE', 'GRADUATED', 'WITHDRAWN', 'ARCHIVED')),
    CONSTRAINT "students_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_person_profile_id_fkey" FOREIGN KEY ("organization_id", "person_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_photo_attachment_id_fkey" FOREIGN KEY ("organization_id", "photo_attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "students_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "guardians" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "person_profile_id" TEXT NOT NULL,
    "guardian_number" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "occupation" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "guardians_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "guardians_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "guardians_organization_id_person_profile_id_fkey" FOREIGN KEY ("organization_id", "person_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "guardians_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "admission_applications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "grade_id" TEXT NOT NULL,
    "application_number" TEXT NOT NULL,
    "application_date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "student_name_en" TEXT NOT NULL,
    "student_name_ar" TEXT NOT NULL,
    "date_of_birth" DATETIME NOT NULL,
    "place_of_birth" TEXT,
    "gender" TEXT NOT NULL,
    "nationality" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "previous_school" TEXT,
    "guardian_name_en" TEXT NOT NULL,
    "guardian_name_ar" TEXT,
    "guardian_phone" TEXT NOT NULL,
    "guardian_email" TEXT,
    "guardian_relationship" TEXT,
    "notes" TEXT,
    "submitted_at" DATETIME,
    "decided_at" DATETIME,
    "decided_by" TEXT,
    "decision_reason" TEXT,
    "student_id" TEXT,
    "enrollment_pending" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "admission_applications_status_check" CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING', 'WAITLISTED', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'ENROLLED')),
    CONSTRAINT "admission_applications_gender_check" CHECK ("gender" IN ('MALE', 'FEMALE', 'UNSPECIFIED')),
    CONSTRAINT "admission_applications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_stage_id_fkey" FOREIGN KEY ("organization_id", "stage_id") REFERENCES "educational_stages" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_grade_id_fkey" FOREIGN KEY ("organization_id", "grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_applications_organization_id_decided_by_fkey" FOREIGN KEY ("organization_id", "decided_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "admission_application_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "review_status" TEXT NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "uploaded_by" TEXT NOT NULL,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "admission_application_documents_review_status_check" CHECK ("review_status" IN ('PENDING', 'ACCEPTED', 'REJECTED', 'REPLACEMENT_REQUIRED')),
    CONSTRAINT "admission_application_documents_version_check" CHECK ("version" > 0),
    CONSTRAINT "admission_application_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_application_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_application_documents_organization_id_application_id_fkey" FOREIGN KEY ("organization_id", "application_id") REFERENCES "admission_applications" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "admission_application_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_application_documents_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "admission_document_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_application_documents_organization_id_uploaded_by_fkey" FOREIGN KEY ("organization_id", "uploaded_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_application_documents_organization_id_reviewed_by_fkey" FOREIGN KEY ("organization_id", "reviewed_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "admission_decisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT,
    "from_status" TEXT NOT NULL,
    "to_status" TEXT NOT NULL,
    "decided_by" TEXT NOT NULL,
    "decided_at" DATETIME NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "admission_decisions_decision_check" CHECK ("decision" IN ('APPROVED', 'REJECTED', 'WAITLISTED', 'RETURNED')),
    CONSTRAINT "admission_decisions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_decisions_organization_id_application_id_fkey" FOREIGN KEY ("organization_id", "application_id") REFERENCES "admission_applications" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "admission_decisions_organization_id_decided_by_fkey" FOREIGN KEY ("organization_id", "decided_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "admission_application_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "comment" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "admission_application_events_type_check" CHECK ("event_type" IN ('CREATED', 'UPDATED', 'SUBMITTED', 'STATUS_CHANGED', 'NOTE', 'DOCUMENT_REQUESTED', 'DECISION')),
    CONSTRAINT "admission_application_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "admission_application_events_organization_id_application_id_fkey" FOREIGN KEY ("organization_id", "application_id") REFERENCES "admission_applications" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "admission_application_events_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "student_status_history_to_status_check" CHECK ("to_status" IN ('ACTIVE', 'INACTIVE', 'GRADUATED', 'WITHDRAWN', 'ARCHIVED')),
    CONSTRAINT "student_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_status_history_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_status_history_organization_id_changed_by_fkey" FOREIGN KEY ("organization_id", "changed_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_enrollments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "application_id" TEXT,
    "academic_year_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "grade_id" TEXT NOT NULL,
    "section_id" TEXT NOT NULL,
    "enrollment_date" DATETIME NOT NULL,
    "enrollment_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_enrollments_type_check" CHECK ("enrollment_type" IN ('NEW', 'RETURNING', 'GRADE_PROGRESSION', 'TRANSFER', 'RE_ADMISSION')),
    CONSTRAINT "student_enrollments_status_check" CHECK ("status" IN ('ACTIVE', 'COMPLETED', 'TRANSFERRED', 'WITHDRAWN', 'CANCELLED')),
    CONSTRAINT "student_enrollments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_application_id_fkey" FOREIGN KEY ("organization_id", "application_id") REFERENCES "admission_applications" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_stage_id_fkey" FOREIGN KEY ("organization_id", "stage_id") REFERENCES "educational_stages" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_grade_id_fkey" FOREIGN KEY ("organization_id", "grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_section_id_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_enrollments_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "enrollment_transfers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "from_enrollment_id" TEXT NOT NULL,
    "to_enrollment_id" TEXT NOT NULL,
    "transfer_type" TEXT NOT NULL,
    "from_branch_id" TEXT NOT NULL,
    "to_branch_id" TEXT NOT NULL,
    "from_grade_id" TEXT NOT NULL,
    "to_grade_id" TEXT NOT NULL,
    "from_section_id" TEXT NOT NULL,
    "to_section_id" TEXT NOT NULL,
    "effective_date" DATETIME NOT NULL,
    "reason" TEXT,
    "transferred_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "enrollment_transfers_type_check" CHECK ("transfer_type" IN ('SECTION', 'GRADE', 'BRANCH')),
    CONSTRAINT "enrollment_transfers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_from_enrollment_id_fkey" FOREIGN KEY ("organization_id", "from_enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_to_enrollment_id_fkey" FOREIGN KEY ("organization_id", "to_enrollment_id") REFERENCES "student_enrollments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_from_branch_id_fkey" FOREIGN KEY ("organization_id", "from_branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_to_branch_id_fkey" FOREIGN KEY ("organization_id", "to_branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_from_grade_id_fkey" FOREIGN KEY ("organization_id", "from_grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_to_grade_id_fkey" FOREIGN KEY ("organization_id", "to_grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_from_section_id_fkey" FOREIGN KEY ("organization_id", "from_section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_to_section_id_fkey" FOREIGN KEY ("organization_id", "to_section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "enrollment_transfers_organization_id_transferred_by_fkey" FOREIGN KEY ("organization_id", "transferred_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_guardian_student_links" (
    "organization_id" TEXT NOT NULL,
    "guardian_profile_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "relationship" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_emergency" BOOLEAN NOT NULL DEFAULT false,
    "is_authorized_pickup" BOOLEAN NOT NULL DEFAULT false,
    "can_receive_communications" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,

    PRIMARY KEY ("organization_id", "guardian_profile_id", "student_profile_id"),
    CONSTRAINT "guardian_student_links_organization_id_guardian_profile_id_fkey" FOREIGN KEY ("organization_id", "guardian_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "guardian_student_links_organization_id_student_profile_id_fkey" FOREIGN KEY ("organization_id", "student_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_guardian_student_links" ("created_at", "updated_at", "guardian_profile_id", "organization_id", "relationship", "student_profile_id") SELECT "created_at", "created_at", "guardian_profile_id", "organization_id", "relationship", "student_profile_id" FROM "guardian_student_links";
DROP TABLE "guardian_student_links";
ALTER TABLE "new_guardian_student_links" RENAME TO "guardian_student_links";
CREATE INDEX "guardian_student_links_student_profile_id_idx" ON "guardian_student_links"("student_profile_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "admission_settings_organization_id_key" ON "admission_settings"("organization_id");

-- CreateIndex
CREATE INDEX "admission_document_categories_organization_id_is_active_display_order_idx" ON "admission_document_categories"("organization_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "admission_document_categories_organization_id_code_key" ON "admission_document_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "admission_document_categories_organization_id_id_key" ON "admission_document_categories"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "students_person_profile_id_key" ON "students"("person_profile_id");

-- CreateIndex
CREATE INDEX "students_organization_id_branch_id_status_idx" ON "students"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "students_organization_id_student_number_idx" ON "students"("organization_id", "student_number");

-- CreateIndex
CREATE UNIQUE INDEX "students_organization_id_student_number_key" ON "students"("organization_id", "student_number");

-- CreateIndex
CREATE UNIQUE INDEX "students_organization_id_person_profile_id_key" ON "students"("organization_id", "person_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_organization_id_id_key" ON "students"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "guardians_person_profile_id_key" ON "guardians"("person_profile_id");

-- CreateIndex
CREATE INDEX "guardians_organization_id_branch_id_is_active_idx" ON "guardians"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE INDEX "guardians_organization_id_phone_idx" ON "guardians"("organization_id", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "guardians_organization_id_guardian_number_key" ON "guardians"("organization_id", "guardian_number");

-- CreateIndex
CREATE UNIQUE INDEX "guardians_organization_id_person_profile_id_key" ON "guardians"("organization_id", "person_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "guardians_organization_id_id_key" ON "guardians"("organization_id", "id");

-- CreateIndex
CREATE INDEX "admission_applications_organization_id_branch_id_status_idx" ON "admission_applications"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "admission_applications_organization_id_academic_year_id_grade_id_status_idx" ON "admission_applications"("organization_id", "academic_year_id", "grade_id", "status");

-- CreateIndex
CREATE INDEX "admission_applications_organization_id_student_name_en_idx" ON "admission_applications"("organization_id", "student_name_en");

-- CreateIndex
CREATE INDEX "admission_applications_organization_id_student_name_ar_idx" ON "admission_applications"("organization_id", "student_name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "admission_applications_organization_id_application_number_key" ON "admission_applications"("organization_id", "application_number");

-- CreateIndex
CREATE UNIQUE INDEX "admission_applications_organization_id_id_key" ON "admission_applications"("organization_id", "id");

-- CreateIndex
CREATE INDEX "admission_application_documents_organization_id_application_id_is_current_idx" ON "admission_application_documents"("organization_id", "application_id", "is_current");

-- CreateIndex
CREATE INDEX "admission_application_documents_organization_id_review_status_idx" ON "admission_application_documents"("organization_id", "review_status");

-- CreateIndex
CREATE UNIQUE INDEX "admission_application_documents_application_id_category_id_version_key" ON "admission_application_documents"("application_id", "category_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "admission_application_documents_organization_id_id_key" ON "admission_application_documents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "admission_decisions_organization_id_application_id_decided_at_idx" ON "admission_decisions"("organization_id", "application_id", "decided_at");

-- CreateIndex
CREATE INDEX "admission_application_events_organization_id_application_id_created_at_idx" ON "admission_application_events"("organization_id", "application_id", "created_at");

-- CreateIndex
CREATE INDEX "student_status_history_organization_id_student_id_created_at_idx" ON "student_status_history"("organization_id", "student_id", "created_at");

-- CreateIndex
CREATE INDEX "student_enrollments_organization_id_student_id_status_idx" ON "student_enrollments"("organization_id", "student_id", "status");

-- CreateIndex
CREATE INDEX "student_enrollments_organization_id_branch_id_academic_year_id_status_idx" ON "student_enrollments"("organization_id", "branch_id", "academic_year_id", "status");

-- CreateIndex
CREATE INDEX "student_enrollments_organization_id_section_id_status_idx" ON "student_enrollments"("organization_id", "section_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_enrollments_organization_id_id_key" ON "student_enrollments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "enrollment_transfers_organization_id_from_enrollment_id_idx" ON "enrollment_transfers"("organization_id", "from_enrollment_id");

-- CreateIndex
CREATE INDEX "enrollment_transfers_organization_id_effective_date_idx" ON "enrollment_transfers"("organization_id", "effective_date");

-- CreateIndex
CREATE UNIQUE INDEX "enrollment_transfers_organization_id_to_enrollment_id_key" ON "enrollment_transfers"("organization_id", "to_enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollment_transfers_organization_id_id_key" ON "enrollment_transfers"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attachments_organization_id_id_key" ON "attachments"("organization_id", "id");


-- Partial uniqueness: one active enrollment per student, one current document version per
-- category, and one primary guardian per student.
CREATE UNIQUE INDEX "student_enrollments_one_active_per_student"
  ON "student_enrollments"("organization_id", "student_id")
  WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "admission_application_documents_one_current"
  ON "admission_application_documents"("organization_id", "application_id", "category_id")
  WHERE "is_current" = 1;

CREATE UNIQUE INDEX "guardian_student_links_one_primary"
  ON "guardian_student_links"("organization_id", "student_profile_id")
  WHERE "is_primary" = 1;

-- Cross-entity type and ownership guards that foreign keys alone cannot express.
CREATE TRIGGER "students_profile_type_insert"
BEFORE INSERT ON "students"
WHEN NOT EXISTS (
  SELECT 1 FROM "person_profiles" p
  WHERE p."organization_id" = NEW."organization_id"
    AND p."id" = NEW."person_profile_id"
    AND p."profile_type" = 'STUDENT'
)
BEGIN
  SELECT RAISE(ABORT, 'student must reference a STUDENT person profile');
END;

CREATE TRIGGER "students_profile_type_update"
BEFORE UPDATE OF "organization_id", "person_profile_id" ON "students"
WHEN NOT EXISTS (
  SELECT 1 FROM "person_profiles" p
  WHERE p."organization_id" = NEW."organization_id"
    AND p."id" = NEW."person_profile_id"
    AND p."profile_type" = 'STUDENT'
)
BEGIN
  SELECT RAISE(ABORT, 'student must reference a STUDENT person profile');
END;

CREATE TRIGGER "guardians_profile_type_insert"
BEFORE INSERT ON "guardians"
WHEN NOT EXISTS (
  SELECT 1 FROM "person_profiles" p
  WHERE p."organization_id" = NEW."organization_id"
    AND p."id" = NEW."person_profile_id"
    AND p."profile_type" = 'GUARDIAN'
)
BEGIN
  SELECT RAISE(ABORT, 'guardian must reference a GUARDIAN person profile');
END;

CREATE TRIGGER "guardians_profile_type_update"
BEFORE UPDATE OF "organization_id", "person_profile_id" ON "guardians"
WHEN NOT EXISTS (
  SELECT 1 FROM "person_profiles" p
  WHERE p."organization_id" = NEW."organization_id"
    AND p."id" = NEW."person_profile_id"
    AND p."profile_type" = 'GUARDIAN'
)
BEGIN
  SELECT RAISE(ABORT, 'guardian must reference a GUARDIAN person profile');
END;

CREATE TRIGGER "guardian_student_links_type_insert"
BEFORE INSERT ON "guardian_student_links"
WHEN NOT EXISTS (
  SELECT 1
  FROM "person_profiles" gp
  JOIN "person_profiles" sp ON sp."organization_id" = gp."organization_id"
  WHERE gp."organization_id" = NEW."organization_id"
    AND gp."id" = NEW."guardian_profile_id"
    AND gp."profile_type" = 'GUARDIAN'
    AND sp."id" = NEW."student_profile_id"
    AND sp."profile_type" = 'STUDENT'
)
BEGIN
  SELECT RAISE(ABORT, 'guardian link must reference a guardian and a student profile');
END;

CREATE TRIGGER "guardian_student_links_type_update"
BEFORE UPDATE OF "organization_id", "guardian_profile_id", "student_profile_id" ON "guardian_student_links"
WHEN NOT EXISTS (
  SELECT 1
  FROM "person_profiles" gp
  JOIN "person_profiles" sp ON sp."organization_id" = gp."organization_id"
  WHERE gp."organization_id" = NEW."organization_id"
    AND gp."id" = NEW."guardian_profile_id"
    AND gp."profile_type" = 'GUARDIAN'
    AND sp."id" = NEW."student_profile_id"
    AND sp."profile_type" = 'STUDENT'
)
BEGIN
  SELECT RAISE(ABORT, 'guardian link must reference a guardian and a student profile');
END;

CREATE TRIGGER "admission_applications_grade_stage_insert"
BEFORE INSERT ON "admission_applications"
WHEN NOT EXISTS (
  SELECT 1 FROM "grades" g
  WHERE g."organization_id" = NEW."organization_id"
    AND g."id" = NEW."grade_id"
    AND g."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'application grade does not belong to the requested stage');
END;

CREATE TRIGGER "admission_applications_grade_stage_update"
BEFORE UPDATE OF "organization_id", "stage_id", "grade_id" ON "admission_applications"
WHEN NOT EXISTS (
  SELECT 1 FROM "grades" g
  WHERE g."organization_id" = NEW."organization_id"
    AND g."id" = NEW."grade_id"
    AND g."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'application grade does not belong to the requested stage');
END;

CREATE TRIGGER "admission_applications_branch_stage_insert"
BEFORE INSERT ON "admission_applications"
WHEN NOT EXISTS (
  SELECT 1 FROM "branch_stages" bs
  WHERE bs."organization_id" = NEW."organization_id"
    AND bs."branch_id" = NEW."branch_id"
    AND bs."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'requested stage is not offered by the branch');
END;

CREATE TRIGGER "admission_applications_branch_stage_update"
BEFORE UPDATE OF "organization_id", "branch_id", "stage_id" ON "admission_applications"
WHEN NOT EXISTS (
  SELECT 1 FROM "branch_stages" bs
  WHERE bs."organization_id" = NEW."organization_id"
    AND bs."branch_id" = NEW."branch_id"
    AND bs."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'requested stage is not offered by the branch');
END;

CREATE TRIGGER "student_enrollments_section_match_insert"
BEFORE INSERT ON "student_enrollments"
WHEN NOT EXISTS (
  SELECT 1 FROM "sections" s
  WHERE s."organization_id" = NEW."organization_id"
    AND s."id" = NEW."section_id"
    AND s."branch_id" = NEW."branch_id"
    AND s."academic_year_id" = NEW."academic_year_id"
    AND s."grade_id" = NEW."grade_id"
    AND s."status" = 'ACTIVE'
)
BEGIN
  SELECT RAISE(ABORT, 'enrollment section does not match branch, year, or grade');
END;

CREATE TRIGGER "student_enrollments_section_match_update"
BEFORE UPDATE OF "organization_id", "branch_id", "academic_year_id", "grade_id", "section_id" ON "student_enrollments"
WHEN NOT EXISTS (
  SELECT 1 FROM "sections" s
  WHERE s."organization_id" = NEW."organization_id"
    AND s."id" = NEW."section_id"
    AND s."branch_id" = NEW."branch_id"
    AND s."academic_year_id" = NEW."academic_year_id"
    AND s."grade_id" = NEW."grade_id"
    AND s."status" = 'ACTIVE'
)
BEGIN
  SELECT RAISE(ABORT, 'enrollment section does not match branch, year, or grade');
END;

CREATE TRIGGER "student_enrollments_grade_stage_insert"
BEFORE INSERT ON "student_enrollments"
WHEN NOT EXISTS (
  SELECT 1 FROM "grades" g
  WHERE g."organization_id" = NEW."organization_id"
    AND g."id" = NEW."grade_id"
    AND g."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'enrollment grade does not belong to the stage');
END;

CREATE TRIGGER "student_enrollments_grade_stage_update"
BEFORE UPDATE OF "organization_id", "stage_id", "grade_id" ON "student_enrollments"
WHEN NOT EXISTS (
  SELECT 1 FROM "grades" g
  WHERE g."organization_id" = NEW."organization_id"
    AND g."id" = NEW."grade_id"
    AND g."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'enrollment grade does not belong to the stage');
END;

CREATE TRIGGER "student_enrollments_branch_stage_insert"
BEFORE INSERT ON "student_enrollments"
WHEN NOT EXISTS (
  SELECT 1 FROM "branch_stages" bs
  WHERE bs."organization_id" = NEW."organization_id"
    AND bs."branch_id" = NEW."branch_id"
    AND bs."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'enrollment stage is not offered by the branch');
END;

CREATE TRIGGER "student_enrollments_branch_stage_update"
BEFORE UPDATE OF "organization_id", "branch_id", "stage_id" ON "student_enrollments"
WHEN NOT EXISTS (
  SELECT 1 FROM "branch_stages" bs
  WHERE bs."organization_id" = NEW."organization_id"
    AND bs."branch_id" = NEW."branch_id"
    AND bs."stage_id" = NEW."stage_id"
)
BEGIN
  SELECT RAISE(ABORT, 'enrollment stage is not offered by the branch');
END;

CREATE TRIGGER "sections_capacity_guard_insert"
BEFORE INSERT ON "sections"
WHEN NEW."enrolled_count" > NEW."capacity" OR NEW."enrolled_count" < 0
BEGIN
  SELECT RAISE(ABORT, 'section enrolled count cannot exceed capacity');
END;

CREATE TRIGGER "sections_enrolled_count_guard_update"
BEFORE UPDATE OF "enrolled_count" ON "sections"
WHEN NEW."enrolled_count" > NEW."capacity" OR NEW."enrolled_count" < 0
BEGIN
  SELECT RAISE(ABORT, 'section enrolled count cannot exceed capacity');
END;

CREATE TRIGGER "sections_no_close_with_active_enrollments"
BEFORE UPDATE OF "status" ON "sections"
WHEN NEW."status" <> 'ACTIVE' AND OLD."status" = 'ACTIVE'
  AND EXISTS (
    SELECT 1 FROM "student_enrollments" e
    WHERE e."organization_id" = NEW."organization_id"
      AND e."section_id" = NEW."id"
      AND e."status" = 'ACTIVE'
  )
BEGIN
  SELECT RAISE(ABORT, 'section cannot close while it has active enrollments');
END;

-- Permanent records and history are not physically deleted.
CREATE TRIGGER "students_no_delete"
BEFORE DELETE ON "students"
BEGIN
  SELECT RAISE(ABORT, 'students are permanent records and cannot be deleted');
END;

CREATE TRIGGER "student_enrollments_no_delete"
BEFORE DELETE ON "student_enrollments"
BEGIN
  SELECT RAISE(ABORT, 'enrollments are historical records and cannot be deleted');
END;

CREATE TRIGGER "admission_applications_no_delete"
BEFORE DELETE ON "admission_applications"
BEGIN
  SELECT RAISE(ABORT, 'admission applications are historical records and cannot be deleted');
END;

CREATE TRIGGER "admission_application_documents_no_delete"
BEFORE DELETE ON "admission_application_documents"
BEGIN
  SELECT RAISE(ABORT, 'admission documents are historical records and cannot be deleted');
END;

CREATE TRIGGER "admission_application_events_no_update"
BEFORE UPDATE ON "admission_application_events"
BEGIN
  SELECT RAISE(ABORT, 'admission application events are append-only');
END;

CREATE TRIGGER "admission_application_events_no_delete"
BEFORE DELETE ON "admission_application_events"
BEGIN
  SELECT RAISE(ABORT, 'admission application events are append-only');
END;

CREATE TRIGGER "admission_decisions_no_update"
BEFORE UPDATE ON "admission_decisions"
BEGIN
  SELECT RAISE(ABORT, 'admission decisions are append-only');
END;

CREATE TRIGGER "admission_decisions_no_delete"
BEFORE DELETE ON "admission_decisions"
BEGIN
  SELECT RAISE(ABORT, 'admission decisions are append-only');
END;

CREATE TRIGGER "student_status_history_no_update"
BEFORE UPDATE ON "student_status_history"
BEGIN
  SELECT RAISE(ABORT, 'student status history is append-only');
END;

CREATE TRIGGER "student_status_history_no_delete"
BEFORE DELETE ON "student_status_history"
BEGIN
  SELECT RAISE(ABORT, 'student status history is append-only');
END;

CREATE TRIGGER "students_permanent_fields_update"
BEFORE UPDATE OF "organization_id", "person_profile_id", "student_number" ON "students"
WHEN NEW."organization_id" <> OLD."organization_id"
  OR NEW."person_profile_id" <> OLD."person_profile_id"
  OR NEW."student_number" <> OLD."student_number"
BEGIN
  SELECT RAISE(ABORT, 'student identity fields are immutable');
END;

CREATE TRIGGER "student_enrollments_identity_update"
BEFORE UPDATE OF "organization_id", "student_id", "academic_year_id", "stage_id", "grade_id", "section_id", "enrollment_type" ON "student_enrollments"
WHEN NEW."organization_id" <> OLD."organization_id"
  OR NEW."student_id" <> OLD."student_id"
  OR NEW."academic_year_id" <> OLD."academic_year_id"
  OR NEW."stage_id" <> OLD."stage_id"
  OR NEW."grade_id" <> OLD."grade_id"
  OR NEW."section_id" <> OLD."section_id"
  OR NEW."enrollment_type" <> OLD."enrollment_type"
BEGIN
  SELECT RAISE(ABORT, 'enrollment identity fields are immutable; create a transfer instead');
END;

CREATE TRIGGER "admission_application_documents_identity_update"
BEFORE UPDATE OF "organization_id", "application_id", "attachment_id", "category_id", "version" ON "admission_application_documents"
WHEN NEW."organization_id" <> OLD."organization_id"
  OR NEW."application_id" <> OLD."application_id"
  OR NEW."attachment_id" <> OLD."attachment_id"
  OR NEW."category_id" <> OLD."category_id"
  OR NEW."version" <> OLD."version"
BEGIN
  SELECT RAISE(ABORT, 'document file and version fields are immutable');
END;

-- Admission permissions. Existing administrators receive all new permissions.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
  ('perm-admission-application-view', 'admission.application.view', 'admission.application', 'view', 'branch', 'View admission applications', 'عرض طلبات القبول', 'View admission applications and history'),
  ('perm-admission-application-create', 'admission.application.create', 'admission.application', 'create', 'branch', 'Create admission applications', 'إنشاء طلبات القبول', 'Create draft admission applications'),
  ('perm-admission-application-update', 'admission.application.update', 'admission.application', 'update', 'branch', 'Edit admission applications', 'تعديل طلبات القبول', 'Edit draft or returned applications'),
  ('perm-admission-application-submit', 'admission.application.submit', 'admission.application', 'update', 'branch', 'Submit admission applications', 'تقديم طلبات القبول', 'Submit an application for review'),
  ('perm-admission-application-review', 'admission.application.review', 'admission.application', 'update', 'branch', 'Review admission applications', 'مراجعة طلبات القبول', 'Review, comment, and request documents'),
  ('perm-admission-application-approve', 'admission.application.approve', 'admission.application', 'approve', 'branch', 'Approve admission applications', 'اعتماد طلبات القبول', 'Approve applications and create students'),
  ('perm-admission-application-reject', 'admission.application.reject', 'admission.application', 'approve', 'branch', 'Reject admission applications', 'رفض طلبات القبول', 'Reject applications with a reason'),
  ('perm-admission-application-withdraw', 'admission.application.withdraw', 'admission.application', 'update', 'branch', 'Withdraw admission applications', 'سحب طلبات القبول', 'Withdraw applications'),
  ('perm-student-profile-view', 'student.profile.view', 'student.profile', 'view', 'branch', 'View student profiles', 'عرض ملفات الطلاب', 'View student profiles and history'),
  ('perm-student-profile-create', 'student.profile.create', 'student.profile', 'create', 'branch', 'Create student profiles', 'إنشاء ملفات الطلاب', 'Create student profiles through approval'),
  ('perm-student-profile-update', 'student.profile.update', 'student.profile', 'update', 'branch', 'Update student profiles', 'تحديث ملفات الطلاب', 'Update student profile data'),
  ('perm-student-profile-archive', 'student.profile.archive', 'student.profile', 'manage', 'branch', 'Archive student profiles', 'أرشفة ملفات الطلاب', 'Change student administrative status'),
  ('perm-student-document-view', 'student.document.view', 'student.document', 'view', 'branch', 'View student documents', 'عرض مستندات الطلاب', 'Download authorized student documents'),
  ('perm-student-document-upload', 'student.document.upload', 'student.document', 'create', 'branch', 'Upload student documents', 'رفع مستندات الطلاب', 'Upload admission and student documents'),
  ('perm-student-document-review', 'student.document.review', 'student.document', 'update', 'branch', 'Review student documents', 'مراجعة مستندات الطلاب', 'Accept, reject, or request replacement documents'),
  ('perm-guardian-view', 'guardian.view', 'guardian', 'view', 'branch', 'View guardians', 'عرض أولياء الأمور', 'View guardian records and links'),
  ('perm-guardian-manage', 'guardian.manage', 'guardian', 'manage', 'branch', 'Manage guardians', 'إدارة أولياء الأمور', 'Create, update, and link guardians'),
  ('perm-enrollment-view', 'enrollment.view', 'enrollment', 'view', 'branch', 'View enrollments', 'عرض التسجيلات', 'View enrollment and transfer history'),
  ('perm-enrollment-create', 'enrollment.create', 'enrollment', 'create', 'branch', 'Create enrollments', 'إنشاء التسجيلات', 'Enroll students into sections'),
  ('perm-enrollment-transfer', 'enrollment.transfer', 'enrollment', 'update', 'branch', 'Transfer students', 'نقل الطلاب', 'Transfer students between sections, grades, or branches'),
  ('perm-enrollment-withdraw', 'enrollment.withdraw', 'enrollment', 'update', 'branch', 'Withdraw students', 'سحب الطلاب', 'Withdraw an active enrollment'),
  ('perm-enrollment-readmit', 'enrollment.readmit', 'enrollment', 'create', 'branch', 'Re-admit students', 'إعادة قبول الطلاب', 'Re-admit a withdrawn student'),
  ('perm-admission-settings-manage', 'admission.settings.manage', 'admission.settings', 'manage', 'organization', 'Manage admission settings', 'إدارة إعدادات القبول', 'Manage document categories and admission policy');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" LIKE 'admission.%' OR p."code" LIKE 'student.%' OR p."code" LIKE 'guardian.%' OR p."code" LIKE 'enrollment.%'
WHERE r."code" = 'administrator' AND r."is_system" = 1;

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN (
  'admission.application.view', 'student.profile.view', 'student.document.view',
  'student.document.upload', 'guardian.view', 'enrollment.view'
)
WHERE r."code" = 'staff' AND r."is_system" = 1;

-- Admission settings and starter document categories for existing organizations.
INSERT INTO "admission_settings" ("id", "organization_id", "application_prefix", "student_prefix", "guardian_prefix", "require_documents_for_approval", "duplicate_name_dob_warning", "created_at", "updated_at")
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  o."id", 'APP', 'STU', 'GRD', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" o
WHERE NOT EXISTS (
  SELECT 1 FROM "admission_settings" s WHERE s."organization_id" = o."id"
);

WITH defaults(code, name_en, name_ar, is_required, display_order) AS (
  VALUES
    ('birth_certificate', 'Birth certificate', 'شهادة الميلاد', true, 0),
    ('student_id', 'Student identity document', 'وثيقة هوية الطالب', true, 1),
    ('previous_school_report', 'Previous school report', 'كشف المدرسة السابقة', false, 2),
    ('student_photo', 'Student photo', 'صورة الطالب', false, 3),
    ('other', 'Other document', 'مستند آخر', false, 4)
)
INSERT INTO "admission_document_categories" ("id", "organization_id", "code", "name_en", "name_ar", "is_required", "is_active", "display_order", "created_at", "updated_at")
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  o."id", d.code, d.name_en, d.name_ar, d.is_required, true, d.display_order, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" o
CROSS JOIN defaults d
WHERE NOT EXISTS (
  SELECT 1 FROM "admission_document_categories" c
  WHERE c."organization_id" = o."id" AND c."code" = d.code
);
