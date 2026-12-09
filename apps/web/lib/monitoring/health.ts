import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { APP_VERSION, SERVICE_NAME, PHASE } from '../status';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  AUTH_FAILURE_CRITICAL_COUNT,
  AUTH_FAILURE_WARNING_COUNT,
  AUTH_FAILURE_WINDOW_MINUTES,
  ERROR_RATE_CRITICAL_COUNT,
  ERROR_RATE_WARNING_COUNT,
  ERROR_RATE_WINDOW_MINUTES,
  MONITORING_PERMISSIONS,
} from './constants';
import type { AlertSeverity, ComponentStatus, HealthStatus } from './constants';
import { getBackupHealth } from './backups';
import { getDatabaseHealth } from './database';
import { getStorageHealth } from './storage';
import { readHostMetrics } from './host-metrics';
import { getAlertSummary, listAlerts, raiseOperationalAlert } from './alerts';
import { getMaintenanceState } from './maintenance';
import { listMonitoringAudit, getSecurityEvents } from './audit';
import { getErrorSummary, listApplicationErrors } from './errors';
import {
  getMonitoringConfiguration,
  requireAllBranches,
  recordCheckRun,
  requireMonitoringPermission,
  worstStatus,
} from './shared';

export interface HealthComponent {
  key: 'application' | 'database' | 'storage' | 'backup' | 'host' | 'audit';
  status: ComponentStatus;
  reasonEn: string | null;
  reasonAr: string | null;
  checkedAt: string;
  details: Record<string, unknown>;
}

export interface HealthSnapshot {
  status: HealthStatus;
  application: {
    service: string;
    version: string;
    phase: string;
    available: boolean;
    ready: boolean;
    startedAt: string;
    uptimeSeconds: number;
    lastHealthCheckAt: string;
  };
  components: HealthComponent[];
  host: Awaited<ReturnType<typeof readHostMetrics>> | null;
  database: Awaited<ReturnType<typeof getDatabaseHealth>>;
  storage: Awaited<ReturnType<typeof getStorageHealth>>;
  backup: Awaited<ReturnType<typeof getBackupHealth>>;
  maintenance: Awaited<ReturnType<typeof getMaintenanceState>>;
  alertSummary: Array<{ status: string; severity: string; count: number }>;
  openAlertCount: number;
  checkedAt: string;
}

function thresholdStatus(
  value: number | null,
  warning: number,
  critical: number,
  direction: 'high' | 'low',
): ComponentStatus {
  if (value === null) return 'UNKNOWN';
  if (direction === 'high') {
    if (value >= critical) return 'CRITICAL';
    if (value >= warning) return 'WARNING';
    return 'HEALTHY';
  }
  if (value <= critical) return 'CRITICAL';
  if (value <= warning) return 'WARNING';
  return 'HEALTHY';
}

function reasonFor(
  status: ComponentStatus,
  labelEn: string,
  labelAr: string,
  detail?: string,
): { reasonEn: string | null; reasonAr: string | null } {
  if (status === 'HEALTHY') return { reasonEn: null, reasonAr: null };
  if (status === 'UNKNOWN') {
    return {
      reasonEn: `${labelEn} status could not be verified`,
      reasonAr: `تعذر التحقق من ${labelAr}`,
    };
  }
  return {
    reasonEn: detail ? `${labelEn}: ${detail}` : `${labelEn} requires attention`,
    reasonAr: detail ? `${labelAr}: ${detail}` : `${labelAr} يحتاج إلى مراجعة`,
  };
}

export async function getHealthSnapshot(context: AuthContext): Promise<HealthSnapshot> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.healthView);
  requireAllBranches(context);
  const checkedAt = new Date().toISOString();
  const [config, host, database, storage, backup, maintenance, alertSummary] = await Promise.all([
    getMonitoringConfiguration(context),
    readHostMetrics().catch(() => null),
    getDatabaseHealth(context),
    getStorageHealth(context),
    getBackupHealth(context),
    getMaintenanceState(context),
    hasPermission(context, MONITORING_PERMISSIONS.alertsView)
      ? getAlertSummary(context)
      : Promise.resolve([]),
  ]);
  const hostCpuStatus = thresholdStatus(
    host?.cpuUtilizationPercent ?? null,
    config.warningCpuPercent,
    config.criticalCpuPercent,
    'high',
  );
  const hostMemoryStatus = thresholdStatus(
    host?.usedMemoryPercent ?? null,
    config.warningMemoryPercent,
    config.criticalMemoryPercent,
    'high',
  );
  const hostDiskStatus = thresholdStatus(
    host?.diskFreePercent ?? null,
    config.warningDiskFreePercent,
    config.criticalDiskFreePercent,
    'low',
  );
  const hostStatus = worstStatus([hostCpuStatus, hostMemoryStatus, hostDiskStatus]);
  const appAvailable = true;
  const appReady = database.connected;
  const appStatus: ComponentStatus = appReady ? 'HEALTHY' : 'CRITICAL';
  const components: HealthComponent[] = [
    {
      key: 'application',
      status: appStatus,
      ...reasonFor(
        appStatus,
        'Application',
        'التطبيق',
        appReady ? undefined : 'Database dependency is unavailable',
      ),
      checkedAt,
      details: {
        version: APP_VERSION,
        phase: PHASE,
        ready: appReady,
        uptimeSeconds: Math.floor(process.uptime()),
      },
    },
    {
      key: 'database',
      status: database.status,
      ...reasonFor(database.status, 'Database', 'قاعدة البيانات', database.reason ?? undefined),
      checkedAt,
      details: {
        engine: database.engine,
        version: database.version,
        schemaVersion: database.schemaVersion,
        journalMode: database.journalMode,
        sizeBytes: database.databaseBytes,
      },
    },
    {
      key: 'storage',
      status: storage.status,
      ...reasonFor(
        storage.status,
        'Document storage',
        'تخزين المستندات',
        storage.reason ?? undefined,
      ),
      checkedAt,
      details: {
        available: storage.available,
        documentCount: storage.documentCount,
        totalDocumentBytes: storage.totalDocumentBytes,
        diskFreePercent: storage.diskFreePercent,
      },
    },
    {
      key: 'backup',
      status: backup.status,
      ...reasonFor(
        backup.status,
        'Backup',
        'النسخ الاحتياطي',
        backup.overdue ? 'backup is overdue' : (backup.reason ?? undefined),
      ),
      checkedAt,
      details: {
        latestBackupId: backup.latestBackupId,
        lastSuccessAt: backup.lastSuccessAt,
        backupAgeHours: backup.backupAgeHours,
        verificationStatus: backup.verificationStatus,
      },
    },
    {
      key: 'host',
      status: hostStatus,
      ...reasonFor(
        hostStatus,
        'Host resources',
        'موارد الخادم',
        hostStatus === 'UNKNOWN'
          ? 'host metrics are unavailable on this platform'
          : hostDiskStatus !== 'HEALTHY'
            ? 'disk space is low'
            : 'CPU or memory usage is high',
      ),
      checkedAt,
      details: {
        platform: host?.platform ?? null,
        cpuUtilizationPercent: host?.cpuUtilizationPercent ?? null,
        usedMemoryPercent: host?.usedMemoryPercent ?? null,
        diskFreePercent: host?.diskFreePercent ?? null,
      },
    },
    {
      key: 'audit',
      status: 'UNKNOWN',
      ...reasonFor('UNKNOWN', 'Audit integrity', 'سلامة سجل التدقيق'),
      checkedAt,
      details: { note: 'Run audit integrity verification for a definitive result.' },
    },
  ];
  const overall = maintenance.active
    ? 'MAINTENANCE'
    : worstStatus(
        components
          .filter((component) => component.key !== 'audit')
          .map((component) => component.status),
      );
  const openAlertCount = alertSummary
    .filter((item) => ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'].includes(item.status))
    .reduce((total, item) => total + item.count, 0);
  return {
    status: overall,
    application: {
      service: SERVICE_NAME,
      version: APP_VERSION,
      phase: PHASE,
      available: appAvailable,
      ready: appReady,
      startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      lastHealthCheckAt: checkedAt,
    },
    components,
    host,
    database,
    storage,
    backup,
    maintenance,
    alertSummary,
    openAlertCount,
    checkedAt,
  };
}

async function raiseIfNeeded(
  context: AuthContext,
  input: {
    severity: AlertSeverity;
    category: string;
    component: string;
    dedupeKey: string;
    titleEn: string;
    titleAr: string;
    descriptionEn: string;
    descriptionAr: string;
  },
): Promise<void> {
  await raiseOperationalAlert({
    organizationId: context.user.organizationId,
    ...input,
  });
}

export async function evaluateHealthAlerts(
  context: AuthContext,
  snapshot: HealthSnapshot,
): Promise<void> {
  for (const component of snapshot.components) {
    if (component.key === 'audit' || component.status === 'HEALTHY') continue;
    const severity: AlertSeverity =
      component.status === 'CRITICAL'
        ? 'CRITICAL'
        : component.status === 'WARNING'
          ? 'WARNING'
          : 'INFO';
    await raiseIfNeeded(context, {
      severity,
      category: component.key,
      component: component.key,
      dedupeKey: `health:${component.key}:${component.status}`,
      titleEn: `${component.key} health is ${component.status}`,
      titleAr: `صحة ${component.key} هي ${component.status}`,
      descriptionEn: component.reasonEn ?? 'Health status requires review',
      descriptionAr: component.reasonAr ?? 'حالة الصحة تحتاج إلى مراجعة',
    });
  }
  const authSince = new Date(Date.now() - AUTH_FAILURE_WINDOW_MINUTES * 60_000);
  const failedLogins = await withSqliteRetry(() =>
    prisma.loginAttempt.count({
      where: {
        organizationId: context.user.organizationId,
        success: false,
        createdAt: { gte: authSince },
      },
    }),
  );
  if (failedLogins >= AUTH_FAILURE_WARNING_COUNT) {
    const severity: AlertSeverity =
      failedLogins >= AUTH_FAILURE_CRITICAL_COUNT ? 'CRITICAL' : 'WARNING';
    await raiseIfNeeded(context, {
      severity,
      category: 'security',
      component: 'authentication',
      dedupeKey: `security:auth_failures:${severity}`,
      titleEn: 'Repeated authentication failures',
      titleAr: 'تكرار محاولات المصادقة الفاشلة',
      descriptionEn: `${failedLogins} failed sign-in attempts were recorded in the last ${AUTH_FAILURE_WINDOW_MINUTES} minutes.`,
      descriptionAr: `تم تسجيل ${failedLogins} محاولة دخول فاشلة خلال آخر ${AUTH_FAILURE_WINDOW_MINUTES} دقيقة.`,
    });
  }
  const errorSince = new Date(Date.now() - ERROR_RATE_WINDOW_MINUTES * 60_000);
  const recentErrors = await withSqliteRetry(() =>
    prisma.applicationErrorLog.count({
      where: {
        OR: [{ organizationId: context.user.organizationId }, { organizationId: null }],
        severity: { in: ['ERROR', 'FATAL'] },
        createdAt: { gte: errorSince },
      },
    }),
  );
  if (recentErrors >= ERROR_RATE_WARNING_COUNT) {
    const severity: AlertSeverity =
      recentErrors >= ERROR_RATE_CRITICAL_COUNT ? 'CRITICAL' : 'WARNING';
    await raiseIfNeeded(context, {
      severity,
      category: 'errors',
      component: 'application',
      dedupeKey: `errors:recent:${severity}`,
      titleEn: 'Excessive application errors',
      titleAr: 'أخطاء تطبيق مفرطة',
      descriptionEn: `${recentErrors} error-level events were recorded in the last ${ERROR_RATE_WINDOW_MINUTES} minutes.`,
      descriptionAr: `تم تسجيل ${recentErrors} حدث خطأ خلال آخر ${ERROR_RATE_WINDOW_MINUTES} دقيقة.`,
    });
  }
}

export async function runApplicationHealthCheck(context: AuthContext): Promise<HealthSnapshot> {
  const snapshot = await getHealthSnapshot(context);
  await recordCheckRun({
    context,
    checkType: 'APPLICATION',
    status: snapshot.status === 'MAINTENANCE' ? 'WARNING' : snapshot.status,
    summaryEn: `Application health is ${snapshot.status}`,
    summaryAr: `صحة التطبيق هي ${snapshot.status}`,
    details: {
      status: snapshot.status,
      ready: snapshot.application.ready,
      openAlertCount: snapshot.openAlertCount,
      components: snapshot.components.map((component) => ({
        key: component.key,
        status: component.status,
      })),
    },
  });
  return snapshot;
}

export async function getMonitoringDashboard(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.dashboardView);
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.healthView);
  requireAllBranches(context);
  const snapshot = await getHealthSnapshot(context);
  await evaluateHealthAlerts(context, snapshot);
  const [alerts, errors, errorSummary] = await Promise.all([
    listAlerts(context, { status: 'OPEN' }).catch(() => []),
    hasPermission(context, MONITORING_PERMISSIONS.errorsView)
      ? listApplicationErrors(context, { pageSize: 5 }).catch(() => ({ items: [] }))
      : Promise.resolve({ items: [] }),
    hasPermission(context, MONITORING_PERMISSIONS.errorsView)
      ? getErrorSummary(context).catch(() => ({ counts: [] }))
      : Promise.resolve({ counts: [] }),
  ]);
  const [security, audit] = await Promise.all([
    hasPermission(context, MONITORING_PERMISSIONS.securityView)
      ? getSecurityEvents(context, { pageSize: 5 }).catch(() => ({ items: [] }))
      : Promise.resolve({ items: [] }),
    hasPermission(context, MONITORING_PERMISSIONS.auditView)
      ? listMonitoringAudit(context, { pageSize: 5 }).catch(() => ({ items: [] }))
      : Promise.resolve({ items: [] }),
  ]);
  return {
    health: snapshot,
    alerts,
    recentErrors: errors.items,
    errorSummary,
    recentSecurityEvents: security.items,
    recentAuditEvents: audit.items,
    generatedAt: new Date().toISOString(),
  };
}
