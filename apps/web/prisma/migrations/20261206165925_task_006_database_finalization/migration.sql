-- CreateTable
CREATE TABLE "exchange_rates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "base_currency_code" TEXT NOT NULL,
    "quote_currency_code" TEXT NOT NULL,
    "rate" TEXT NOT NULL,
    "effective_from" DATETIME NOT NULL,
    "effective_to" DATETIME,
    "source" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exchange_rates_base_quote_check" CHECK ("base_currency_code" <> "quote_currency_code"),
    CONSTRAINT "exchange_rates_rate_format_check" CHECK (
        length("rate") BETWEEN 1 AND 40
        AND "rate" NOT GLOB '*[^0-9.]*'
        AND "rate" NOT GLOB '.*'
        AND "rate" NOT GLOB '*.'
        AND "rate" NOT GLOB '*.*.*'
        AND CAST("rate" AS REAL) > 0
    ),
    CONSTRAINT "exchange_rates_effective_dates_check" CHECK ("effective_to" IS NULL OR "effective_to" > "effective_from"),
    CONSTRAINT "exchange_rates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exchange_rates_base_currency_code_fkey" FOREIGN KEY ("base_currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "exchange_rates_quote_currency_code_fkey" FOREIGN KEY ("quote_currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateIndex
CREATE INDEX "exchange_rates_organization_id_effective_from_idx" ON "exchange_rates"("organization_id", "effective_from");

-- CreateIndex
CREATE INDEX "exchange_rates_organization_id_quote_currency_code_effective_from_idx" ON "exchange_rates"("organization_id", "quote_currency_code", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "exchange_rates_organization_id_base_currency_code_quote_currency_code_effective_from_key" ON "exchange_rates"("organization_id", "base_currency_code", "quote_currency_code", "effective_from");

-- Rebuild academic_years to add the date invariant that Prisma cannot express in the SQLite schema.
CREATE TABLE "new_academic_years" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATETIME NOT NULL,
    "ends_on" DATETIME NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "academic_years_dates_check" CHECK ("ends_on" > "starts_on"),
    CONSTRAINT "academic_years_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "new_academic_years" ("id", "organization_id", "name", "starts_on", "ends_on", "is_active", "created_at", "updated_at")
SELECT "id", "organization_id", "name", "starts_on", "ends_on", "is_active", "created_at", "updated_at" FROM "academic_years";

DROP TABLE "academic_years";
ALTER TABLE "new_academic_years" RENAME TO "academic_years";

CREATE INDEX "academic_years_organization_id_is_active_idx" ON "academic_years"("organization_id", "is_active");
CREATE UNIQUE INDEX "academic_years_organization_id_name_key" ON "academic_years"("organization_id", "name");
CREATE UNIQUE INDEX "academic_years_organization_id_id_key" ON "academic_years"("organization_id", "id");
CREATE UNIQUE INDEX "academic_years_one_active_per_organization" ON "academic_years"("organization_id") WHERE "is_active" = 1;

-- Rebuild attachments to enforce branch ownership with a composite foreign key.
CREATE TABLE "new_attachments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "original_name" TEXT NOT NULL,
    "stored_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attachments_size_bytes_check" CHECK ("size_bytes" >= 0),
    CONSTRAINT "attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "attachments_branch_organization_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "new_attachments" ("id", "organization_id", "branch_id", "original_name", "stored_name", "mime_type", "size_bytes", "sha256", "storage_path", "created_at")
SELECT "id", "organization_id", "branch_id", "original_name", "stored_name", "mime_type", "size_bytes", "sha256", "storage_path", "created_at" FROM "attachments";

DROP TABLE "attachments";
ALTER TABLE "new_attachments" RENAME TO "attachments";

CREATE UNIQUE INDEX "attachments_stored_name_key" ON "attachments"("stored_name");
CREATE UNIQUE INDEX "attachments_storage_path_key" ON "attachments"("storage_path");
CREATE INDEX "attachments_organization_id_created_at_idx" ON "attachments"("organization_id", "created_at");
CREATE INDEX "attachments_branch_id_created_at_idx" ON "attachments"("branch_id", "created_at");
CREATE INDEX "attachments_organization_id_branch_id_created_at_idx" ON "attachments"("organization_id", "branch_id", "created_at");

-- Rebuild audit_logs to enforce branch ownership with a composite foreign key.
CREATE TABLE "new_audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "actor_type" TEXT,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "details" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "audit_logs_branch_organization_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "new_audit_logs" ("id", "organization_id", "branch_id", "actor_type", "actor_id", "action", "entity_type", "entity_id", "details", "created_at")
SELECT "id", "organization_id", "branch_id", "actor_type", "actor_id", "action", "entity_type", "entity_id", "details", "created_at" FROM "audit_logs";

DROP TABLE "audit_logs";
ALTER TABLE "new_audit_logs" RENAME TO "audit_logs";

CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at");
CREATE INDEX "audit_logs_branch_id_created_at_idx" ON "audit_logs"("branch_id", "created_at");
CREATE INDEX "audit_logs_entity_type_entity_id_created_at_idx" ON "audit_logs"("entity_type", "entity_id", "created_at");

-- Audit history is append-only. Corrections must be represented by new audit rows.
CREATE TRIGGER "audit_logs_no_update"
BEFORE UPDATE ON "audit_logs"
BEGIN
    SELECT RAISE(ABORT, 'audit_logs is append-only');
END;

CREATE TRIGGER "audit_logs_no_delete"
BEFORE DELETE ON "audit_logs"
BEGIN
    SELECT RAISE(ABORT, 'audit_logs is append-only');
END;
