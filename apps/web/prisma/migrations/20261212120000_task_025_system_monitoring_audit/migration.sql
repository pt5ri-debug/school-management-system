-- Task 025: centralized monitoring, audit review, and operational health.
-- Additive migration. It does not rewrite or delete existing business rows.

-- ---------------------------------------------------------------------------
-- Extend the existing audit trail instead of creating a duplicate audit system.
-- Existing rows receive safe defaults; integrity hashes apply to new events.
-- ---------------------------------------------------------------------------
ALTER TABLE "audit_logs" ADD COLUMN "severity" TEXT NOT NULL DEFAULT 'INFO';
ALTER TABLE "audit_logs" ADD COLUMN "category" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "outcome" TEXT NOT NULL DEFAULT 'SUCCESS';
ALTER TABLE "audit_logs" ADD COLUMN "correlation_id" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "event_hash" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "previous_hash" TEXT;

CREATE INDEX "audit_logs_organization_id_action_created_at_idx" ON "audit_logs"("organization_id", "action", "created_at");
CREATE INDEX "audit_logs_organization_id_severity_created_at_idx" ON "audit_logs"("organization_id", "severity", "created_at");
CREATE INDEX "audit_logs_correlation_id_idx" ON "audit_logs"("correlation_id");

-- ---------------------------------------------------------------------------
-- Organization-scoped monitoring configuration.
-- ---------------------------------------------------------------------------
CREATE TABLE "monitoring_configurations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "warning_cpu_percent" INTEGER NOT NULL DEFAULT 85,
    "critical_cpu_percent" INTEGER NOT NULL DEFAULT 95,
    "warning_memory_percent" INTEGER NOT NULL DEFAULT 85,
    "critical_memory_percent" INTEGER NOT NULL DEFAULT 95,
    "warning_disk_free_percent" INTEGER NOT NULL DEFAULT 15,
    "critical_disk_free_percent" INTEGER NOT NULL DEFAULT 5,
    "slow_request_ms" INTEGER NOT NULL DEFAULT 1500,
    "refresh_seconds" INTEGER NOT NULL DEFAULT 60,
    "error_retention_days" INTEGER NOT NULL DEFAULT 30,
    "audit_retention_days" INTEGER NOT NULL DEFAULT 365,
    "alert_cooldown_minutes" INTEGER NOT NULL DEFAULT 30,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "monitoring_configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "monitoring_thresholds_check" CHECK (
        "warning_cpu_percent" BETWEEN 1 AND 100 AND
        "critical_cpu_percent" BETWEEN 1 AND 100 AND
        "warning_cpu_percent" <= "critical_cpu_percent" AND
        "warning_memory_percent" BETWEEN 1 AND 100 AND
        "critical_memory_percent" BETWEEN 1 AND 100 AND
        "warning_memory_percent" <= "critical_memory_percent" AND
        "warning_disk_free_percent" BETWEEN 1 AND 100 AND
        "critical_disk_free_percent" BETWEEN 1 AND 100 AND
        "critical_disk_free_percent" <= "warning_disk_free_percent" AND
        "slow_request_ms" BETWEEN 50 AND 60000 AND
        "refresh_seconds" BETWEEN 15 AND 3600 AND
        "error_retention_days" BETWEEN 1 AND 3650 AND
        "audit_retention_days" BETWEEN 30 AND 36500 AND
        "alert_cooldown_minutes" BETWEEN 1 AND 1440
    )
);
CREATE UNIQUE INDEX "monitoring_configurations_organization_id_key" ON "monitoring_configurations"("organization_id");

-- ---------------------------------------------------------------------------
-- Sanitized application error diagnostics.
-- ---------------------------------------------------------------------------
CREATE TABLE "application_error_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT,
    "branch_id" TEXT,
    "actor_id" TEXT,
    "severity" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "error_code" TEXT,
    "correlation_id" TEXT,
    "request_path" TEXT,
    "request_method" TEXT,
    "status_code" INTEGER,
    "details_json" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "application_error_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "application_error_logs_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "application_error_logs_organization_id_created_at_idx" ON "application_error_logs"("organization_id", "created_at");
CREATE INDEX "application_error_logs_severity_created_at_idx" ON "application_error_logs"("severity", "created_at");
CREATE INDEX "application_error_logs_correlation_id_idx" ON "application_error_logs"("correlation_id");

-- ---------------------------------------------------------------------------
-- Aggregate performance buckets. No request or response content is stored.
-- ---------------------------------------------------------------------------
CREATE TABLE "performance_metrics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scope_key" TEXT NOT NULL,
    "organization_id" TEXT,
    "branch_id" TEXT,
    "metric" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "window_start" DATETIME NOT NULL,
    "window_end" DATETIME NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "slow_count" INTEGER NOT NULL DEFAULT 0,
    "total_ms" INTEGER NOT NULL DEFAULT 0,
    "max_ms" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "performance_metrics_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "performance_metrics_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "performance_metrics_scope_key_metric_operation_window_start_key" ON "performance_metrics"("scope_key", "metric", "operation", "window_start");
CREATE INDEX "performance_metrics_organization_id_window_start_idx" ON "performance_metrics"("organization_id", "window_start");
CREATE INDEX "performance_metrics_metric_window_start_idx" ON "performance_metrics"("metric", "window_start");

-- ---------------------------------------------------------------------------
-- Operational alerts with explicit lifecycle and deduplication keys.
-- ---------------------------------------------------------------------------
CREATE TABLE "operational_alerts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "description_en" TEXT NOT NULL,
    "description_ar" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "occurrence_count" INTEGER NOT NULL DEFAULT 1,
    "first_seen_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledged_by" TEXT,
    "acknowledged_at" DATETIME,
    "resolved_by" TEXT,
    "resolved_at" DATETIME,
    "resolution" TEXT,
    "closed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "operational_alerts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "operational_alerts_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "operational_alerts_status_check" CHECK ("status" IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','RESOLVED','CLOSED')),
    CONSTRAINT "operational_alerts_severity_check" CHECK ("severity" IN ('INFO','WARNING','CRITICAL'))
);
CREATE INDEX "operational_alerts_organization_id_status_severity_idx" ON "operational_alerts"("organization_id", "status", "severity");
CREATE INDEX "operational_alerts_organization_id_dedupe_key_status_idx" ON "operational_alerts"("organization_id", "dedupe_key", "status");
CREATE INDEX "operational_alerts_branch_id_status_idx" ON "operational_alerts"("branch_id", "status");

-- ---------------------------------------------------------------------------
-- Maintenance windows. The partial unique index enforces one active window per organization.
-- ---------------------------------------------------------------------------
CREATE TABLE "maintenance_windows" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT NOT NULL,
    "starts_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expected_end_at" DATETIME,
    "ended_at" DATETIME,
    "initiated_by" TEXT NOT NULL,
    "ended_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_windows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "maintenance_windows_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_windows_status_check" CHECK ("status" IN ('ACTIVE','ENDED'))
);
CREATE INDEX "maintenance_windows_organization_id_status_idx" ON "maintenance_windows"("organization_id", "status");
CREATE UNIQUE INDEX "maintenance_windows_one_active_per_organization" ON "maintenance_windows"("organization_id") WHERE "status" = 'ACTIVE';

-- ---------------------------------------------------------------------------
-- Append-only history for administrator-initiated checks.
-- ---------------------------------------------------------------------------
CREATE TABLE "health_check_runs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "check_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "summary_en" TEXT NOT NULL,
    "summary_ar" TEXT NOT NULL,
    "details_json" TEXT,
    "performed_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "health_check_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "health_check_runs_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "health_check_runs_status_check" CHECK ("status" IN ('HEALTHY','WARNING','CRITICAL','UNKNOWN'))
);
CREATE INDEX "health_check_runs_organization_id_check_type_created_at_idx" ON "health_check_runs"("organization_id", "check_type", "created_at");

-- Extend the existing permission action vocabulary for non-destructive checks and verification.
DROP TRIGGER IF EXISTS "permissions_code_format_check";
CREATE TRIGGER "permissions_code_format_check"
BEFORE INSERT ON "permissions"
WHEN NEW."code" <> lower(NEW."code")
  OR length(NEW."code") < 3
  OR NEW."code" NOT GLOB '[a-z]*'
  OR NEW."code" GLOB '*[^a-z0-9_.-]*'
  OR NEW."action" NOT IN ('view', 'create', 'update', 'delete', 'approve', 'export', 'manage', 'check', 'verify', 'generate')
  OR NEW."scope" NOT IN ('organization', 'branch')
BEGIN
    SELECT RAISE(ABORT, 'permissions.code, action, or scope is invalid');
END;

-- ---------------------------------------------------------------------------
-- Task 025 permissions. Administrators receive all monitoring codes.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-monitoring-dashboard-view','monitoring.dashboard.view','monitoring.dashboard','view','organization','View monitoring dashboard','عرض لوحة المراقبة','View operational health, alerts, and recent events.'),
('perm-monitoring-health-view','monitoring.health.view','monitoring.health','view','organization','View system health','عرض صحة النظام','View application, database, storage, backup, and host health.'),
('perm-monitoring-performance-view','monitoring.performance.view','monitoring.performance','view','organization','View performance metrics','عرض مؤشرات الأداء','View aggregate performance measurements.'),
('perm-monitoring-errors-view','monitoring.errors.view','monitoring.errors','view','organization','View application errors','عرض أخطاء التطبيق','View sanitized application error diagnostics.'),
('perm-monitoring-security-view','monitoring.security.view','monitoring.security','view','organization','View security events','عرض الأحداث الأمنية','View authentication and security audit events.'),
('perm-monitoring-audit-view','monitoring.audit.view','monitoring.audit','view','organization','View audit log','عرض سجل التدقيق','Search and review audit records within authorized scope.'),
('perm-monitoring-audit-export','monitoring.audit.export','monitoring.audit','export','organization','Export audit log','تصدير سجل التدقيق','Export authorized audit records.'),
('perm-monitoring-database-view','monitoring.database.view','monitoring.database','view','organization','View database health','عرض صحة قاعدة البيانات','View database connectivity, size, migration, and WAL status.'),
('perm-monitoring-database-check','monitoring.database.check','monitoring.database','check','organization','Run database integrity check','تشغيل فحص سلامة قاعدة البيانات','Run a non-destructive database integrity check.'),
('perm-monitoring-storage-view','monitoring.storage.view','monitoring.storage','view','organization','View storage health','عرض صحة التخزين','View document storage capacity and integrity status.'),
('perm-monitoring-storage-check','monitoring.storage.check','monitoring.storage','check','organization','Run file integrity check','تشغيل فحص سلامة الملفات','Run a non-destructive document integrity scan.'),
('perm-monitoring-backup-view','monitoring.backup.view','monitoring.backup','view','organization','View backup status','عرض حالة النسخ الاحتياطي','View backup age, size, and verification status.'),
('perm-monitoring-backup-verify','monitoring.backup.verify','monitoring.backup','verify','organization','Verify backup','التحقق من النسخ الاحتياطي','Run a non-destructive backup verification.'),
('perm-monitoring-alerts-view','monitoring.alerts.view','monitoring.alerts','view','organization','View operational alerts','عرض التنبيهات التشغيلية','View operational alert lifecycle.'),
('perm-monitoring-alerts-manage','monitoring.alerts.manage','monitoring.alerts','manage','organization','Manage operational alerts','إدارة التنبيهات التشغيلية','Acknowledge, progress, resolve, and close alerts.'),
('perm-monitoring-maintenance-manage','monitoring.maintenance.manage','monitoring.maintenance','manage','organization','Manage maintenance mode','إدارة وضع الصيانة','Enable and disable controlled maintenance mode.'),
('perm-monitoring-diagnostics-generate','monitoring.diagnostics.generate','monitoring.diagnostics','generate','organization','Generate diagnostic package','إنشاء حزمة تشخيص','Preview and export a sanitized local diagnostic package.'),
('perm-monitoring-retention-manage','monitoring.retention.manage','monitoring.retention','manage','organization','Manage audit retention','إدارة الاحتفاظ بالتدقيق','Configure retention policy without automatic destructive deletion.'),
('perm-monitoring-config-manage','monitoring.config.manage','monitoring.config','manage','organization','Manage monitoring configuration','إدارة إعدادات المراقبة','Configure monitoring thresholds and refresh intervals.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'monitoring.%';
