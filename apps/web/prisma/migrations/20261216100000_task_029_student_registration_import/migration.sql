-- AlterTable
ALTER TABLE "guardians" ADD COLUMN "national_id" TEXT;
ALTER TABLE "guardians" ADD COLUMN "qualification" TEXT;

-- AlterTable
ALTER TABLE "student_enrollments" ADD COLUMN "enrollment_note" TEXT;
ALTER TABLE "student_enrollments" ADD COLUMN "enrollment_registration_type" TEXT;
ALTER TABLE "student_enrollments" ADD COLUMN "exemptions" TEXT;
ALTER TABLE "student_enrollments" ADD COLUMN "foreign_language" TEXT;
ALTER TABLE "student_enrollments" ADD COLUMN "second_language" TEXT;
ALTER TABLE "student_enrollments" ADD COLUMN "specialization" TEXT;

-- AlterTable
ALTER TABLE "students" ADD COLUMN "chronic_diseases" TEXT;
ALTER TABLE "students" ADD COLUMN "country_coming_from" TEXT;
ALTER TABLE "students" ADD COLUMN "educational_governorate" TEXT;
ALTER TABLE "students" ADD COLUMN "guardianship_reason" TEXT;
ALTER TABLE "students" ADD COLUMN "inclusion_status" TEXT;
ALTER TABLE "students" ADD COLUMN "national_id" TEXT;
ALTER TABLE "students" ADD COLUMN "non_egyptian_birth_date" DATETIME;
ALTER TABLE "students" ADD COLUMN "original_nationality" TEXT;
ALTER TABLE "students" ADD COLUMN "other_nationality" TEXT;
ALTER TABLE "students" ADD COLUMN "registration_number" TEXT;
ALTER TABLE "students" ADD COLUMN "registration_type" TEXT;
ALTER TABLE "students" ADD COLUMN "religion" TEXT;
ALTER TABLE "students" ADD COLUMN "school_student_code" TEXT;
ALTER TABLE "students" ADD COLUMN "student_code" TEXT;

-- CreateTable
CREATE TABLE "student_import_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PREVIEWED',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_rows" INTEGER NOT NULL DEFAULT 0,
    "invalid_rows" INTEGER NOT NULL DEFAULT 0,
    "duplicate_rows" INTEGER NOT NULL DEFAULT 0,
    "imported_rows" INTEGER NOT NULL DEFAULT 0,
    "skipped_rows" INTEGER NOT NULL DEFAULT 0,
    "failed_rows" INTEGER NOT NULL DEFAULT 0,
    "uploaded_by" TEXT NOT NULL,
    "completed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_import_batches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_import_batches_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_import_batches_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_import_batches_organization_id_uploaded_by_fkey" FOREIGN KEY ("organization_id", "uploaded_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_import_rows" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "row_number" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'VALID',
    "student_id" TEXT,
    "duplicate_student_id" TEXT,
    "duplicate_reason" TEXT,
    "errors_json" TEXT,
    "raw_data" TEXT NOT NULL,
    "normalized_data" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_import_rows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_import_rows_organization_id_batch_id_fkey" FOREIGN KEY ("organization_id", "batch_id") REFERENCES "student_import_batches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_import_rows_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_import_rows_organization_id_duplicate_student_id_fkey" FOREIGN KEY ("organization_id", "duplicate_student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "student_import_batches_organization_id_created_at_idx" ON "student_import_batches"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "student_import_batches_organization_id_status_idx" ON "student_import_batches"("organization_id", "status");

-- CreateIndex
CREATE INDEX "student_import_batches_organization_id_branch_id_academic_year_id_idx" ON "student_import_batches"("organization_id", "branch_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_import_batches_organization_id_id_key" ON "student_import_batches"("organization_id", "id");

-- CreateIndex
CREATE INDEX "student_import_rows_organization_id_batch_id_status_idx" ON "student_import_rows"("organization_id", "batch_id", "status");

-- CreateIndex
CREATE INDEX "student_import_rows_organization_id_row_number_idx" ON "student_import_rows"("organization_id", "row_number");

-- CreateIndex
CREATE UNIQUE INDEX "student_import_rows_organization_id_id_key" ON "student_import_rows"("organization_id", "id");

-- CreateIndex
CREATE INDEX "guardians_organization_id_national_id_idx" ON "guardians"("organization_id", "national_id");

-- CreateIndex
CREATE INDEX "students_organization_id_national_id_idx" ON "students"("organization_id", "national_id");

-- CreateIndex
CREATE INDEX "students_organization_id_school_student_code_idx" ON "students"("organization_id", "school_student_code");

-- CreateIndex
CREATE INDEX "students_organization_id_student_code_idx" ON "students"("organization_id", "student_code");

-- CreateIndex
CREATE INDEX "students_organization_id_registration_number_idx" ON "students"("organization_id", "registration_number");
