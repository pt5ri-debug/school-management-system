import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { COMMUNICATIONS_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  dateRangeFilter,
  recordCommunicationAudit,
  requireBranch,
} from './shared';

async function branchScope(context: AuthContext, branchId?: string) {
  if (branchId) {
    await requireBranch(context, branchId);
    return [branchId];
  }
  return accessibleBranchIds(context);
}

export async function getCommunicationDashboard(context: AuthContext, branchId?: string) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.dashboardView);
  const branchIds = await branchScope(context, branchId);
  const now = new Date();
  const branchFilter = { OR: [{ branchId: null }, { branchId: { in: branchIds } }] };
  const [announcementCounts, draft, scheduled, published, expired, unread, requestRows, events] =
    await Promise.all([
      withSqliteRetry(() =>
        prisma.announcement.groupBy({
          by: ['status'],
          where: { organizationId: context.user.organizationId, ...branchFilter },
          _count: { _all: true },
        }),
      ),
      withSqliteRetry(() =>
        prisma.announcement.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            status: 'DRAFT',
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.announcement.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            status: 'SCHEDULED',
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.announcement.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            status: 'PUBLISHED',
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.announcement.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            status: 'EXPIRED',
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.attendanceNotification.count({
          where: {
            organizationId: context.user.organizationId,
            userId: context.user.id,
            status: 'UNREAD',
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.communicationRequest.groupBy({
          by: ['status'],
          where: {
            organizationId: context.user.organizationId,
            branchId: { in: branchIds },
          },
          _count: { _all: true },
        }),
      ),
      withSqliteRetry(() =>
        prisma.communicationEvent.findMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: { in: branchIds },
            publicationStatus: 'PUBLISHED',
            calendarEvent: { startsOn: { gte: now } },
          },
          take: 10,
          orderBy: { calendarEvent: { startsOn: 'asc' } },
          include: { calendarEvent: true },
        }),
      ),
    ]);
  const byStatus = Object.fromEntries(
    announcementCounts.map((row) => [row.status, row._count._all]),
  );
  return {
    announcements: {
      draft,
      scheduled,
      published,
      expired,
      byStatus,
      total: announcementCounts.reduce((sum, row) => sum + row._count._all, 0),
    },
    unreadNotifications: unread,
    requests: Object.fromEntries(requestRows.map((row) => [row.status, row._count._all])),
    pendingRequests: requestRows
      .filter((row) => !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(row.status))
      .reduce((sum, row) => sum + row._count._all, 0),
    upcomingEvents: events,
  };
}

export async function getCommunicationReport(
  context: AuthContext,
  input: {
    report: string;
    branchId?: string;
    from?: string;
    to?: string;
    format?: string;
  },
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.reportView);
  const branchIds = await branchScope(context, input.branchId);
  const range = dateRangeFilter(input.from, input.to);
  const createdAt = range ? { createdAt: range } : {};
  let rows: Array<Record<string, string | number>> = [];
  if (input.report === 'ANNOUNCEMENTS_BY_BRANCH') {
    const data = await withSqliteRetry(() =>
      prisma.announcement.groupBy({
        by: ['branchId'],
        where: {
          organizationId: context.user.organizationId,
          OR: [{ branchId: null }, { branchId: { in: branchIds } }],
          ...createdAt,
        },
        _count: { _all: true },
      }),
    );
    const branches = await withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, id: { in: branchIds } },
        select: { id: true, nameEn: true },
      }),
    );
    const names = new Map(branches.map((branch) => [branch.id, branch.nameEn]));
    rows = data.map((row) => ({
      branch: row.branchId ? (names.get(row.branchId) ?? row.branchId) : 'Organization-wide',
      announcements: row._count._all,
    }));
  } else if (input.report === 'ANNOUNCEMENTS_BY_CATEGORY') {
    const data = await withSqliteRetry(() =>
      prisma.announcement.groupBy({
        by: ['category'],
        where: {
          organizationId: context.user.organizationId,
          OR: [{ branchId: null }, { branchId: { in: branchIds } }],
          ...createdAt,
        },
        _count: { _all: true },
      }),
    );
    rows = data.map((row) => ({ category: row.category, announcements: row._count._all }));
  } else if (input.report === 'NOTIFICATIONS_BY_GROUP') {
    const data = await withSqliteRetry(() =>
      prisma.attendanceNotification.groupBy({
        by: ['category'],
        where: {
          organizationId: context.user.organizationId,
          ...(input.branchId ? { branchId: input.branchId } : {}),
          ...createdAt,
        },
        _count: { _all: true },
      }),
    );
    rows = data.map((row) => ({ category: row.category, notifications: row._count._all }));
  } else if (input.report === 'READ_UNREAD') {
    const data = await withSqliteRetry(() =>
      prisma.attendanceNotification.groupBy({
        by: ['status'],
        where: {
          organizationId: context.user.organizationId,
          ...(input.branchId ? { branchId: input.branchId } : {}),
          ...createdAt,
        },
        _count: { _all: true },
      }),
    );
    rows = data.map((row) => ({ status: row.status, notifications: row._count._all }));
  } else if (input.report === 'REQUESTS_BY_STATUS') {
    const data = await withSqliteRetry(() =>
      prisma.communicationRequest.groupBy({
        by: ['status'],
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          ...(range ? { submittedAt: range } : {}),
        },
        _count: { _all: true },
      }),
    );
    rows = data.map((row) => ({ status: row.status, requests: row._count._all }));
  } else if (input.report === 'RESPONSE_TIME') {
    const requests = await withSqliteRetry(() =>
      prisma.communicationRequest.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          respondedAt: { not: null },
          ...(range ? { submittedAt: range } : {}),
        },
        select: { requestNumber: true, submittedAt: true, respondedAt: true, status: true },
        take: 500,
        orderBy: { submittedAt: 'desc' },
      }),
    );
    rows = requests.map((request) => ({
      requestNumber: request.requestNumber,
      status: request.status,
      responseHours: request.respondedAt
        ? Number(
            ((request.respondedAt.getTime() - request.submittedAt.getTime()) / 3_600_000).toFixed(
              2,
            ),
          )
        : '',
    }));
  } else if (input.report === 'EXTERNAL_FAILURES') {
    const data = await withSqliteRetry(() =>
      prisma.attendanceNotification.groupBy({
        by: ['externalState'],
        where: {
          organizationId: context.user.organizationId,
          ...(input.branchId ? { branchId: input.branchId } : {}),
          ...createdAt,
        },
        _count: { _all: true },
      }),
    );
    rows = data.map((row) => ({
      externalState: row.externalState,
      notifications: row._count._all,
    }));
  }
  if (input.format === 'csv') {
    assertPermission(context, COMMUNICATIONS_PERMISSIONS.reportExport);
    const headers = rows.length > 0 ? Object.keys(rows[0] ?? {}) : ['report'];
    const csv = [
      headers.join(','),
      ...rows.map((row) =>
        headers.map((header) => `"${String(row[header] ?? '').replaceAll('"', '""')}"`).join(','),
      ),
    ].join('\n');
    await withSqliteRetry(() =>
      recordCommunicationAudit(prisma, {
        context,
        branchId: input.branchId ?? null,
        action: 'communications.report.exported',
        entityType: 'CommunicationReport',
        entityId: input.report,
        details: { report: input.report, from: input.from, to: input.to },
      }),
    );
    return { format: 'csv' as const, csv, rows };
  }
  return { format: 'json' as const, rows };
}
