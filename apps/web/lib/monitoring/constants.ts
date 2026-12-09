export const MONITORING_PERMISSIONS = {
  dashboardView: 'monitoring.dashboard.view',
  healthView: 'monitoring.health.view',
  performanceView: 'monitoring.performance.view',
  errorsView: 'monitoring.errors.view',
  securityView: 'monitoring.security.view',
  auditView: 'monitoring.audit.view',
  auditExport: 'monitoring.audit.export',
  databaseView: 'monitoring.database.view',
  databaseCheck: 'monitoring.database.check',
  storageView: 'monitoring.storage.view',
  storageCheck: 'monitoring.storage.check',
  backupView: 'monitoring.backup.view',
  backupVerify: 'monitoring.backup.verify',
  alertsView: 'monitoring.alerts.view',
  alertsManage: 'monitoring.alerts.manage',
  maintenanceManage: 'monitoring.maintenance.manage',
  diagnosticsGenerate: 'monitoring.diagnostics.generate',
  retentionManage: 'monitoring.retention.manage',
  configManage: 'monitoring.config.manage',
} as const;

export const MONITORING_ADMIN_PERMISSIONS = Object.values(MONITORING_PERMISSIONS);

export const HEALTH_STATUSES = [
  'HEALTHY',
  'WARNING',
  'CRITICAL',
  'UNKNOWN',
  'MAINTENANCE',
] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

export const COMPONENT_STATUSES = ['HEALTHY', 'WARNING', 'CRITICAL', 'UNKNOWN'] as const;
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];

export const ALERT_SEVERITIES = ['INFO', 'WARNING', 'CRITICAL'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export const ALERT_STATUSES = [
  'OPEN',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const MAINTENANCE_STATUSES = ['ACTIVE', 'ENDED'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const ERROR_SEVERITIES = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'] as const;
export type ErrorSeverity = (typeof ERROR_SEVERITIES)[number];

export const AUDIT_OUTCOMES = ['SUCCESS', 'FAILURE', 'DENIED', 'PARTIAL'] as const;

export const CHECK_TYPES = ['APPLICATION', 'DATABASE', 'STORAGE', 'BACKUP', 'AUDIT'] as const;
export type CheckType = (typeof CHECK_TYPES)[number];

export const MONITORING_AUDIT_ACTIONS = {
  maintenanceEnabled: 'monitoring.maintenance_enabled',
  maintenanceDisabled: 'monitoring.maintenance_disabled',
  alertAcknowledged: 'monitoring.alert_acknowledged',
  alertStatusChanged: 'monitoring.alert_status_changed',
  databaseCheckRun: 'monitoring.database_check_run',
  storageCheckRun: 'monitoring.storage_check_run',
  backupVerified: 'monitoring.backup_verified',
  auditIntegrityVerified: 'monitoring.audit_integrity_verified',
  diagnosticsGenerated: 'monitoring.diagnostics_generated',
  auditExported: 'monitoring.audit_exported',
  configurationUpdated: 'monitoring.configuration_updated',
  alertRaised: 'monitoring.alert_raised',
} as const;

export const DEFAULT_MONITORING_CONFIGURATION = {
  warningCpuPercent: 85,
  criticalCpuPercent: 95,
  warningMemoryPercent: 85,
  criticalMemoryPercent: 95,
  warningDiskFreePercent: 15,
  criticalDiskFreePercent: 5,
  slowRequestMs: 1500,
  refreshSeconds: 60,
  errorRetentionDays: 30,
  auditRetentionDays: 365,
  alertCooldownMinutes: 30,
} as const;

export const BACKUP_OVERDUE_HOURS = 36;
export const BACKUP_CRITICAL_OVERDUE_HOURS = 72;
export const AUTH_FAILURE_WINDOW_MINUTES = 15;
export const AUTH_FAILURE_WARNING_COUNT = 10;
export const AUTH_FAILURE_CRITICAL_COUNT = 25;
export const ERROR_RATE_WINDOW_MINUTES = 15;
export const ERROR_RATE_WARNING_COUNT = 10;
export const ERROR_RATE_CRITICAL_COUNT = 25;
