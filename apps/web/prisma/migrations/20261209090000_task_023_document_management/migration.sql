-- CreateTable
CREATE TABLE "document_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description_en" TEXT,
    "description_ar" TEXT,
    "default_confidentiality" TEXT NOT NULL DEFAULT 'INTERNAL',
    "is_sensitive" BOOLEAN NOT NULL DEFAULT false,
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "allowed_mime_types_json" TEXT NOT NULL DEFAULT '[]',
    "custom_fields_json" TEXT NOT NULL DEFAULT '[]',
    "access_role_codes_json" TEXT NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "document_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_categories_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "document_categories_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "reference_prefix" TEXT NOT NULL DEFAULT 'DOC',
    "max_upload_bytes" INTEGER,
    "allowed_mime_types_json" TEXT NOT NULL DEFAULT '[]',
    "require_approval" BOOLEAN NOT NULL DEFAULT false,
    "separation_of_duties" BOOLEAN NOT NULL DEFAULT true,
    "retention_review_days" INTEGER DEFAULT 90,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "document_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_settings_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "document_settings_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "reference" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "description" TEXT,
    "category_id" TEXT NOT NULL,
    "document_type" TEXT,
    "document_date" DATETIME,
    "registration_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_date" DATETIME,
    "expiry_date" DATETIME,
    "issuing_authority" TEXT,
    "reference_number" TEXT,
    "language" TEXT NOT NULL DEFAULT 'ar',
    "confidentiality" TEXT NOT NULL DEFAULT 'INTERNAL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "owner_department" TEXT,
    "owner_user_id" TEXT,
    "current_version_number" INTEGER NOT NULL DEFAULT 1,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" DATETIME,
    "archived_by" TEXT,
    "retention_policy_id" TEXT,
    "retention_start_date" DATETIME,
    "review_date" DATETIME,
    "legal_hold" BOOLEAN NOT NULL DEFAULT false,
    "disposal_approved_at" DATETIME,
    "disposal_approved_by" TEXT,
    "disposed_at" DATETIME,
    "disposed_by" TEXT,
    "access_role_codes_json" TEXT NOT NULL DEFAULT '[]',
    "custom_fields_json" TEXT NOT NULL DEFAULT '{}',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "document_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_owner_user_id_fkey" FOREIGN KEY ("organization_id", "owner_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_archived_by_fkey" FOREIGN KEY ("organization_id", "archived_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_disposal_approved_by_fkey" FOREIGN KEY ("organization_id", "disposal_approved_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_disposed_by_fkey" FOREIGN KEY ("organization_id", "disposed_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "documents_organization_id_retention_policy_id_fkey" FOREIGN KEY ("organization_id", "retention_policy_id") REFERENCES "document_retention_policies" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "revision_description" TEXT,
    "uploaded_by" TEXT NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_versions_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_versions_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "document_versions_organization_id_uploaded_by_fkey" FOREIGN KEY ("organization_id", "uploaded_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_tags" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    CONSTRAINT "document_tags_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_tags_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_associations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "document_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "label" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "removed_at" DATETIME,
    "removed_by" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_associations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_associations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "document_associations_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_associations_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_approvals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "comments" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_approvals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_approvals_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_approvals_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_retention_policies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "retention_months" INTEGER,
    "review_months" INTEGER,
    "disposal_requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "document_retention_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_retention_policies_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "document_retention_policies_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_retention_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "previous_status" TEXT,
    "new_status" TEXT,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_retention_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_retention_events_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_retention_events_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_access_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "document_id" TEXT NOT NULL,
    "version_id" TEXT,
    "user_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_access_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_access_logs_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "document_access_logs_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "document_access_logs_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "document_categories_organization_id_is_active_sort_order_idx" ON "document_categories"("organization_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "document_categories_organization_id_code_key" ON "document_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "document_categories_organization_id_id_key" ON "document_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "document_settings_organization_id_is_active_idx" ON "document_settings"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "document_settings_organization_id_branch_id_key" ON "document_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE INDEX "documents_organization_id_category_id_status_idx" ON "documents"("organization_id", "category_id", "status");

-- CreateIndex
CREATE INDEX "documents_organization_id_branch_id_created_at_idx" ON "documents"("organization_id", "branch_id", "created_at");

-- CreateIndex
CREATE INDEX "documents_organization_id_status_expiry_date_idx" ON "documents"("organization_id", "status", "expiry_date");

-- CreateIndex
CREATE INDEX "documents_organization_id_is_archived_created_at_idx" ON "documents"("organization_id", "is_archived", "created_at");

-- CreateIndex
CREATE INDEX "documents_organization_id_reference_number_idx" ON "documents"("organization_id", "reference_number");

-- CreateIndex
CREATE UNIQUE INDEX "documents_organization_id_reference_key" ON "documents"("organization_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "documents_organization_id_id_key" ON "documents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "document_versions_organization_id_document_id_is_current_idx" ON "document_versions"("organization_id", "document_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_organization_id_document_id_version_number_key" ON "document_versions"("organization_id", "document_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_organization_id_id_key" ON "document_versions"("organization_id", "id");

-- CreateIndex
CREATE INDEX "document_tags_organization_id_tag_idx" ON "document_tags"("organization_id", "tag");

-- CreateIndex
CREATE UNIQUE INDEX "document_tags_organization_id_document_id_tag_key" ON "document_tags"("organization_id", "document_id", "tag");

-- CreateIndex
CREATE INDEX "document_associations_organization_id_entity_type_entity_id_idx" ON "document_associations"("organization_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "document_associations_organization_id_branch_id_idx" ON "document_associations"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_associations_organization_id_document_id_entity_type_entity_id_key" ON "document_associations"("organization_id", "document_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "document_approvals_organization_id_document_id_created_at_idx" ON "document_approvals"("organization_id", "document_id", "created_at");

-- CreateIndex
CREATE INDEX "document_retention_policies_organization_id_is_active_idx" ON "document_retention_policies"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "document_retention_policies_organization_id_code_key" ON "document_retention_policies"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "document_retention_policies_organization_id_id_key" ON "document_retention_policies"("organization_id", "id");

-- CreateIndex
CREATE INDEX "document_retention_events_organization_id_document_id_created_at_idx" ON "document_retention_events"("organization_id", "document_id", "created_at");

-- CreateIndex
CREATE INDEX "document_access_logs_organization_id_document_id_created_at_idx" ON "document_access_logs"("organization_id", "document_id", "created_at");

-- CreateIndex
CREATE INDEX "document_access_logs_organization_id_user_id_created_at_idx" ON "document_access_logs"("organization_id", "user_id", "created_at");

-- ---------------------------------------------------------------------------
-- Task 023 document management permissions. Administrators receive all codes;
-- confidential and payroll-related documents still require explicit grants for
-- other roles.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-documents-dashboard-view','documents.dashboard.view','documents.dashboard','view','organization','View document dashboard','عرض لوحة المستندات','View permitted document counts and recent activity.'),
('perm-documents-document-view','documents.document.view','documents.document','view','branch','View documents','عرض المستندات','View document metadata and permitted associations.'),
('perm-documents-document-create','documents.document.create','documents.document','create','branch','Register documents','تسجيل المستندات','Register documents and upload the first version.'),
('perm-documents-document-update','documents.document.update','documents.document','update','branch','Edit document metadata','تعديل بيانات المستندات','Edit permitted document metadata and tags.'),
('perm-documents-document-download','documents.document.download','documents.document','view','branch','Download documents','تنزيل المستندات','Download authorized document versions.'),
('perm-documents-document-preview','documents.document.preview','documents.document','view','branch','Preview documents','معاينة المستندات','Preview authorized PDF and image documents.'),
('perm-documents-document-version','documents.document.version','documents.document','create','branch','Upload document versions','رفع إصدارات المستندات','Add and restore document versions without overwriting history.'),
('perm-documents-document-associate','documents.document.associate','documents.document','update','branch','Manage document associations','إدارة ارتباطات المستندات','Link documents to authorized business records.'),
('perm-documents-document-approve','documents.document.approve','documents.document','approve','branch','Approve documents','اعتماد المستندات','Submit, review, approve, reject, and activate documents.'),
('perm-documents-document-archive','documents.document.archive','documents.document','manage','branch','Archive documents','أرشفة المستندات','Archive and restore documents without deleting history.'),
('perm-documents-document-restore','documents.document.restore','documents.document','manage','branch','Restore documents','استعادة المستندات','Restore archived documents.'),
('perm-documents-document-dispose','documents.document.dispose','documents.document','manage','organization','Approve document disposal','اعتماد إتلاف المستندات','Approve and record controlled document disposal.'),
('perm-documents-confidential-view','documents.confidential.view','documents.confidential','view','organization','View confidential documents','عرض المستندات السرية','Access confidential and highly confidential documents.'),
('perm-documents-category-view','documents.category.view','documents.category','view','organization','View document categories','عرض تصنيفات المستندات','View document categories and configuration.'),
('perm-documents-category-manage','documents.category.manage','documents.category','manage','organization','Manage document categories','إدارة تصنيفات المستندات','Create and update document categories and metadata fields.'),
('perm-documents-settings-manage','documents.settings.manage','documents.settings','manage','organization','Manage document settings','إدارة إعدادات المستندات','Configure numbering, upload limits, formats, and approval policy.'),
('perm-documents-retention-view','documents.retention.view','documents.retention','view','organization','View retention policies','عرض سياسات الاحتفاظ','View retention policies and document retention status.'),
('perm-documents-retention-manage','documents.retention.manage','documents.retention','manage','organization','Manage retention policies','إدارة سياسات الاحتفاظ','Create retention policies and assign them to documents.'),
('perm-documents-audit-view','documents.audit.view','documents.audit','view','organization','View document audit','عرض تدقيق المستندات','View document access and action audit history.'),
('perm-documents-integrity-view','documents.integrity.view','documents.integrity','view','organization','View document integrity','عرض سلامة المستندات','Run and view missing-file and hash integrity checks.'),
('perm-documents-integrity-manage','documents.integrity.manage','documents.integrity','manage','organization','Manage document integrity','إدارة سلامة المستندات','Review orphan files and record integrity remediation.'),
('perm-documents-bulk-import','documents.bulk.import','documents.bulk','create','branch','Bulk register documents','تسجيل المستندات دفعة واحدة','Register multiple documents with explicit metadata.'),
('perm-documents-export','documents.export','documents.export','export','branch','Export document registers','تصدير سجلات المستندات','Export authorized document metadata reports.'),
('perm-documents-template-manage','documents.template.manage','documents.template','manage','organization','Manage document templates','إدارة قوالب المستندات','Manage document templates without duplicating certificate workflows.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'documents.%';
