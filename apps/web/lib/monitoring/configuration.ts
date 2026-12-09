import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { monitoringConfigurationSchema } from './schemas';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import {
  auditMonitoring,
  getMonitoringConfiguration,
  monitoringError,
  requireAllBranches,
  requireMonitoringPermission,
} from './shared';

export async function readMonitoringConfiguration(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.configManage);
  requireAllBranches(context);
  return getMonitoringConfiguration(context);
}

export async function updateMonitoringConfiguration(context: AuthContext, input: unknown) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.configManage);
  requireAllBranches(context);
  const parsed = monitoringConfigurationSchema.safeParse(input);
  if (!parsed.success) {
    throw monitoringError(400, 'validation_error', 'Monitoring configuration is invalid');
  }
  const data = parsed.data;
  const before = await getMonitoringConfiguration(context);
  const updated = await withSqliteRetry(() =>
    prisma.monitoringConfiguration.update({
      where: { organizationId: context.user.organizationId },
      data,
    }),
  );
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.configurationUpdated,
    'monitoring_configuration',
    updated.id,
    {
      before: {
        warningCpuPercent: before.warningCpuPercent,
        criticalCpuPercent: before.criticalCpuPercent,
        warningMemoryPercent: before.warningMemoryPercent,
        criticalMemoryPercent: before.criticalMemoryPercent,
        warningDiskFreePercent: before.warningDiskFreePercent,
        criticalDiskFreePercent: before.criticalDiskFreePercent,
        slowRequestMs: before.slowRequestMs,
        refreshSeconds: before.refreshSeconds,
        errorRetentionDays: before.errorRetentionDays,
        auditRetentionDays: before.auditRetentionDays,
        alertCooldownMinutes: before.alertCooldownMinutes,
      },
      after: data,
    },
  );
  return updated;
}
