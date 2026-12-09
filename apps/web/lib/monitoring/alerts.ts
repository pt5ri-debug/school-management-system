import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  MONITORING_AUDIT_ACTIONS,
  MONITORING_PERMISSIONS,
} from './constants';
import type { AlertSeverity, AlertStatus } from './constants';
import {
  assertBranchAccess,
  auditMonitoring,
  monitoringError,
  requireAllBranches,
  requireMonitoringPermission,
} from './shared';

const ACTIVE_STATUSES: AlertStatus[] = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'];

export interface AlertInput {
  organizationId: string;
  branchId?: string | null;
  category: string;
  severity: AlertSeverity;
  component: string;
  dedupeKey: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
}

export interface AlertView {
  id: string;
  organizationId: string;
  branchId: string | null;
  category: string;
  severity: string;
  status: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  component: string;
  dedupeKey: string;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolution: string | null;
  closedAt: string | null;
  createdAt: string;
}

function mapAlert(row: {
  id: string;
  organizationId: string;
  branchId: string | null;
  category: string;
  severity: string;
  status: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  component: string;
  dedupeKey: string;
  occurrenceCount: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  acknowledgedBy: string | null;
  acknowledgedAt: Date | null;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  resolution: string | null;
  closedAt: Date | null;
  createdAt: Date;
}): AlertView {
  return {
    ...row,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function raiseOperationalAlert(input: AlertInput): Promise<void> {
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const existing = await tx.operationalAlert.findFirst({
          where: {
            organizationId: input.organizationId,
            dedupeKey: input.dedupeKey,
            status: { in: ACTIVE_STATUSES },
          },
          orderBy: { lastSeenAt: 'desc' },
        });
        const severityRank = (severity: string) =>
          ALERT_SEVERITIES.indexOf(severity as AlertSeverity);
        if (existing) {
          await tx.operationalAlert.update({
            where: { id: existing.id },
            data: {
              occurrenceCount: { increment: 1 },
              lastSeenAt: new Date(),
              severity:
                severityRank(input.severity) > severityRank(existing.severity)
                  ? input.severity
                  : existing.severity,
              descriptionEn: input.descriptionEn,
              descriptionAr: input.descriptionAr,
            },
          });
          return;
        }
        await tx.operationalAlert.create({
          data: {
            organizationId: input.organizationId,
            branchId: input.branchId ?? null,
            category: input.category,
            severity: input.severity,
            status: 'OPEN',
            titleEn: input.titleEn,
            titleAr: input.titleAr,
            descriptionEn: input.descriptionEn,
            descriptionAr: input.descriptionAr,
            component: input.component,
            dedupeKey: input.dedupeKey,
          },
        });
      }),
    );
  } catch {
    // Alert generation must not break health checks.
  }
}

export async function listAlerts(
  context: AuthContext,
  filters: { status?: string; severity?: string; category?: string; branchId?: string } = {},
): Promise<AlertView[]> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.alertsView);
  if (filters.branchId) assertBranchAccess(context, filters.branchId);
  const branchScope = context.allBranches
    ? filters.branchId
      ? { branchId: filters.branchId }
      : {}
    : { branchId: { in: [...context.branchIds] } };
  const rows = await withSqliteRetry(() =>
    prisma.operationalAlert.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...branchScope,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.severity ? { severity: filters.severity } : {}),
        ...(filters.category ? { category: filters.category } : {}),
      },
      orderBy: [{ status: 'asc' }, { lastSeenAt: 'desc' }],
      take: 200,
    }),
  );
  return rows.map(mapAlert);
}

export async function getAlertSummary(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.alertsView);
  const branchScope = context.allBranches ? {} : { branchId: { in: [...context.branchIds] } };
  const rows = await withSqliteRetry(() =>
    prisma.operationalAlert.groupBy({
      by: ['status', 'severity'],
      where: { organizationId: context.user.organizationId, ...branchScope },
      _count: { _all: true },
    }),
  );
  return rows.map((row) => ({
    status: row.status,
    severity: row.severity,
    count: row._count._all,
  }));
}

async function findAlert(context: AuthContext, alertId: string) {
  const alert = await withSqliteRetry(() =>
    prisma.operationalAlert.findFirst({
      where: { id: alertId, organizationId: context.user.organizationId },
    }),
  );
  if (!alert) throw monitoringError(404, 'not_found', 'Alert was not found');
  assertBranchAccess(context, alert.branchId);
  return alert;
}

export async function acknowledgeAlert(context: AuthContext, alertId: string): Promise<AlertView> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.alertsManage);
  const alert = await findAlert(context, alertId);
  if (alert.status !== 'OPEN') {
    throw monitoringError(409, 'invalid_transition', 'Only an open alert can be acknowledged');
  }
  const updated = await withSqliteRetry(() =>
    prisma.operationalAlert.update({
      where: { id: alert.id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedBy: context.user.id,
        acknowledgedAt: new Date(),
      },
    }),
  );
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.alertAcknowledged,
    'operational_alert',
    alert.id,
    { category: alert.category, severity: alert.severity },
    alert.branchId,
  );
  return mapAlert(updated);
}

const TRANSITIONS: Record<string, AlertStatus[]> = {
  OPEN: ['ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'],
  ACKNOWLEDGED: ['IN_PROGRESS', 'RESOLVED'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
};

export async function changeAlertStatus(
  context: AuthContext,
  alertId: string,
  status: AlertStatus,
  resolution?: string,
): Promise<AlertView> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.alertsManage);
  const alert = await findAlert(context, alertId);
  if (!TRANSITIONS[alert.status]?.includes(status)) {
    throw monitoringError(
      409,
      'invalid_transition',
      'The requested alert transition is not allowed',
    );
  }
  if (status === 'RESOLVED' && !resolution?.trim()) {
    throw monitoringError(400, 'resolution_required', 'A resolution note is required');
  }
  const now = new Date();
  const updated = await withSqliteRetry(() =>
    prisma.operationalAlert.update({
      where: { id: alert.id },
      data: {
        status,
        ...(status === 'RESOLVED'
          ? { resolvedBy: context.user.id, resolvedAt: now, resolution: resolution?.trim() ?? null }
          : {}),
        ...(status === 'CLOSED' ? { closedAt: now } : {}),
      },
    }),
  );
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.alertStatusChanged,
    'operational_alert',
    alert.id,
    { from: alert.status, to: status, resolution: resolution?.trim() ?? null },
    alert.branchId,
  );
  return mapAlert(updated);
}

export function alertStatuses(): readonly string[] {
  return ALERT_STATUSES;
}

export function requireAlertAllBranches(context: AuthContext): void {
  requireAllBranches(context);
}
