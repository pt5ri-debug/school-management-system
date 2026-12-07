-- CreateTable
CREATE TABLE "libraries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "location_en" TEXT,
    "location_ar" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "max_borrowing_limit" INTEGER NOT NULL DEFAULT 5,
    "default_loan_days" INTEGER NOT NULL DEFAULT 14,
    "max_renewals" INTEGER NOT NULL DEFAULT 1,
    "renewal_days" INTEGER NOT NULL DEFAULT 7,
    "allow_reservations" BOOLEAN NOT NULL DEFAULT true,
    "reservation_hold_days" INTEGER NOT NULL DEFAULT 3,
    "max_active_reservations" INTEGER NOT NULL DEFAULT 3,
    "allow_students" BOOLEAN NOT NULL DEFAULT true,
    "allow_staff" BOOLEAN NOT NULL DEFAULT true,
    "allow_other" BOOLEAN NOT NULL DEFAULT false,
    "require_active_enrollment" BOOLEAN NOT NULL DEFAULT true,
    "block_on_overdue" BOOLEAN NOT NULL DEFAULT true,
    "block_on_lost" BOOLEAN NOT NULL DEFAULT true,
    "block_on_open_incident" BOOLEAN NOT NULL DEFAULT true,
    "overdue_grace_days" INTEGER NOT NULL DEFAULT 0,
    "overdue_fine_per_day_minor" INTEGER NOT NULL DEFAULT 0,
    "lost_charge_minor" INTEGER,
    "damaged_charge_minor" INTEGER,
    "replacement_charge_minor" INTEGER,
    "auto_charge_overdue" BOOLEAN NOT NULL DEFAULT false,
    "auto_charge_lost" BOOLEAN NOT NULL DEFAULT false,
    "auto_charge_damaged" BOOLEAN NOT NULL DEFAULT false,
    "require_charge_approval" BOOLEAN NOT NULL DEFAULT true,
    "charge_currency_code" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "libraries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "libraries_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "library_opening_hours" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "opens_at" TEXT NOT NULL,
    "closes_at" TEXT NOT NULL,
    "is_closed" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "library_opening_hours_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "library_opening_hours_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_authors" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT,
    "normalized_name" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "book_authors_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_publishers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT,
    "normalized_name" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "book_publishers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "book_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_keywords" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "keyword_en" TEXT NOT NULL,
    "keyword_ar" TEXT,
    "normalized_keyword" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "book_keywords_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_titles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "isbn" TEXT,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "subtitle_en" TEXT,
    "subtitle_ar" TEXT,
    "publication_year" INTEGER,
    "edition" TEXT,
    "language_code" TEXT,
    "description_en" TEXT,
    "description_ar" TEXT,
    "classification_code" TEXT,
    "shelf_location" TEXT,
    "cover_attachment_id" TEXT,
    "acquisition_date" DATETIME,
    "acquisition_source" TEXT,
    "acquisition_cost_minor" INTEGER,
    "currency_code" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "book_titles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_title_authors" (
    "organization_id" TEXT NOT NULL,
    "title_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY ("title_id", "author_id"),
    CONSTRAINT "book_title_authors_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_authors_organization_id_title_id_fkey" FOREIGN KEY ("organization_id", "title_id") REFERENCES "book_titles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_authors_organization_id_author_id_fkey" FOREIGN KEY ("organization_id", "author_id") REFERENCES "book_authors" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_title_publishers" (
    "organization_id" TEXT NOT NULL,
    "title_id" TEXT NOT NULL,
    "publisher_id" TEXT NOT NULL,

    PRIMARY KEY ("title_id", "publisher_id"),
    CONSTRAINT "book_title_publishers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_publishers_organization_id_title_id_fkey" FOREIGN KEY ("organization_id", "title_id") REFERENCES "book_titles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_publishers_organization_id_publisher_id_fkey" FOREIGN KEY ("organization_id", "publisher_id") REFERENCES "book_publishers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_title_categories" (
    "organization_id" TEXT NOT NULL,
    "title_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,

    PRIMARY KEY ("title_id", "category_id"),
    CONSTRAINT "book_title_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_categories_organization_id_title_id_fkey" FOREIGN KEY ("organization_id", "title_id") REFERENCES "book_titles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_categories_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "book_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_title_keywords" (
    "organization_id" TEXT NOT NULL,
    "title_id" TEXT NOT NULL,
    "keyword_id" TEXT NOT NULL,

    PRIMARY KEY ("title_id", "keyword_id"),
    CONSTRAINT "book_title_keywords_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_keywords_organization_id_title_id_fkey" FOREIGN KEY ("organization_id", "title_id") REFERENCES "book_titles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_title_keywords_organization_id_keyword_id_fkey" FOREIGN KEY ("organization_id", "keyword_id") REFERENCES "book_keywords" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_copies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "title_id" TEXT NOT NULL,
    "copy_number" TEXT NOT NULL,
    "barcode" TEXT NOT NULL,
    "shelf_location" TEXT,
    "acquisition_date" DATETIME,
    "acquisition_source" TEXT,
    "acquisition_cost_minor" INTEGER,
    "currency_code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "condition" TEXT NOT NULL DEFAULT 'GOOD',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "book_copies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_copies_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "book_copies_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "book_copies_organization_id_title_id_fkey" FOREIGN KEY ("organization_id", "title_id") REFERENCES "book_titles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "book_copy_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "copy_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "condition" TEXT,
    "reason" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "book_copy_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_copy_status_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "book_copy_status_history_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "book_copy_status_history_organization_id_copy_id_fkey" FOREIGN KEY ("organization_id", "copy_id") REFERENCES "book_copies" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "library_borrowers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "borrower_key" TEXT NOT NULL,
    "borrower_type" TEXT NOT NULL,
    "student_id" TEXT,
    "user_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "suspended_reason" TEXT,
    "suspended_at" DATETIME,
    "suspended_by" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "library_borrowers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "library_borrowers_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_borrowers_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_borrowers_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "library_loans" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "borrower_id" TEXT NOT NULL,
    "copy_id" TEXT NOT NULL,
    "loan_number" TEXT NOT NULL,
    "borrowed_at" DATETIME NOT NULL,
    "due_at" DATETIME NOT NULL,
    "returned_at" DATETIME,
    "return_condition" TEXT,
    "renewal_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "checkout_by" TEXT NOT NULL,
    "returned_by" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "library_loans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "library_loans_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_loans_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_loans_organization_id_borrower_id_fkey" FOREIGN KEY ("organization_id", "borrower_id") REFERENCES "library_borrowers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_loans_organization_id_copy_id_fkey" FOREIGN KEY ("organization_id", "copy_id") REFERENCES "book_copies" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "library_loan_renewals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "loan_id" TEXT NOT NULL,
    "previous_due_at" DATETIME NOT NULL,
    "new_due_at" DATETIME NOT NULL,
    "renewed_by" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "library_loan_renewals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "library_loan_renewals_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_loan_renewals_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_loan_renewals_organization_id_loan_id_fkey" FOREIGN KEY ("organization_id", "loan_id") REFERENCES "library_loans" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "library_reservations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "title_id" TEXT NOT NULL,
    "borrower_id" TEXT NOT NULL,
    "copy_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "reserved_at" DATETIME NOT NULL,
    "expires_at" DATETIME,
    "ready_at" DATETIME,
    "fulfilled_at" DATETIME,
    "cancelled_at" DATETIME,
    "cancelled_by" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "library_reservations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "library_reservations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_reservations_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_reservations_organization_id_title_id_fkey" FOREIGN KEY ("organization_id", "title_id") REFERENCES "book_titles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_reservations_organization_id_borrower_id_fkey" FOREIGN KEY ("organization_id", "borrower_id") REFERENCES "library_borrowers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_reservations_organization_id_copy_id_fkey" FOREIGN KEY ("organization_id", "copy_id") REFERENCES "book_copies" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "library_incidents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "copy_id" TEXT NOT NULL,
    "loan_id" TEXT,
    "borrower_id" TEXT,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reported_at" DATETIME NOT NULL,
    "reported_by" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "resolution" TEXT,
    "resolved_at" DATETIME,
    "resolved_by" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "library_incidents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "library_incidents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_incidents_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_incidents_organization_id_copy_id_fkey" FOREIGN KEY ("organization_id", "copy_id") REFERENCES "book_copies" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_incidents_organization_id_loan_id_fkey" FOREIGN KEY ("organization_id", "loan_id") REFERENCES "library_loans" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_incidents_organization_id_borrower_id_fkey" FOREIGN KEY ("organization_id", "borrower_id") REFERENCES "library_borrowers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "library_charges" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "charge_key" TEXT NOT NULL,
    "incident_id" TEXT,
    "loan_id" TEXT,
    "borrower_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    "invoice_id" TEXT,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "rejected_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "library_charges_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "library_charges_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_charges_organization_id_library_id_fkey" FOREIGN KEY ("organization_id", "library_id") REFERENCES "libraries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_charges_organization_id_incident_id_fkey" FOREIGN KEY ("organization_id", "incident_id") REFERENCES "library_incidents" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_charges_organization_id_loan_id_fkey" FOREIGN KEY ("organization_id", "loan_id") REFERENCES "library_loans" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_charges_organization_id_borrower_id_fkey" FOREIGN KEY ("organization_id", "borrower_id") REFERENCES "library_borrowers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "library_charges_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);



-- CreateIndex
CREATE INDEX "libraries_organization_id_branch_id_is_active_idx" ON "libraries"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "libraries_organization_id_branch_id_code_key" ON "libraries"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "libraries_organization_id_id_key" ON "libraries"("organization_id", "id");

-- CreateIndex
CREATE INDEX "library_opening_hours_organization_id_library_id_idx" ON "library_opening_hours"("organization_id", "library_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_opening_hours_organization_id_library_id_day_of_week_key" ON "library_opening_hours"("organization_id", "library_id", "day_of_week");

-- CreateIndex
CREATE INDEX "book_authors_organization_id_name_en_idx" ON "book_authors"("organization_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "book_authors_organization_id_normalized_name_key" ON "book_authors"("organization_id", "normalized_name");

-- CreateIndex
CREATE UNIQUE INDEX "book_authors_organization_id_id_key" ON "book_authors"("organization_id", "id");

-- CreateIndex
CREATE INDEX "book_publishers_organization_id_name_en_idx" ON "book_publishers"("organization_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "book_publishers_organization_id_normalized_name_key" ON "book_publishers"("organization_id", "normalized_name");

-- CreateIndex
CREATE UNIQUE INDEX "book_publishers_organization_id_id_key" ON "book_publishers"("organization_id", "id");

-- CreateIndex
CREATE INDEX "book_categories_organization_id_is_active_idx" ON "book_categories"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "book_categories_organization_id_code_key" ON "book_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "book_categories_organization_id_normalized_name_key" ON "book_categories"("organization_id", "normalized_name");

-- CreateIndex
CREATE UNIQUE INDEX "book_categories_organization_id_id_key" ON "book_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "book_keywords_organization_id_keyword_en_idx" ON "book_keywords"("organization_id", "keyword_en");

-- CreateIndex
CREATE UNIQUE INDEX "book_keywords_organization_id_normalized_keyword_key" ON "book_keywords"("organization_id", "normalized_keyword");

-- CreateIndex
CREATE UNIQUE INDEX "book_keywords_organization_id_id_key" ON "book_keywords"("organization_id", "id");

-- CreateIndex
CREATE INDEX "book_titles_organization_id_title_en_idx" ON "book_titles"("organization_id", "title_en");

-- CreateIndex
CREATE INDEX "book_titles_organization_id_title_ar_idx" ON "book_titles"("organization_id", "title_ar");

-- CreateIndex
CREATE INDEX "book_titles_organization_id_is_active_idx" ON "book_titles"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "book_titles_organization_id_isbn_key" ON "book_titles"("organization_id", "isbn");

-- CreateIndex
CREATE UNIQUE INDEX "book_titles_organization_id_id_key" ON "book_titles"("organization_id", "id");

-- CreateIndex
CREATE INDEX "book_title_authors_author_id_idx" ON "book_title_authors"("author_id");

-- CreateIndex
CREATE INDEX "book_title_publishers_publisher_id_idx" ON "book_title_publishers"("publisher_id");

-- CreateIndex
CREATE INDEX "book_title_categories_category_id_idx" ON "book_title_categories"("category_id");

-- CreateIndex
CREATE INDEX "book_title_keywords_keyword_id_idx" ON "book_title_keywords"("keyword_id");

-- CreateIndex
CREATE INDEX "book_copies_organization_id_branch_id_status_idx" ON "book_copies"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "book_copies_organization_id_title_id_status_idx" ON "book_copies"("organization_id", "title_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "book_copies_organization_id_barcode_key" ON "book_copies"("organization_id", "barcode");

-- CreateIndex
CREATE UNIQUE INDEX "book_copies_organization_id_library_id_copy_number_key" ON "book_copies"("organization_id", "library_id", "copy_number");

-- CreateIndex
CREATE UNIQUE INDEX "book_copies_organization_id_id_key" ON "book_copies"("organization_id", "id");

-- CreateIndex
CREATE INDEX "book_copy_status_history_organization_id_copy_id_created_at_idx" ON "book_copy_status_history"("organization_id", "copy_id", "created_at");

-- CreateIndex
CREATE INDEX "library_borrowers_organization_id_branch_id_borrower_type_status_idx" ON "library_borrowers"("organization_id", "branch_id", "borrower_type", "status");

-- CreateIndex
CREATE INDEX "library_borrowers_organization_id_student_id_idx" ON "library_borrowers"("organization_id", "student_id");

-- CreateIndex
CREATE INDEX "library_borrowers_organization_id_user_id_idx" ON "library_borrowers"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_borrowers_organization_id_library_id_borrower_key_key" ON "library_borrowers"("organization_id", "library_id", "borrower_key");

-- CreateIndex
CREATE UNIQUE INDEX "library_borrowers_organization_id_id_key" ON "library_borrowers"("organization_id", "id");

-- CreateIndex
CREATE INDEX "library_loans_organization_id_branch_id_status_due_at_idx" ON "library_loans"("organization_id", "branch_id", "status", "due_at");

-- CreateIndex
CREATE INDEX "library_loans_organization_id_borrower_id_status_idx" ON "library_loans"("organization_id", "borrower_id", "status");

-- CreateIndex
CREATE INDEX "library_loans_organization_id_copy_id_status_idx" ON "library_loans"("organization_id", "copy_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_loans_organization_id_loan_number_key" ON "library_loans"("organization_id", "loan_number");

-- CreateIndex
CREATE UNIQUE INDEX "library_loans_organization_id_id_key" ON "library_loans"("organization_id", "id");

-- CreateIndex
CREATE INDEX "library_loan_renewals_organization_id_loan_id_created_at_idx" ON "library_loan_renewals"("organization_id", "loan_id", "created_at");

-- CreateIndex
CREATE INDEX "library_reservations_organization_id_branch_id_status_reserved_at_idx" ON "library_reservations"("organization_id", "branch_id", "status", "reserved_at");

-- CreateIndex
CREATE INDEX "library_reservations_organization_id_title_id_status_reserved_at_idx" ON "library_reservations"("organization_id", "title_id", "status", "reserved_at");

-- CreateIndex
CREATE INDEX "library_reservations_organization_id_borrower_id_status_idx" ON "library_reservations"("organization_id", "borrower_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_reservations_organization_id_id_key" ON "library_reservations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "library_incidents_organization_id_branch_id_status_type_idx" ON "library_incidents"("organization_id", "branch_id", "status", "type");

-- CreateIndex
CREATE INDEX "library_incidents_organization_id_copy_id_status_idx" ON "library_incidents"("organization_id", "copy_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_incidents_organization_id_id_key" ON "library_incidents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "library_charges_organization_id_branch_id_status_type_idx" ON "library_charges"("organization_id", "branch_id", "status", "type");

-- CreateIndex
CREATE INDEX "library_charges_organization_id_borrower_id_status_idx" ON "library_charges"("organization_id", "borrower_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_charges_organization_id_charge_key_key" ON "library_charges"("organization_id", "charge_key");

-- CreateIndex
CREATE UNIQUE INDEX "library_charges_organization_id_id_key" ON "library_charges"("organization_id", "id");

-- Partial unique indexes: one active loan per physical copy, and one active reservation per
-- borrower/title within a library. These complement the transactional service checks.
CREATE UNIQUE INDEX "library_loans_active_copy_unique"
ON "library_loans"("copy_id") WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "library_reservations_active_borrower_title_unique"
ON "library_reservations"("organization_id", "library_id", "borrower_id", "title_id")
WHERE "status" IN ('WAITING', 'READY');

-- Library configuration and policy validation.
CREATE TRIGGER "libraries_validate_insert"
BEFORE INSERT ON "libraries"
WHEN NEW."max_borrowing_limit" < 1 OR NEW."max_borrowing_limit" > 100
  OR NEW."default_loan_days" < 1 OR NEW."default_loan_days" > 365
  OR NEW."max_renewals" < 0 OR NEW."max_renewals" > 100
  OR NEW."renewal_days" < 1 OR NEW."renewal_days" > 365
  OR NEW."reservation_hold_days" < 0 OR NEW."reservation_hold_days" > 365
  OR NEW."max_active_reservations" < 0 OR NEW."max_active_reservations" > 100
  OR NEW."overdue_grace_days" < 0 OR NEW."overdue_grace_days" > 365
  OR NEW."overdue_fine_per_day_minor" < 0
  OR (NEW."lost_charge_minor" IS NOT NULL AND NEW."lost_charge_minor" < 0)
  OR (NEW."damaged_charge_minor" IS NOT NULL AND NEW."damaged_charge_minor" < 0)
  OR (NEW."replacement_charge_minor" IS NOT NULL AND NEW."replacement_charge_minor" < 0)
BEGIN SELECT RAISE(ABORT, 'invalid library policy values'); END;

CREATE TRIGGER "libraries_validate_update"
BEFORE UPDATE ON "libraries"
WHEN NEW."max_borrowing_limit" < 1 OR NEW."max_borrowing_limit" > 100
  OR NEW."default_loan_days" < 1 OR NEW."default_loan_days" > 365
  OR NEW."max_renewals" < 0 OR NEW."max_renewals" > 100
  OR NEW."renewal_days" < 1 OR NEW."renewal_days" > 365
  OR NEW."reservation_hold_days" < 0 OR NEW."reservation_hold_days" > 365
  OR NEW."max_active_reservations" < 0 OR NEW."max_active_reservations" > 100
  OR NEW."overdue_grace_days" < 0 OR NEW."overdue_grace_days" > 365
  OR NEW."overdue_fine_per_day_minor" < 0
  OR (NEW."lost_charge_minor" IS NOT NULL AND NEW."lost_charge_minor" < 0)
  OR (NEW."damaged_charge_minor" IS NOT NULL AND NEW."damaged_charge_minor" < 0)
  OR (NEW."replacement_charge_minor" IS NOT NULL AND NEW."replacement_charge_minor" < 0)
BEGIN SELECT RAISE(ABORT, 'invalid library policy values'); END;

CREATE TRIGGER "libraries_no_delete"
BEFORE DELETE ON "libraries"
BEGIN SELECT RAISE(ABORT, 'libraries cannot be deleted'); END;

CREATE TRIGGER "library_opening_hours_validate_insert"
BEFORE INSERT ON "library_opening_hours"
WHEN NEW."day_of_week" < 0 OR NEW."day_of_week" > 6
  OR (NEW."is_closed" = false AND (NEW."opens_at" = '' OR NEW."closes_at" = ''))
BEGIN SELECT RAISE(ABORT, 'invalid library opening hours'); END;

CREATE TRIGGER "library_opening_hours_validate_update"
BEFORE UPDATE ON "library_opening_hours"
WHEN NEW."day_of_week" < 0 OR NEW."day_of_week" > 6
  OR (NEW."is_closed" = false AND (NEW."opens_at" = '' OR NEW."closes_at" = ''))
BEGIN SELECT RAISE(ABORT, 'invalid library opening hours'); END;

-- Copy inventory and status history.
CREATE TRIGGER "book_copies_validate_insert"
BEFORE INSERT ON "book_copies"
WHEN NEW."status" NOT IN ('AVAILABLE', 'ON_LOAN', 'RESERVED', 'UNDER_MAINTENANCE', 'LOST', 'DAMAGED', 'WITHDRAWN')
  OR NEW."condition" NOT IN ('NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED')
  OR NEW."version" < 1
BEGIN SELECT RAISE(ABORT, 'invalid book copy status or condition'); END;

CREATE TRIGGER "book_copies_validate_update"
BEFORE UPDATE ON "book_copies"
WHEN NEW."status" NOT IN ('AVAILABLE', 'ON_LOAN', 'RESERVED', 'UNDER_MAINTENANCE', 'LOST', 'DAMAGED', 'WITHDRAWN')
  OR NEW."condition" NOT IN ('NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED')
  OR NEW."version" < 1
BEGIN SELECT RAISE(ABORT, 'invalid book copy status or condition'); END;

CREATE TRIGGER "book_copies_no_delete"
BEFORE DELETE ON "book_copies"
BEGIN SELECT RAISE(ABORT, 'book copies cannot be deleted; withdraw them instead'); END;

CREATE TRIGGER "book_copy_status_history_no_update"
BEFORE UPDATE ON "book_copy_status_history"
BEGIN SELECT RAISE(ABORT, 'copy status history is immutable'); END;

CREATE TRIGGER "book_copy_status_history_no_delete"
BEFORE DELETE ON "book_copy_status_history"
BEGIN SELECT RAISE(ABORT, 'copy status history cannot be deleted'); END;

CREATE TRIGGER "book_titles_no_delete"
BEFORE DELETE ON "book_titles"
BEGIN SELECT RAISE(ABORT, 'catalog titles cannot be deleted; deactivate them instead'); END;

-- Borrowers and circulation history.
CREATE TRIGGER "library_borrowers_validate_insert"
BEFORE INSERT ON "library_borrowers"
WHEN NEW."borrower_type" NOT IN ('STUDENT', 'STAFF', 'OTHER')
  OR NEW."status" NOT IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')
  OR (NEW."student_id" IS NULL AND NEW."user_id" IS NULL)
BEGIN SELECT RAISE(ABORT, 'invalid library borrower'); END;

CREATE TRIGGER "library_borrowers_validate_update"
BEFORE UPDATE ON "library_borrowers"
WHEN NEW."borrower_type" NOT IN ('STUDENT', 'STAFF', 'OTHER')
  OR NEW."status" NOT IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')
  OR (NEW."student_id" IS NULL AND NEW."user_id" IS NULL)
BEGIN SELECT RAISE(ABORT, 'invalid library borrower'); END;

CREATE TRIGGER "library_borrowers_no_delete"
BEFORE DELETE ON "library_borrowers"
BEGIN SELECT RAISE(ABORT, 'library borrowers cannot be deleted'); END;

CREATE TRIGGER "library_loans_validate_insert"
BEFORE INSERT ON "library_loans"
WHEN NEW."status" NOT IN ('ACTIVE', 'RETURNED', 'LOST')
  OR NEW."due_at" <= NEW."borrowed_at"
  OR NEW."renewal_count" < 0
  OR (NEW."returned_at" IS NOT NULL AND NEW."returned_at" < NEW."borrowed_at")
BEGIN SELECT RAISE(ABORT, 'invalid library loan'); END;

CREATE TRIGGER "library_loans_validate_update"
BEFORE UPDATE ON "library_loans"
WHEN NEW."status" NOT IN ('ACTIVE', 'RETURNED', 'LOST')
  OR NEW."due_at" <= NEW."borrowed_at"
  OR NEW."renewal_count" < 0
  OR (NEW."returned_at" IS NOT NULL AND NEW."returned_at" < NEW."borrowed_at")
  OR NEW."borrowed_at" <> OLD."borrowed_at"
  OR NEW."borrower_id" <> OLD."borrower_id"
  OR NEW."copy_id" <> OLD."copy_id"
  OR NEW."loan_number" <> OLD."loan_number"
  OR NEW."checkout_by" <> OLD."checkout_by"
BEGIN SELECT RAISE(ABORT, 'invalid or immutable library loan fields'); END;

CREATE TRIGGER "library_loans_no_delete"
BEFORE DELETE ON "library_loans"
BEGIN SELECT RAISE(ABORT, 'library loans cannot be deleted'); END;

CREATE TRIGGER "library_loan_renewals_no_update"
BEFORE UPDATE ON "library_loan_renewals"
BEGIN SELECT RAISE(ABORT, 'loan renewal history is immutable'); END;

CREATE TRIGGER "library_loan_renewals_no_delete"
BEFORE DELETE ON "library_loan_renewals"
BEGIN SELECT RAISE(ABORT, 'loan renewal history cannot be deleted'); END;

CREATE TRIGGER "library_reservations_validate_insert"
BEFORE INSERT ON "library_reservations"
WHEN NEW."status" NOT IN ('WAITING', 'READY', 'FULFILLED', 'CANCELLED', 'EXPIRED')
BEGIN SELECT RAISE(ABORT, 'invalid reservation status'); END;

CREATE TRIGGER "library_reservations_validate_update"
BEFORE UPDATE ON "library_reservations"
WHEN NEW."status" NOT IN ('WAITING', 'READY', 'FULFILLED', 'CANCELLED', 'EXPIRED')
BEGIN SELECT RAISE(ABORT, 'invalid reservation status'); END;

CREATE TRIGGER "library_reservations_no_delete"
BEFORE DELETE ON "library_reservations"
BEGIN SELECT RAISE(ABORT, 'library reservations cannot be deleted'); END;

CREATE TRIGGER "library_incidents_validate_insert"
BEFORE INSERT ON "library_incidents"
WHEN NEW."type" NOT IN ('LOST', 'DAMAGED', 'OVERDUE', 'OTHER')
  OR NEW."status" NOT IN ('OPEN', 'INVESTIGATING', 'RESOLVED', 'WAIVED')
BEGIN SELECT RAISE(ABORT, 'invalid library incident'); END;

CREATE TRIGGER "library_incidents_validate_update"
BEFORE UPDATE ON "library_incidents"
WHEN NEW."type" NOT IN ('LOST', 'DAMAGED', 'OVERDUE', 'OTHER')
  OR NEW."status" NOT IN ('OPEN', 'INVESTIGATING', 'RESOLVED', 'WAIVED')
BEGIN SELECT RAISE(ABORT, 'invalid library incident'); END;

CREATE TRIGGER "library_incidents_no_delete"
BEFORE DELETE ON "library_incidents"
BEGIN SELECT RAISE(ABORT, 'library incidents cannot be deleted'); END;

CREATE TRIGGER "library_charges_validate_insert"
BEFORE INSERT ON "library_charges"
WHEN NEW."type" NOT IN ('OVERDUE', 'LOST', 'DAMAGED', 'REPLACEMENT', 'OTHER')
  OR NEW."status" NOT IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'INVOICED', 'DEFERRED', 'FAILED')
  OR NEW."amount_minor" <= 0
BEGIN SELECT RAISE(ABORT, 'invalid library charge'); END;

CREATE TRIGGER "library_charges_validate_update"
BEFORE UPDATE ON "library_charges"
WHEN NEW."type" NOT IN ('OVERDUE', 'LOST', 'DAMAGED', 'REPLACEMENT', 'OTHER')
  OR NEW."status" NOT IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'INVOICED', 'DEFERRED', 'FAILED')
  OR NEW."amount_minor" <= 0
  OR NEW."amount_minor" <> OLD."amount_minor"
  OR NEW."currency_code" <> OLD."currency_code"
  OR NEW."borrower_id" <> OLD."borrower_id"
  OR NEW."type" <> OLD."type"
  OR NEW."charge_key" <> OLD."charge_key"
BEGIN SELECT RAISE(ABORT, 'invalid or immutable library charge fields'); END;

CREATE TRIGGER "library_charges_no_delete"
BEFORE DELETE ON "library_charges"
BEGIN SELECT RAISE(ABORT, 'library charges cannot be deleted'); END;

-- Library permissions. The administrator role receives all library permissions.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
  ('perm-library-dashboard-view', 'library.dashboard.view', 'library.dashboard', 'view', 'branch', 'View library dashboard', 'عرض لوحة المكتبة', 'View the branch library overview.'),
  ('perm-library-settings-manage', 'library.settings.manage', 'library.settings', 'manage', 'branch', 'Manage library settings', 'إدارة إعدادات المكتبة', 'Configure library policies, hours, and borrowing rules.'),
  ('perm-library-catalog-view', 'library.catalog.view', 'library.catalog', 'view', 'organization', 'View library catalog', 'عرض فهرس المكتبة', 'View bibliographic records and catalog metadata.'),
  ('perm-library-catalog-manage', 'library.catalog.manage', 'library.catalog', 'manage', 'organization', 'Manage library catalog', 'إدارة فهرس المكتبة', 'Create and edit book titles, authors, publishers, categories, and keywords.'),
  ('perm-library-copies-view', 'library.copies.view', 'library.copies', 'view', 'branch', 'View library copies', 'عرض نسخ المكتبة', 'View physical copies, barcodes, and copy status history.'),
  ('perm-library-copies-manage', 'library.copies.manage', 'library.copies', 'manage', 'branch', 'Manage library copies', 'إدارة نسخ المكتبة', 'Register copies and change inventory status.'),
  ('perm-library-borrowers-view', 'library.borrowers.view', 'library.borrowers', 'view', 'branch', 'View library borrowers', 'عرض مستعيري المكتبة', 'View borrower records and eligibility status.'),
  ('perm-library-borrowers-manage', 'library.borrowers.manage', 'library.borrowers', 'manage', 'branch', 'Manage library borrowers', 'إدارة مستعيري المكتبة', 'Register borrowers and suspend or restore library privileges.'),
  ('perm-library-loans-view', 'library.loans.view', 'library.loans', 'view', 'branch', 'View library loans', 'عرض إعارات المكتبة', 'View active, returned, and overdue loans.'),
  ('perm-library-loans-checkout', 'library.loans.checkout', 'library.loans', 'create', 'branch', 'Check out library books', 'إعارة كتب المكتبة', 'Register a book loan after eligibility and availability checks.'),
  ('perm-library-loans-return', 'library.loans.return', 'library.loans', 'approve', 'branch', 'Register library returns', 'تسجيل إرجاع كتب المكتبة', 'Register returns and record the returned copy condition.'),
  ('perm-library-loans-renew', 'library.loans.renew', 'library.loans', 'approve', 'branch', 'Renew library loans', 'تجديد إعارات المكتبة', 'Renew eligible loans while preserving renewal history.'),
  ('perm-library-reservations-view', 'library.reservations.view', 'library.reservations', 'view', 'branch', 'View library reservations', 'عرض حجوزات المكتبة', 'View reservation queues and ready reservations.'),
  ('perm-library-reservations-manage', 'library.reservations.manage', 'library.reservations', 'manage', 'branch', 'Manage library reservations', 'إدارة حجوزات المكتبة', 'Create, cancel, and fulfil reservations according to policy.'),
  ('perm-library-incidents-view', 'library.incidents.view', 'library.incidents', 'view', 'branch', 'View library incidents', 'عرض حوادث المكتبة', 'View lost, damaged, and other copy incidents.'),
  ('perm-library-incidents-manage', 'library.incidents.manage', 'library.incidents', 'manage', 'branch', 'Manage library incidents', 'إدارة حوادث المكتبة', 'Investigate and resolve lost, damaged, and other incidents.'),
  ('perm-library-charges-approve', 'library.charges.approve', 'library.charges', 'approve', 'branch', 'Approve library charges', 'اعتماد رسوم المكتبة', 'Approve library charges before creating a finance invoice.'),
  ('perm-library-reports-view', 'library.reports.view', 'library.reports', 'view', 'branch', 'View library reports', 'عرض تقارير المكتبة', 'View catalog, circulation, overdue, and inventory reports.'),
  ('perm-library-reports-export', 'library.reports.export', 'library.reports', 'export', 'branch', 'Export library reports', 'تصدير تقارير المكتبة', 'Export library reports to CSV.'),
  ('perm-library-portal-view', 'library.portal.view', 'library.portal', 'view', 'branch', 'View linked student library', 'عرض مكتبة الطلاب المرتبطين', 'Read-only library access for explicitly linked guardians and students.'),
  ('perm-library-inventory-manage', 'library.inventory.manage', 'library.inventory', 'manage', 'branch', 'Manage library inventory', 'إدارة مخزون المكتبة', 'Perform inventory adjustments and withdraw copies from circulation.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'ADMIN'
  AND p."code" LIKE 'library.%';
