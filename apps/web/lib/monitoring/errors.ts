import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { MONITORING_PERMISSIONS } from './constants';
export { logApplicationError, logUnknownError } from './error-writer';
import type { AuthContext } from '../security/session';
import {
  auditMonitoring,
  getMonitoringConfiguration,
  requireAllBranches,
  requireMonitoringPermission,
} from './shared';

export interface ErrorLogView {
  id: string;
  severity: string;
  component: string;
  category: string;
  message: string;
  errorCode: string | null;
  correlationId: string | null;
  requestPath: string | null;
  requestMethod: string | null;
  statusCode: number | null;
  createdAt: string;
}

export async function listApplicationErrors(
  context: AuthContext,
  query: {
    search?: string;
    severity?: string;
    component?: string;
    category?: string;
    correlationId?: string;
    from?: Date;
    to?: Date;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<{
  items: ErrorLogView[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.errorsView);
  requireAllBranches(context);
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(Math.max(query.pageSize ?? 25, 1), 100);
  const where = {
    OR: [{ organizationId: context.user.organizationId }, { organizationId: null }],
    ...(query.severity ? { severity: query.severity } : {}),
    ...(query.component ? { component: query.component } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.correlationId ? { correlationId: query.correlationId } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: query.from } : {}),
            ...(query.to ? { lte: query.to } : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          AND: [
            {
              OR: [
                { message: { contains: query.search } },
                { component: { contains: query.search } },
                { category: { contains: query.search } },
                { errorCode: { contains: query.search } },
                { correlationId: { contains: query.search } },
              ],
            },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.applicationErrorLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.applicationErrorLog.count({ where })),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      severity: row.severity,
      component: row.component,
      category: row.category,
      message: row.message,
      errorCode: row.errorCode,
      correlationId: row.correlationId,
      requestPath: row.requestPath,
      requestMethod: row.requestMethod,
      statusCode: row.statusCode,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getErrorSummary(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.errorsView);
  requireAllBranches(context);
  const since = new Date(Date.now() - 24 * 3_600_000);
  const groups = await withSqliteRetry(() =>
    prisma.applicationErrorLog.groupBy({
      by: ['severity'],
      where: {
        OR: [{ organizationId: context.user.organizationId }, { organizationId: null }],
        createdAt: { gte: since },
      },
      _count: { _all: true },
    }),
  );
  return {
    windowHours: 24,
    counts: groups.map((group) => ({ severity: group.severity, count: group._count._all })),
  };
}

export async function pruneExpiredErrorLogs(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.retentionManage);
  requireAllBranches(context);
  const config = await getMonitoringConfiguration(context);
  const cutoff = new Date(Date.now() - config.errorRetentionDays * 86_400_000);
  const deleted = await withSqliteRetry(() =>
    prisma.applicationErrorLog.deleteMany({
      where: {
        organizationId: context.user.organizationId,
        createdAt: { lt: cutoff },
      },
    }),
  );
  await auditMonitoring(context, 'monitoring.error_logs_pruned', 'application_error_log', null, {
    retentionDays: config.errorRetentionDays,
    deleted: deleted.count,
    cutoff: cutoff.toISOString(),
  });
  return {
    deleted: deleted.count,
    retentionDays: config.errorRetentionDays,
    cutoff: cutoff.toISOString(),
  };
}
