import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { clearMaintenanceCache, getActiveMaintenanceWindow } from '../maintenance-mode';
import type { AuthContext } from '../security/session';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import {
  auditMonitoring,
  monitoringError,
  requireAllBranches,
  requireMonitoringPermission,
} from './shared';

export interface MaintenanceView {
  id: string;
  status: string;
  reason: string;
  startsAt: string;
  expectedEndAt: string | null;
  endedAt: string | null;
  initiatedBy: string;
  endedBy: string | null;
  createdAt: string;
}

function mapWindow(row: {
  id: string;
  status: string;
  reason: string;
  startsAt: Date;
  expectedEndAt: Date | null;
  endedAt: Date | null;
  initiatedBy: string;
  endedBy: string | null;
  createdAt: Date;
}): MaintenanceView {
  return {
    id: row.id,
    status: row.status,
    reason: row.reason,
    startsAt: row.startsAt.toISOString(),
    expectedEndAt: row.expectedEndAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
    initiatedBy: row.initiatedBy,
    endedBy: row.endedBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getMaintenanceState(context: AuthContext) {
  const active = await getActiveMaintenanceWindow(context.user.organizationId, { useCache: false });
  return {
    active: active
      ? {
          id: active.id,
          reason: active.reason,
          startsAt: active.startsAt.toISOString(),
          expectedEndAt: active.expectedEndAt?.toISOString() ?? null,
          initiatedBy: active.initiatedBy,
        }
      : null,
    checkedAt: new Date().toISOString(),
  };
}

export async function listMaintenanceHistory(context: AuthContext): Promise<MaintenanceView[]> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.maintenanceManage);
  requireAllBranches(context);
  const rows = await withSqliteRetry(() =>
    prisma.maintenanceWindow.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  );
  return rows.map(mapWindow);
}

export async function enableMaintenance(
  context: AuthContext,
  input: { reason: string; expectedEndAt?: Date },
): Promise<MaintenanceView> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.maintenanceManage);
  requireAllBranches(context);
  const reason = input.reason.trim();
  if (reason.length < 3)
    throw monitoringError(400, 'reason_required', 'A maintenance reason is required');
  if (input.expectedEndAt && input.expectedEndAt <= new Date()) {
    throw monitoringError(400, 'invalid_end_time', 'Expected end time must be in the future');
  }
  const existing = await getActiveMaintenanceWindow(context.user.organizationId, {
    useCache: false,
  });
  if (existing)
    throw monitoringError(409, 'maintenance_active', 'Maintenance mode is already active');
  try {
    const created = await withSqliteRetry(() =>
      prisma.maintenanceWindow.create({
        data: {
          organizationId: context.user.organizationId,
          status: 'ACTIVE',
          reason,
          expectedEndAt: input.expectedEndAt ?? null,
          initiatedBy: context.user.id,
        },
      }),
    );
    clearMaintenanceCache();
    await auditMonitoring(
      context,
      MONITORING_AUDIT_ACTIONS.maintenanceEnabled,
      'maintenance_window',
      created.id,
      { reason, expectedEndAt: created.expectedEndAt?.toISOString() ?? null },
      null,
      'WARN',
    );
    return mapWindow(created);
  } catch {
    throw monitoringError(409, 'maintenance_active', 'Maintenance mode could not be enabled');
  }
}

export async function disableMaintenance(
  context: AuthContext,
  reason?: string,
): Promise<MaintenanceView> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.maintenanceManage);
  requireAllBranches(context);
  const active = await getActiveMaintenanceWindow(context.user.organizationId, { useCache: false });
  if (!active) throw monitoringError(409, 'maintenance_inactive', 'Maintenance mode is not active');
  const updated = await withSqliteRetry(() =>
    prisma.maintenanceWindow.update({
      where: { id: active.id },
      data: {
        status: 'ENDED',
        endedAt: new Date(),
        endedBy: context.user.id,
      },
    }),
  );
  clearMaintenanceCache();
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.maintenanceDisabled,
    'maintenance_window',
    updated.id,
    { reason: reason?.trim() ?? null },
    null,
    'INFO',
  );
  return mapWindow(updated);
}
