import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  REPORTING_AUDIT_ACTIONS,
  REPORTING_CATEGORY_PERMISSIONS,
  REPORTING_LIMITS,
  REPORTING_PERMISSIONS,
  type ReportingFormat,
} from './constants';
import { assertPermission, parseJsonObject, recordReportingAudit, reportingError } from './shared';
import { getReportDefinition } from './catalog';
import { createReportExport } from './export';

function nextRun(frequency: string, from: Date): Date {
  const next = new Date(from);
  if (frequency === 'DAILY') next.setUTCDate(next.getUTCDate() + 1);
  else if (frequency === 'WEEKLY') next.setUTCDate(next.getUTCDate() + 7);
  else if (frequency === 'MONTHLY') next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCDate(next.getUTCDate() + 90);
  return next;
}

export async function listSchedules(context: AuthContext) {
  assertPermission(context, REPORTING_PERMISSIONS.scheduleManage);
  return withSqliteRetry(() =>
    prisma.reportingSchedule.findMany({
      where: { organizationId: context.user.organizationId, ownerUserId: context.user.id },
      orderBy: { nextRunAt: 'asc' },
      take: 100,
    }),
  );
}

export async function createSchedule(
  context: AuthContext,
  input: {
    nameEn: string;
    nameAr: string;
    reportKey: string;
    savedReportId?: string;
    branchId?: string;
    frequency: string;
    format: ReportingFormat;
    filters?: Record<string, string | number | boolean | null>;
    nextRunAt: string;
    isActive?: boolean;
  },
) {
  assertPermission(context, REPORTING_PERMISSIONS.scheduleManage);
  if (!input.savedReportId) {
    const definition = getReportDefinition(input.reportKey);
    if (!definition)
      throw reportingError(404, 'report_not_found', 'Report definition was not found');
  } else {
    const saved = await withSqliteRetry(() =>
      prisma.reportingSavedReport.findFirst({
        where: {
          id: input.savedReportId,
          organizationId: context.user.organizationId,
          isActive: true,
        },
      }),
    );
    if (!saved) throw reportingError(404, 'definition_not_found', 'Saved report was not found');
    const sharedRoles = JSON.parse(saved.sharedRoleCodesJson) as string[];
    const canUse =
      saved.ownerUserId === context.user.id ||
      (saved.isShared && sharedRoles.some((role) => context.roleCodes.has(role)));
    const categoryPermission =
      REPORTING_CATEGORY_PERMISSIONS[saved.category as keyof typeof REPORTING_CATEGORY_PERMISSIONS];
    if (!canUse || !categoryPermission || !context.permissions.has(categoryPermission)) {
      throw reportingError(404, 'definition_not_found', 'Saved report was not found');
    }
  }
  const next = new Date(input.nextRunAt);
  if (Number.isNaN(next.getTime()))
    throw reportingError(400, 'invalid_schedule_date', 'The next run date is invalid');
  return withSqliteRetry(() =>
    prisma.reportingSchedule.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: input.branchId ?? null,
        ownerUserId: context.user.id,
        savedReportId: input.savedReportId ?? null,
        reportKey: input.reportKey,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        frequency: input.frequency,
        format: input.format,
        filtersJson: JSON.stringify(input.filters ?? {}),
        nextRunAt: next,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  ).then(async (row) => {
    await recordReportingAudit(prisma, {
      context,
      branchId: row.branchId,
      action: REPORTING_AUDIT_ACTIONS.scheduleCreated,
      entityType: 'ReportingSchedule',
      entityId: row.id,
      details: { reportKey: row.reportKey, frequency: row.frequency, format: row.format },
    });
    return row;
  });
}

export async function updateSchedule(
  context: AuthContext,
  id: string,
  input: {
    nameEn?: string;
    nameAr?: string;
    frequency?: string;
    format?: ReportingFormat;
    filters?: Record<string, string | number | boolean | null>;
    nextRunAt?: string;
    isActive?: boolean;
  },
) {
  assertPermission(context, REPORTING_PERMISSIONS.scheduleManage);
  const existing = await withSqliteRetry(() =>
    prisma.reportingSchedule.findFirst({
      where: { id, organizationId: context.user.organizationId, ownerUserId: context.user.id },
    }),
  );
  if (!existing) throw reportingError(404, 'schedule_not_found', 'Report schedule was not found');
  const next = input.nextRunAt ? new Date(input.nextRunAt) : undefined;
  if (next && Number.isNaN(next.getTime()))
    throw reportingError(400, 'invalid_schedule_date', 'The next run date is invalid');
  const row = await withSqliteRetry(() =>
    prisma.reportingSchedule.update({
      where: { id: existing.id },
      data: {
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        frequency: input.frequency,
        format: input.format,
        filtersJson: input.filters ? JSON.stringify(input.filters) : undefined,
        nextRunAt: next,
        isActive: input.isActive,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordReportingAudit(prisma, {
    context,
    branchId: row.branchId,
    action: REPORTING_AUDIT_ACTIONS.scheduleUpdated,
    entityType: 'ReportingSchedule',
    entityId: row.id,
    details: { fields: Object.keys(input) },
  });
  return row;
}

export async function deactivateSchedule(context: AuthContext, id: string) {
  assertPermission(context, REPORTING_PERMISSIONS.scheduleManage);
  const existing = await withSqliteRetry(() =>
    prisma.reportingSchedule.findFirst({
      where: { id, organizationId: context.user.organizationId, ownerUserId: context.user.id },
    }),
  );
  if (!existing) throw reportingError(404, 'schedule_not_found', 'Report schedule was not found');
  const row = await withSqliteRetry(() =>
    prisma.reportingSchedule.update({
      where: { id: existing.id },
      data: { isActive: false, updatedBy: context.user.id },
    }),
  );
  await recordReportingAudit(prisma, {
    context,
    branchId: row.branchId,
    action: REPORTING_AUDIT_ACTIONS.scheduleUpdated,
    entityType: 'ReportingSchedule',
    entityId: row.id,
    details: { isActive: false },
  });
  return row;
}

export async function dispatchDueSchedules(context: AuthContext) {
  assertPermission(context, REPORTING_PERMISSIONS.scheduleManage);
  const due = await withSqliteRetry(() =>
    prisma.reportingSchedule.findMany({
      where: {
        organizationId: context.user.organizationId,
        ownerUserId: context.user.id,
        isActive: true,
        nextRunAt: { lte: new Date() },
      },
      orderBy: { nextRunAt: 'asc' },
      take: REPORTING_LIMITS.maxSchedulesPerDispatch,
    }),
  );
  const results: Array<{ id: string; status: 'SUCCESS' | 'FAILED'; message?: string }> = [];
  for (const schedule of due) {
    const claimed = await withSqliteRetry(() =>
      prisma.reportingSchedule.updateMany({
        where: { id: schedule.id, isActive: true, nextRunAt: schedule.nextRunAt },
        data: {
          lastRunAt: new Date(),
          nextRunAt: nextRun(schedule.frequency, new Date()),
        },
      }),
    );
    if (claimed.count !== 1) continue;
    try {
      await createReportExport(context, {
        reportKey: schedule.reportKey,
        savedReportId: schedule.savedReportId ?? undefined,
        format: schedule.format as ReportingFormat,
        branchId: schedule.branchId ?? undefined,
        filters: parseJsonObject(schedule.filtersJson) as Record<
          string,
          string | number | boolean | null
        >,
        scheduleId: schedule.id,
      });
      await recordReportingAudit(prisma, {
        context,
        branchId: schedule.branchId,
        action: REPORTING_AUDIT_ACTIONS.scheduleDispatched,
        entityType: 'ReportingSchedule',
        entityId: schedule.id,
        details: { reportKey: schedule.reportKey, format: schedule.format, outcome: 'SUCCESS' },
      });
      results.push({ id: schedule.id, status: 'SUCCESS' });
    } catch (error) {
      const message =
        error instanceof Error ? error.message.slice(0, 300) : 'Scheduled report failed';
      await recordReportingAudit(prisma, {
        context,
        branchId: schedule.branchId,
        action: REPORTING_AUDIT_ACTIONS.scheduleDispatched,
        entityType: 'ReportingSchedule',
        entityId: schedule.id,
        details: {
          reportKey: schedule.reportKey,
          format: schedule.format,
          outcome: 'FAILED',
          message,
        },
      });
      results.push({ id: schedule.id, status: 'FAILED', message });
    }
  }
  return { processed: results.length, results };
}
