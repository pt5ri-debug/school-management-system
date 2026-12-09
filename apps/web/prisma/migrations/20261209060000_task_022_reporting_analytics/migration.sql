-- CreateTable
CREATE TABLE "reporting_saved_reports" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "owner_user_id" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description_en" TEXT,
    "description_ar" TEXT,
    "category" TEXT NOT NULL,
    "data_source" TEXT NOT NULL,
    "columns_json" TEXT NOT NULL DEFAULT '[]',
    "filters_json" TEXT NOT NULL DEFAULT '{}',
    "group_by" TEXT,
    "aggregations_json" TEXT NOT NULL DEFAULT '[]',
    "sort_by" TEXT,
    "sort_direction" TEXT NOT NULL DEFAULT 'asc',
    "is_shared" BOOLEAN NOT NULL DEFAULT false,
    "shared_role_codes_json" TEXT NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "reporting_saved_reports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reporting_saved_reports_organization_id_owner_user_id_fkey" FOREIGN KEY ("organization_id", "owner_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "reporting_dashboard_preferences" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "visible_kpis_json" TEXT NOT NULL DEFAULT '[]',
    "widget_order_json" TEXT NOT NULL DEFAULT '[]',
    "default_branch_id" TEXT,
    "default_range_days" INTEGER NOT NULL DEFAULT 30,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "reporting_dashboard_preferences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reporting_dashboard_preferences_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "reporting_schedules" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "owner_user_id" TEXT NOT NULL,
    "saved_report_id" TEXT,
    "report_key" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'MONTHLY',
    "format" TEXT NOT NULL DEFAULT 'CSV',
    "filters_json" TEXT NOT NULL DEFAULT '{}',
    "next_run_at" DATETIME NOT NULL,
    "last_run_at" DATETIME,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "reporting_schedules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reporting_schedules_organization_id_owner_user_id_fkey" FOREIGN KEY ("organization_id", "owner_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "reporting_schedules_organization_id_saved_report_id_fkey" FOREIGN KEY ("organization_id", "saved_report_id") REFERENCES "reporting_saved_reports" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "reporting_runs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "schedule_id" TEXT,
    "saved_report_id" TEXT,
    "report_key" TEXT NOT NULL,
    "report_name_en" TEXT NOT NULL,
    "report_name_ar" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "data_scope_json" TEXT NOT NULL DEFAULT '{}',
    "filters_json" TEXT NOT NULL DEFAULT '{}',
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "file_name" TEXT,
    "storage_path" TEXT,
    "error_message" TEXT,
    "generated_by" TEXT NOT NULL,
    "started_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" DATETIME,
    CONSTRAINT "reporting_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reporting_runs_organization_id_schedule_id_fkey" FOREIGN KEY ("organization_id", "schedule_id") REFERENCES "reporting_schedules" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "reporting_runs_organization_id_generated_by_fkey" FOREIGN KEY ("organization_id", "generated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "reporting_saved_reports_organization_id_category_is_active_idx" ON "reporting_saved_reports"("organization_id", "category", "is_active");

-- CreateIndex
CREATE INDEX "reporting_saved_reports_organization_id_owner_user_id_is_active_idx" ON "reporting_saved_reports"("organization_id", "owner_user_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "reporting_saved_reports_organization_id_owner_user_id_name_en_key" ON "reporting_saved_reports"("organization_id", "owner_user_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "reporting_saved_reports_organization_id_id_key" ON "reporting_saved_reports"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "reporting_dashboard_preferences_organization_id_user_id_key" ON "reporting_dashboard_preferences"("organization_id", "user_id");

-- CreateIndex
CREATE INDEX "reporting_schedules_organization_id_is_active_next_run_at_idx" ON "reporting_schedules"("organization_id", "is_active", "next_run_at");

-- CreateIndex
CREATE INDEX "reporting_schedules_organization_id_owner_user_id_idx" ON "reporting_schedules"("organization_id", "owner_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "reporting_schedules_organization_id_id_key" ON "reporting_schedules"("organization_id", "id");

-- CreateIndex
CREATE INDEX "reporting_runs_organization_id_report_key_started_at_idx" ON "reporting_runs"("organization_id", "report_key", "started_at");

-- CreateIndex
CREATE INDEX "reporting_runs_organization_id_schedule_id_started_at_idx" ON "reporting_runs"("organization_id", "schedule_id", "started_at");

-- CreateIndex
CREATE INDEX "reporting_runs_organization_id_generated_by_started_at_idx" ON "reporting_runs"("organization_id", "generated_by", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "reporting_runs_organization_id_id_key" ON "reporting_runs"("organization_id", "id");


-- ---------------------------------------------------------------------------
-- Task 022 reporting permissions. Administrators receive all reporting codes.
-- Other roles can be granted report categories explicitly by an administrator.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-reporting-dashboard-view','reporting.dashboard.view','reporting.dashboard','view','organization','View executive dashboard','عرض لوحة الإدارة التنفيذية','View authorized executive KPI cards and summaries.'),
('perm-reporting-academic-view','reporting.academic.view','reporting.academic','view','organization','View academic reports','عرض التقارير الأكاديمية','View enrollment, distribution, attendance, and examination reports.'),
('perm-reporting-student-affairs-view','reporting.student-affairs.view','reporting.student-affairs','view','organization','View student affairs reports','عرض تقارير شؤون الطلاب','View student affairs request and records reports.'),
('perm-reporting-finance-view','reporting.finance.view','reporting.finance','view','organization','View financial reports','عرض التقارير المالية','View invoices, collections, receivables, refunds, and finance summaries.'),
('perm-reporting-payroll-view','reporting.payroll.view','reporting.payroll','view','organization','View payroll reports','عرض تقارير الرواتب','View confidential payroll and salary reports.'),
('perm-reporting-hr-view','reporting.hr.view','reporting.hr','view','organization','View HR reports','عرض تقارير الموارد البشرية','View employee, leave, attendance, training, and evaluation reports.'),
('perm-reporting-procurement-view','reporting.procurement.view','reporting.procurement','view','organization','View procurement reports','عرض تقارير المشتريات','View requisitions, purchase orders, and supplier reports.'),
('perm-reporting-inventory-view','reporting.inventory.view','reporting.inventory','view','organization','View inventory reports','عرض تقارير المخزون','View stock balances, movements, issues, and valuation reports.'),
('perm-reporting-assets-view','reporting.assets.view','reporting.assets','view','organization','View asset reports','عرض تقارير الأصول','View fixed asset registers, assignments, maintenance, and disposals.'),
('perm-reporting-maintenance-view','reporting.maintenance.view','reporting.maintenance','view','organization','View maintenance reports','عرض تقارير الصيانة','View work orders, preventive compliance, costs, and downtime reports.'),
('perm-reporting-transportation-view','reporting.transportation.view','reporting.transportation','view','organization','View transportation reports','عرض تقارير النقل','View subscriptions, routes, trips, incidents, and fleet reports.'),
('perm-reporting-library-view','reporting.library.view','reporting.library','view','organization','View library reports','عرض تقارير المكتبة','View catalog, circulation, loans, and reservation reports.'),
('perm-reporting-communications-view','reporting.communications.view','reporting.communications','view','organization','View communication reports','عرض تقارير الاتصالات','View announcement, notification, request, and response reports.'),
('perm-reporting-custom-create','reporting.custom.create','reporting.custom','create','organization','Create custom reports','إنشاء التقارير المخصصة','Build reports from approved data sources and fields.'),
('perm-reporting-definitions-save','reporting.definitions.save','reporting.definitions','manage','organization','Save report definitions','حفظ تعريفات التقارير','Save, share, and update authorized report definitions.'),
('perm-reporting-schedule-manage','reporting.schedule.manage','reporting.schedule','manage','organization','Schedule reports','جدولة التقارير','Create and dispatch local report schedules.'),
('perm-reporting-export','reporting.export','reporting.export','export','organization','Export reports','تصدير التقارير','Export authorized reports to CSV, XLSX, PDF, or HTML.'),
('perm-reporting-templates-manage','reporting.templates.manage','reporting.templates','manage','organization','Manage report templates','إدارة قوالب التقارير','Manage report branding and templates.'),
('perm-reporting-data-quality-view','reporting.data-quality.view','reporting.data-quality','view','organization','View data-quality reports','عرض تقارير جودة البيانات','View data-quality findings without modifying source records.'),
('perm-reporting-audit-view','reporting.audit.view','reporting.audit','view','organization','View reporting audit history','عرض سجل تدقيق التقارير','View report generation, export, and definition audit events.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'reporting.%';
