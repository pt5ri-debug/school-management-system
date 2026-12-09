-- CreateTable
CREATE TABLE "configuration_changes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "scope" TEXT NOT NULL,
    "scope_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "previous_value_json" TEXT,
    "new_value_json" TEXT,
    "value_type" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "configuration_changes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "configuration_changes_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "configuration_changes_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "numbering_schemes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "scope_key" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "prefix" TEXT NOT NULL DEFAULT '',
    "include_branch_code" BOOLEAN NOT NULL DEFAULT false,
    "include_academic_year" BOOLEAN NOT NULL DEFAULT false,
    "separator" TEXT NOT NULL DEFAULT '-',
    "min_width" INTEGER NOT NULL DEFAULT 6,
    "reset_policy" TEXT NOT NULL DEFAULT 'NEVER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "numbering_schemes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "numbering_schemes_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "numbering_schemes_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "numbering_issuances" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "scheme_id" TEXT NOT NULL,
    "period_key" TEXT NOT NULL,
    "sequence_value" INTEGER NOT NULL,
    "reference" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "issued_by" TEXT NOT NULL,
    "issued_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "numbering_issuances_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "numbering_issuances_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "numbering_issuances_organization_id_scheme_id_fkey" FOREIGN KEY ("organization_id", "scheme_id") REFERENCES "numbering_schemes" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "numbering_issuances_organization_id_issued_by_fkey" FOREIGN KEY ("organization_id", "issued_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "reference_data_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "scope_key" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description_en" TEXT,
    "description_ar" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "reference_data_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reference_data_categories_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "reference_data_values" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label_en" TEXT NOT NULL,
    "label_ar" TEXT NOT NULL,
    "description_en" TEXT,
    "description_ar" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "effective_from" DATETIME,
    "effective_to" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "reference_data_values_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reference_data_values_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "reference_data_categories" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "localization_entries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "is_protected" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "localization_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "preferred_locale" TEXT,
    "landing_page" TEXT,
    "date_format" TEXT,
    "time_format" TEXT,
    "table_density" TEXT NOT NULL DEFAULT 'comfortable',
    "theme" TEXT NOT NULL DEFAULT 'light',
    "report_filters_json" TEXT NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "user_preferences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_preferences_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_branches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "time_zone" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address_en" TEXT,
    "address_ar" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "default_locale" TEXT,
    "logo_attachment_id" TEXT,
    "working_days_json" TEXT NOT NULL DEFAULT '[0,1,2,3,4]',
    "opens_at" TEXT,
    "closes_at" TEXT,
    "date_format" TEXT,
    "print_header_en" TEXT,
    "print_header_ar" TEXT,
    "print_footer_en" TEXT,
    "print_footer_ar" TEXT,
    "document_number_prefix" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "branches_default_locale_check" CHECK ("default_locale" IS NULL OR "default_locale" IN ('ar', 'en')),
    CONSTRAINT "branches_date_format_check" CHECK ("date_format" IS NULL OR "date_format" IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY')),
    CONSTRAINT "branches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "branches_logo_attachment_id_fkey" FOREIGN KEY ("logo_attachment_id") REFERENCES "attachments" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_branches" ("address_ar", "address_en", "code", "created_at", "email", "id", "is_active", "name_ar", "name_en", "organization_id", "phone", "time_zone", "updated_at") SELECT "address_ar", "address_en", "code", "created_at", "email", "id", "is_active", "name_ar", "name_en", "organization_id", "phone", "time_zone", "updated_at" FROM "branches";
DROP TABLE "branches";
ALTER TABLE "new_branches" RENAME TO "branches";
CREATE INDEX "branches_organization_id_is_active_idx" ON "branches"("organization_id", "is_active");
CREATE UNIQUE INDEX "branches_organization_id_code_key" ON "branches"("organization_id", "code");
CREATE UNIQUE INDEX "branches_organization_id_id_key" ON "branches"("organization_id", "id");
CREATE TABLE "new_organizations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "default_locale" TEXT NOT NULL DEFAULT 'ar',
    "time_zone" TEXT NOT NULL DEFAULT 'UTC',
    "base_currency_code" TEXT NOT NULL,
    "currency_precision" INTEGER NOT NULL DEFAULT 2,
    "rounding_mode" TEXT NOT NULL DEFAULT 'half_up',
    "mark_precision" INTEGER NOT NULL DEFAULT 2,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "legal_name_en" TEXT,
    "legal_name_ar" TEXT,
    "registration_number" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "address_en" TEXT,
    "address_ar" TEXT,
    "logo_attachment_id" TEXT,
    "supported_locales_json" TEXT NOT NULL DEFAULT '["ar","en"]',
    "date_format" TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
    "time_format" TEXT NOT NULL DEFAULT '24h',
    "calendar" TEXT NOT NULL DEFAULT 'GREGORIAN',
    "number_format" TEXT NOT NULL DEFAULT 'latn',
    "week_starts_on" INTEGER NOT NULL DEFAULT 0,
    "document_language" TEXT NOT NULL DEFAULT 'ar',
    "theme" TEXT NOT NULL DEFAULT 'light',
    "login_message_en" TEXT,
    "login_message_ar" TEXT,
    "print_paper_size" TEXT NOT NULL DEFAULT 'A4',
    "print_orientation" TEXT NOT NULL DEFAULT 'portrait',
    "print_margin_mm" INTEGER NOT NULL DEFAULT 15,
    "print_header_en" TEXT,
    "print_header_ar" TEXT,
    "print_footer_en" TEXT,
    "print_footer_ar" TEXT,
    "print_show_page_numbers" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "organizations_default_locale_check" CHECK ("default_locale" IN ('ar', 'en')),
    CONSTRAINT "organizations_document_language_check" CHECK ("document_language" IN ('ar', 'en')),
    CONSTRAINT "organizations_currency_precision_check" CHECK ("currency_precision" BETWEEN 0 AND 4),
    CONSTRAINT "organizations_mark_precision_check" CHECK ("mark_precision" BETWEEN 0 AND 2),
    CONSTRAINT "organizations_rounding_mode_check" CHECK ("rounding_mode" IN ('half_up', 'half_even', 'down', 'up')),
    CONSTRAINT "organizations_date_format_check" CHECK ("date_format" IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY')),
    CONSTRAINT "organizations_time_format_check" CHECK ("time_format" IN ('12h', '24h')),
    CONSTRAINT "organizations_calendar_check" CHECK ("calendar" IN ('GREGORIAN', 'HIJRI')),
    CONSTRAINT "organizations_number_format_check" CHECK ("number_format" IN ('latn', 'arab')),
    CONSTRAINT "organizations_week_starts_on_check" CHECK ("week_starts_on" BETWEEN 0 AND 6),
    CONSTRAINT "organizations_theme_check" CHECK ("theme" IN ('light', 'system')),
    CONSTRAINT "organizations_print_paper_size_check" CHECK ("print_paper_size" IN ('A4', 'A5', 'LETTER')),
    CONSTRAINT "organizations_print_orientation_check" CHECK ("print_orientation" IN ('portrait', 'landscape')),
    CONSTRAINT "organizations_print_margin_check" CHECK ("print_margin_mm" BETWEEN 5 AND 50),
    CONSTRAINT "organizations_base_currency_code_fkey" FOREIGN KEY ("base_currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "organizations_logo_attachment_id_fkey" FOREIGN KEY ("logo_attachment_id") REFERENCES "attachments" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_organizations" ("base_currency_code", "created_at", "currency_precision", "default_locale", "id", "is_active", "mark_precision", "name_ar", "name_en", "rounding_mode", "slug", "time_zone", "updated_at") SELECT "base_currency_code", "created_at", "currency_precision", "default_locale", "id", "is_active", "mark_precision", "name_ar", "name_en", "rounding_mode", "slug", "time_zone", "updated_at" FROM "organizations";
DROP TABLE "organizations";
ALTER TABLE "new_organizations" RENAME TO "organizations";
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
CREATE INDEX "organizations_base_currency_code_idx" ON "organizations"("base_currency_code");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "configuration_changes_organization_id_created_at_idx" ON "configuration_changes"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "configuration_changes_organization_id_scope_scope_id_key_created_at_idx" ON "configuration_changes"("organization_id", "scope", "scope_id", "key", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_changes_organization_id_id_key" ON "configuration_changes"("organization_id", "id");

-- CreateIndex
CREATE INDEX "numbering_schemes_organization_id_branch_id_is_active_idx" ON "numbering_schemes"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "numbering_schemes_organization_id_scope_key_code_key" ON "numbering_schemes"("organization_id", "scope_key", "code");

-- CreateIndex
CREATE UNIQUE INDEX "numbering_schemes_organization_id_id_key" ON "numbering_schemes"("organization_id", "id");

-- CreateIndex
CREATE INDEX "numbering_issuances_organization_id_entity_type_entity_id_idx" ON "numbering_issuances"("organization_id", "entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "numbering_issuances_organization_id_reference_key" ON "numbering_issuances"("organization_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "numbering_issuances_organization_id_scheme_id_period_key_sequence_value_key" ON "numbering_issuances"("organization_id", "scheme_id", "period_key", "sequence_value");

-- CreateIndex
CREATE INDEX "reference_data_categories_organization_id_branch_id_is_active_display_order_idx" ON "reference_data_categories"("organization_id", "branch_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "reference_data_categories_organization_id_scope_key_code_key" ON "reference_data_categories"("organization_id", "scope_key", "code");

-- CreateIndex
CREATE UNIQUE INDEX "reference_data_categories_organization_id_id_key" ON "reference_data_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "reference_data_values_organization_id_category_id_is_active_display_order_idx" ON "reference_data_values"("organization_id", "category_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "reference_data_values_organization_id_category_id_code_key" ON "reference_data_values"("organization_id", "category_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "reference_data_values_organization_id_id_key" ON "reference_data_values"("organization_id", "id");

-- CreateIndex
CREATE INDEX "localization_entries_organization_id_namespace_key_idx" ON "localization_entries"("organization_id", "namespace", "key");

-- CreateIndex
CREATE UNIQUE INDEX "localization_entries_organization_id_namespace_key_locale_key" ON "localization_entries"("organization_id", "namespace", "key", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "localization_entries_organization_id_id_key" ON "localization_entries"("organization_id", "id");

-- CreateIndex
CREATE INDEX "user_preferences_organization_id_preferred_locale_idx" ON "user_preferences"("organization_id", "preferred_locale");

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_organization_id_user_id_key" ON "user_preferences"("organization_id", "user_id");


-- ---------------------------------------------------------------------------
-- Task 024 centralized settings permissions. Administrators receive all codes;
-- branch and module permissions remain separately grantable.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-settings-dashboard-view','settings.dashboard.view','settings.dashboard','view','organization','View system settings dashboard','عرض لوحة إعدادات النظام','View permitted organization configuration and warnings.'),
('perm-settings-organization-view','settings.organization.view','settings.organization','view','organization','View organization settings','عرض إعدادات المؤسسة','View organization identity, contact, and localization settings.'),
('perm-settings-organization-edit','settings.organization.edit','settings.organization','update','organization','Edit organization settings','تعديل إعدادات المؤسسة','Edit organization identity, contact, and localization settings.'),
('perm-settings-branch-view','settings.branch.view','settings.branch','view','branch','View branch settings','عرض إعدادات الفروع','View branch contact, hours, and localization settings.'),
('perm-settings-branch-edit','settings.branch.edit','settings.branch','update','branch','Edit branch settings','تعديل إعدادات الفروع','Edit settings for an authorized branch.'),
('perm-settings-branding-manage','settings.branding.manage','settings.branding','manage','organization','Manage branding','إدارة الهوية البصرية','Upload logos and manage approved organization branding.'),
('perm-settings-language-manage','settings.language.manage','settings.language','manage','organization','Manage languages','إدارة اللغات','Configure default and supported languages.'),
('perm-settings-translation-manage','settings.translation.manage','settings.translation','manage','organization','Manage business translations','إدارة الترجمات التشغيلية','Create and update approved business translation labels.'),
('perm-settings-regional-manage','settings.regional.manage','settings.regional','manage','organization','Manage regional settings','إدارة الإعدادات الإقليمية','Configure time zone, date, time, number, and calendar display.'),
('perm-settings-currency-manage','settings.currency.manage','settings.currency','manage','organization','Manage currency defaults','إدارة إعدادات العملة','Configure base currency and supported currencies.'),
('perm-settings-numbering-view','settings.numbering.view','settings.numbering','view','organization','View numbering schemes','عرض مخططات الترقيم','View configured numbering schemes and issued numbers.'),
('perm-settings-numbering-manage','settings.numbering.manage','settings.numbering','manage','organization','Manage numbering schemes','إدارة مخططات الترقيم','Create and update numbering schemes without changing issued identifiers.'),
('perm-settings-reference-view','settings.reference.view','settings.reference','view','organization','View reference data','عرض البيانات المرجعية','View administrative lookup lists.'),
('perm-settings-reference-manage','settings.reference.manage','settings.reference','manage','organization','Manage reference data','إدارة البيانات المرجعية','Create and update administrative lookup lists.'),
('perm-settings-module-view','settings.module.view','settings.module','view','organization','View module settings','عرض إعدادات الوحدات','View module configuration ownership and navigation.'),
('perm-settings-printing-manage','settings.printing.manage','settings.printing','manage','organization','Manage printing defaults','إدارة إعدادات الطباعة','Configure paper, margins, headers, footers, and print language.'),
('perm-settings-security-view','settings.security.view','settings.security','view','organization','View security settings','عرض الإعدادات الأمنية','View effective security policy without secrets.'),
('perm-settings-security-manage','settings.security.manage','settings.security','manage','organization','Manage security settings','إدارة الإعدادات الأمنية','Manage supported security policy within approved minimums.'),
('perm-settings-backup-view','settings.backup.view','settings.backup','view','organization','View backup status','عرض حالة النسخ الاحتياطي','View backup configuration status without filesystem paths.'),
('perm-settings-backup-manage','settings.backup.manage','settings.backup','manage','organization','Manage backup settings','إدارة إعدادات النسخ الاحتياطي','Manage supported backup configuration and verification status.'),
('perm-settings-history-view','settings.history.view','settings.history','view','organization','View configuration history','عرض سجل الإعدادات','View configuration changes and previous values.'),
('perm-settings-restore','settings.restore','settings.restore','manage','organization','Restore configuration','استعادة الإعدادات','Restore a safe previous configuration value.'),
('perm-settings-import','settings.import','settings.import','manage','organization','Import configuration','استيراد الإعدادات','Validate and import non-secret configuration.'),
('perm-settings-export','settings.export','settings.export','export','organization','Export configuration','تصدير الإعدادات','Export non-secret configuration for backup or migration.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'settings.%';
