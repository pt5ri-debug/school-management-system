import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { SecurityError } from '../security/errors';
import { hasPermission } from '../security/authorization';
import { getDashboard as getUserAdministrationDashboard } from '../security/admin';
import { getMonitoringDashboard } from '../monitoring/health';
import { getBackupHealth } from '../monitoring/backups';
import { getDatabaseHealth } from '../monitoring/database';
import { getStorageHealth } from '../monitoring/storage';
import { getMaintenanceState } from '../monitoring/maintenance';
import { MONITORING_PERMISSIONS } from '../monitoring/constants';
import { SYSTEM_ACCESS_PERMISSIONS } from './constants';

export interface SystemWorkspace {
  generatedAt: string;
  organization: { id: string; nameEn: string; nameAr: string };
  version: string;
  environment: string;
  migrations: Array<{
    name: string;
    finishedAt: string | null;
    rolledBackAt: string | null;
  }>;
  migrationStatus: 'AVAILABLE' | 'UNAVAILABLE';
  userSummary: Awaited<ReturnType<typeof getUserAdministrationDashboard>> | null;
  health: Awaited<ReturnType<typeof getMonitoringDashboard>> | null;
  backup: Awaited<ReturnType<typeof getBackupHealth>> | null;
  database: Awaited<ReturnType<typeof getDatabaseHealth>> | null;
  storage: Awaited<ReturnType<typeof getStorageHealth>> | null;
  maintenance: Awaited<ReturnType<typeof getMaintenanceState>> | null;
  configurationChanges: number;
  auditEvents: number;
  notes: string[];
}

export async function getSystemWorkspace(context: AuthContext): Promise<SystemWorkspace> {
  if (!SYSTEM_ACCESS_PERMISSIONS.some((permission) => hasPermission(context, permission))) {
    throw new SecurityError(403, 'forbidden', 'You cannot access system administration');
  }
  const organization = await withSqliteRetry(() =>
    prisma.organization.findUnique({
      where: { id: context.user.organizationId },
      select: { id: true, nameEn: true, nameAr: true },
    }),
  );
  if (!organization)
    throw new SecurityError(404, 'organization_not_found', 'Organization not found');

  const migrationRows = await withSqliteRetry(async () => {
    try {
      return await prisma.$queryRaw<
        Array<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>
      >`SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at DESC LIMIT 25`;
    } catch {
      return null;
    }
  });

  const canViewUsers = hasPermission(context, 'security.user.view');
  const canViewMonitoring =
    context.allBranches &&
    hasPermission(context, MONITORING_PERMISSIONS.dashboardView) &&
    hasPermission(context, MONITORING_PERMISSIONS.healthView);
  const [
    userSummary,
    health,
    backup,
    database,
    storage,
    maintenance,
    configurationChanges,
    auditEvents,
  ] = await Promise.all([
    canViewUsers ? getUserAdministrationDashboard(context) : Promise.resolve(null),
    canViewMonitoring ? getMonitoringDashboard(context).catch(() => null) : Promise.resolve(null),
    context.allBranches && hasPermission(context, MONITORING_PERMISSIONS.backupView)
      ? getBackupHealth(context).catch(() => null)
      : Promise.resolve(null),
    context.allBranches && hasPermission(context, MONITORING_PERMISSIONS.databaseView)
      ? getDatabaseHealth(context).catch(() => null)
      : Promise.resolve(null),
    context.allBranches && hasPermission(context, MONITORING_PERMISSIONS.storageView)
      ? getStorageHealth(context).catch(() => null)
      : Promise.resolve(null),
    context.allBranches && hasPermission(context, MONITORING_PERMISSIONS.maintenanceManage)
      ? getMaintenanceState(context).catch(() => null)
      : Promise.resolve(null),
    withSqliteRetry(() =>
      prisma.configurationChange.count({
        where: {
          organizationId: context.user.organizationId,
          ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        },
      }),
    ),
    hasPermission(context, 'security.audit.view')
      ? withSqliteRetry(() =>
          prisma.auditLog.count({
            where: {
              organizationId: context.user.organizationId,
              ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
            },
          }),
        )
      : Promise.resolve(0),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    organization,
    version: process.env.npm_package_version ?? '0.1.0',
    environment: process.env.NODE_ENV ?? 'unknown',
    migrations: (migrationRows ?? []).map((row) => ({
      name: row.migration_name,
      finishedAt: row.finished_at ? new Date(row.finished_at).toISOString() : null,
      rolledBackAt: row.rolled_back_at ? new Date(row.rolled_back_at).toISOString() : null,
    })),
    migrationStatus: migrationRows ? 'AVAILABLE' : 'UNAVAILABLE',
    userSummary,
    health,
    backup,
    database,
    storage,
    maintenance,
    configurationChanges,
    auditEvents,
    notes: [
      'Destructive operations are not exposed here. Use the documented backup and restore procedure with explicit confirmation.',
      'Release and version management is not implemented; the version shown is the local package version when available.',
      'Monitoring data is shown only to authorized all-branch administrators.',
    ],
  };
}
