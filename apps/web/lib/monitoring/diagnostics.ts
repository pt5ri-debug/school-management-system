import 'server-only';
import { APP_VERSION, PHASE, SERVICE_NAME } from '../status';
import type { AuthContext } from '../security/session';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import { getBackupHealth } from './backups';
import { getDatabaseHealth } from './database';
import { getStorageHealth } from './storage';
import { listApplicationErrors } from './errors';
import { getAuditRetentionSummary } from './audit';
import { getHealthSnapshot } from './health';
import { getMaintenanceState } from './maintenance';
import {
  auditMonitoring,
  getMonitoringConfiguration,
  requireAllBranches,
  requireMonitoringPermission,
} from './shared';

export interface DiagnosticPackage {
  formatVersion: 1;
  generatedAt: string;
  application: {
    service: string;
    version: string;
    phase: string;
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    healthStatus: string;
    ready: boolean;
  };
  database: {
    engine: string;
    version: string | null;
    schemaVersion: string | null;
    appliedMigrations: number | null;
    sizeBytes: number | null;
    walBytes: number | null;
    journalMode: string | null;
    lastIntegrityCheck: unknown;
    status: string;
  };
  storage: {
    status: string;
    available: boolean;
    documentCount: number;
    totalDocumentBytes: number;
    diskFreePercent: number | null;
    lastIntegrityCheck: unknown;
  };
  backup: {
    status: string;
    latestBackupId: string | null;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
    lastVerifiedAt: string | null;
    verificationStatus: string | null;
    backupAgeHours: number | null;
    databaseIncluded: boolean;
    documentsIncluded: boolean;
  };
  monitoring: {
    status: string;
    components: Array<{ key: string; status: string; reasonEn: string | null }>;
    openAlertCount: number;
    maintenance: unknown;
    configuration: {
      warningCpuPercent: number;
      criticalCpuPercent: number;
      warningMemoryPercent: number;
      criticalMemoryPercent: number;
      warningDiskFreePercent: number;
      criticalDiskFreePercent: number;
      slowRequestMs: number;
      refreshSeconds: number;
      errorRetentionDays: number;
      auditRetentionDays: number;
    };
  };
  recentErrors: Array<{
    severity: string;
    component: string;
    category: string;
    message: string;
    errorCode: string | null;
    correlationId: string | null;
    createdAt: string;
  }>;
  auditRetention: {
    auditRetentionDays: number;
    total: number;
    olderThanPolicy: number;
    automaticDeletion: false;
  };
  limitations: string[];
}

export async function buildDiagnosticPackage(context: AuthContext): Promise<DiagnosticPackage> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.diagnosticsGenerate);
  requireAllBranches(context);
  const [health, database, storage, backup, errors, config, retention, maintenance] =
    await Promise.all([
      getHealthSnapshot(context),
      getDatabaseHealth(context),
      getStorageHealth(context),
      getBackupHealth(context),
      listApplicationErrors(context, { pageSize: 20 }),
      getMonitoringConfiguration(context),
      getAuditRetentionSummary(context),
      getMaintenanceState(context),
    ]);
  return {
    formatVersion: 1,
    generatedAt: new Date().toISOString(),
    application: {
      service: SERVICE_NAME,
      version: APP_VERSION,
      phase: PHASE,
      nodeVersion: process.version,
      platform: process.platform,
      uptimeSeconds: Math.floor(process.uptime()),
      healthStatus: health.status,
      ready: health.application.ready,
    },
    database: {
      engine: database.engine,
      version: database.version,
      schemaVersion: database.schemaVersion,
      appliedMigrations: database.appliedMigrations,
      sizeBytes: database.databaseBytes,
      walBytes: database.walBytes,
      journalMode: database.journalMode,
      lastIntegrityCheck: database.lastIntegrityCheck,
      status: database.status,
    },
    storage: {
      status: storage.status,
      available: storage.available,
      documentCount: storage.documentCount,
      totalDocumentBytes: storage.totalDocumentBytes,
      diskFreePercent: storage.diskFreePercent,
      lastIntegrityCheck: storage.lastIntegrityCheck,
    },
    backup: {
      status: backup.status,
      latestBackupId: backup.latestBackupId,
      lastSuccessAt: backup.lastSuccessAt,
      lastFailureAt: backup.lastFailureAt,
      lastVerifiedAt: backup.lastVerifiedAt,
      verificationStatus: backup.verificationStatus,
      backupAgeHours: backup.backupAgeHours,
      databaseIncluded: backup.databaseIncluded,
      documentsIncluded: backup.documentsIncluded,
    },
    monitoring: {
      status: health.status,
      components: health.components.map((component) => ({
        key: component.key,
        status: component.status,
        reasonEn: component.reasonEn,
      })),
      openAlertCount: health.openAlertCount,
      maintenance,
      configuration: {
        warningCpuPercent: config.warningCpuPercent,
        criticalCpuPercent: config.criticalCpuPercent,
        warningMemoryPercent: config.warningMemoryPercent,
        criticalMemoryPercent: config.criticalMemoryPercent,
        warningDiskFreePercent: config.warningDiskFreePercent,
        criticalDiskFreePercent: config.criticalDiskFreePercent,
        slowRequestMs: config.slowRequestMs,
        refreshSeconds: config.refreshSeconds,
        errorRetentionDays: config.errorRetentionDays,
        auditRetentionDays: config.auditRetentionDays,
      },
    },
    recentErrors: errors.items.map((error) => ({
      severity: error.severity,
      component: error.component,
      category: error.category,
      message: error.message,
      errorCode: error.errorCode,
      correlationId: error.correlationId,
      createdAt: error.createdAt,
    })),
    auditRetention: {
      auditRetentionDays: retention.auditRetentionDays,
      total: retention.total,
      olderThanPolicy: retention.olderThanPolicy,
      automaticDeletion: false,
    },
    limitations: [
      'Diagnostic packages exclude student, guardian, employee, payroll, and document content.',
      'Host metrics depend on the Node.js operating-system adapter and require Windows 11 verification on the target laptop.',
      'Audit hash chaining detects content changes and pointer gaps; a local administrator with full database access can still alter or delete files.',
      'Automatic audit deletion is not implemented; retention values are policy metadata until an approved archive procedure is configured.',
    ],
  };
}

export async function exportDiagnosticPackage(context: AuthContext) {
  const packageData = await buildDiagnosticPackage(context);
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.diagnosticsGenerated,
    'diagnostic_package',
    null,
    {
      formatVersion: packageData.formatVersion,
      generatedAt: packageData.generatedAt,
      errorCount: packageData.recentErrors.length,
    },
  );
  return packageData;
}
