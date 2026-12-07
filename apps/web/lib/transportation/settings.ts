import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { TRANSPORTATION_AUDIT_ACTIONS, TRANSPORTATION_PERMISSIONS } from './constants';
import type { transportationSettingsSchema } from './schemas';
import type { z } from 'zod';
import {
  accessibleBranchIds,
  parseCsvNumbers,
  recordTransportationAudit,
  requireBranch,
  transportationError,
} from './shared';

type SettingsInput = z.infer<typeof transportationSettingsSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.settingsManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation settings');
  }
}

export async function listTransportationSettings(context: AuthContext, branchId?: string) {
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.transportationSetting.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
      include: { branch: true, academicYear: true },
      orderBy: [{ branchId: 'asc' }, { academicYearId: 'asc' }],
    }),
  );
}

export async function getTransportationSettings(
  context: AuthContext,
  branchId: string,
  academicYearId: string,
) {
  await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.transportationSetting.findFirst({
      where: { organizationId: context.user.organizationId, branchId, academicYearId },
      include: { branch: true, academicYear: true },
    }),
  );
}

export async function saveTransportationSettings(context: AuthContext, input: SettingsInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year)
    throw transportationError(404, 'academic_year_not_found', 'Academic year was not found');
  if (input.isEnabled && !input.morningEnabled && !input.afternoonEnabled) {
    throw transportationError(
      400,
      'service_period_required',
      'At least one transportation period must be enabled',
    );
  }
  const days = parseCsvNumbers(input.serviceDays);
  if (days.length === 0) {
    throw transportationError(400, 'service_days_required', 'At least one service day is required');
  }
  if (input.morningEnabled && (!input.morningStart || !input.morningEnd)) {
    throw transportationError(
      400,
      'morning_period_required',
      'Morning start and end times are required',
    );
  }
  if (input.afternoonEnabled && (!input.afternoonStart || !input.afternoonEnd)) {
    throw transportationError(
      400,
      'afternoon_period_required',
      'Afternoon start and end times are required',
    );
  }

  const data = {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    academicYearId: input.academicYearId,
    isEnabled: input.isEnabled,
    serviceDays: days.join(','),
    morningEnabled: input.morningEnabled,
    afternoonEnabled: input.afternoonEnabled,
    morningStart: input.morningStart ?? null,
    morningEnd: input.morningEnd ?? null,
    afternoonStart: input.afternoonStart ?? null,
    afternoonEnd: input.afternoonEnd ?? null,
    maxPassengersPerVehicle: input.maxPassengersPerVehicle ?? null,
    allowStudentSubscriptions: input.allowStudentSubscriptions,
    requireActiveEnrollment: input.requireActiveEnrollment,
    requireApproval: input.requireApproval,
    allowRouteChanges: input.allowRouteChanges,
    allowAuthorizedExceptions: input.allowAuthorizedExceptions,
    cancellationNoticeDays: input.cancellationNoticeDays,
    suspensionMaxDays: input.suspensionMaxDays ?? null,
    requireTripReconciliation: input.requireTripReconciliation,
    chargeCurrencyCode: input.chargeCurrencyCode ?? null,
    notes: input.notes ?? null,
    updatedBy: context.user.id,
  };

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const saved = await tx.transportationSetting.upsert({
        where: {
          organizationId_branchId_academicYearId: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            academicYearId: input.academicYearId,
          },
        },
        create: { ...data, createdBy: context.user.id },
        update: data,
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: saved.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.settingsConfigured,
        entityType: 'transportation_setting',
        entityId: saved.id,
        details: { academicYearId: saved.academicYearId, isEnabled: saved.isEnabled },
      });
      return saved;
    }),
  );
}

export async function getTransportationDashboard(context: AuthContext, branchId?: string) {
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  const where = { organizationId: context.user.organizationId, branchId: { in: branchIds } };
  const today = new Date();
  const [
    settings,
    vehicles,
    activeRoutes,
    activeSubscriptions,
    todaysTrips,
    unresolvedTrips,
    openIncidents,
    pendingCharges,
  ] = await Promise.all([
    prisma.transportationSetting.count({ where: { ...where, isEnabled: true } }),
    prisma.transportationVehicle.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    }),
    prisma.transportationRoute.count({ where: { ...where, status: 'ACTIVE' } }),
    prisma.transportationSubscription.count({ where: { ...where, status: 'ACTIVE' } }),
    prisma.transportationTrip.count({
      where: {
        ...where,
        serviceDate: {
          gte: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())),
          lt: new Date(
            Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1),
          ),
        },
      },
    }),
    prisma.transportationTrip.count({
      where: { ...where, status: { in: ['PLANNED', 'READY', 'IN_PROGRESS', 'INTERRUPTED'] } },
    }),
    prisma.transportationIncident.count({
      where: { ...where, status: { in: ['OPEN', 'ESCALATED', 'UNDER_REVIEW'] } },
    }),
    prisma.transportationCharge.count({ where: { ...where, status: 'PENDING_APPROVAL' } }),
  ]);
  return {
    settings,
    vehicles: vehicles.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = row._count._all;
      return acc;
    }, {}),
    activeRoutes,
    activeSubscriptions,
    todaysTrips,
    unresolvedTrips,
    openIncidents,
    pendingCharges,
  };
}
