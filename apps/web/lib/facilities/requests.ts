import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { MAINTENANCE_PERMISSIONS, REQUEST_STATUSES, REQUEST_TRANSITIONS } from './constants';
import {
  accessibleBranchIds,
  assertEmployee,
  assertFacility,
  assertPermission,
  dateRangeFilter,
  getMaintenanceSetting,
  maintenanceError,
  nextFacilityNumber,
  pageParams,
  parseDate,
  recordMaintenanceEvent,
  requireBranch,
} from './shared';

const requestInclude = {
  facility: { select: { id: true, code: true, nameEn: true, nameAr: true, status: true } },
  component: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  fixedAsset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } },
  category: true,
  priority: true,
  requestedBy: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  workOrders: { select: { id: true, workOrderNumber: true, status: true } },
} satisfies Prisma.MaintenanceRequestInclude;

const ACTION_TARGET: Record<string, string> = {
  SUBMIT: 'SUBMITTED',
  REVIEW: 'UNDER_REVIEW',
  APPROVE: 'APPROVED',
  REJECT: 'REJECTED',
  CANCEL: 'CANCELLED',
  START: 'IN_PROGRESS',
  HOLD: 'ON_HOLD',
  RESUME: 'IN_PROGRESS',
  COMPLETE: 'COMPLETED',
  VERIFY: 'VERIFIED',
  CLOSE: 'CLOSED',
};

const ACTION_PERMISSIONS: Record<string, string> = {
  SUBMIT: MAINTENANCE_PERMISSIONS.requestCreate,
  REVIEW: MAINTENANCE_PERMISSIONS.requestReview,
  APPROVE: MAINTENANCE_PERMISSIONS.requestApprove,
  REJECT: MAINTENANCE_PERMISSIONS.requestApprove,
  CANCEL: MAINTENANCE_PERMISSIONS.requestCreate,
  START: MAINTENANCE_PERMISSIONS.workOrderManage,
  HOLD: MAINTENANCE_PERMISSIONS.workOrderManage,
  RESUME: MAINTENANCE_PERMISSIONS.workOrderManage,
  COMPLETE: MAINTENANCE_PERMISSIONS.workOrderComplete,
  VERIFY: MAINTENANCE_PERMISSIONS.workOrderVerify,
  CLOSE: MAINTENANCE_PERMISSIONS.workOrderClose,
};

export async function listMaintenanceRequests(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    priorityId?: string;
    facilityId?: string;
    from?: string;
    to?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.requestView);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.MaintenanceRequestWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
    ...(query.priorityId ? { priorityId: query.priorityId } : {}),
    ...(query.facilityId ? { facilityId: query.facilityId } : {}),
    ...(dateRangeFilter(query.from, query.to)
      ? { requestDate: dateRangeFilter(query.from, query.to) }
      : {}),
    ...(query.search
      ? {
          OR: [
            { requestNumber: { contains: query.search } },
            { description: { contains: query.search } },
            { location: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [requests, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.maintenanceRequest.findMany({
        where,
        include: requestInclude,
        orderBy: [{ requestDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.maintenanceRequest.count({ where })),
  ]);
  return { requests, total };
}

export async function getMaintenanceRequest(context: AuthContext, requestId: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.requestView);
  const request = await withSqliteRetry(() =>
    prisma.maintenanceRequest.findFirst({
      where: { id: requestId, organizationId: context.user.organizationId },
      include: {
        ...requestInclude,
        history: { orderBy: { createdAt: 'desc' } },
        workOrders: true,
      },
    }),
  );
  if (!request)
    throw maintenanceError(404, 'request_not_found', 'Maintenance request was not found');
  await requireBranch(context, request.branchId);
  return request;
}

export async function createMaintenanceRequest(
  context: AuthContext,
  input: {
    branchId: string;
    facilityId: string;
    componentId?: string | null;
    fixedAssetId?: string | null;
    requestedByEmployeeId?: string | null;
    requestDate?: string | null;
    categoryId: string;
    description: string;
    location?: string | null;
    priorityId: string;
    operationalImpact?: string | null;
    safetyRisk?: boolean;
    preferredServiceDate?: string | null;
    submit?: boolean;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.requestCreate);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  await assertFacility(context, input.branchId, input.facilityId);
  let employeeId = input.requestedByEmployeeId ?? null;
  if (!hasPermission(context, MAINTENANCE_PERMISSIONS.requestReview)) {
    const self = await withSqliteRetry(() =>
      prisma.hrEmployee.findFirst({
        where: {
          organizationId,
          branchId: input.branchId,
          userId: context.user.id,
          isActive: true,
        },
        select: { id: true },
      }),
    );
    if (!self) {
      throw maintenanceError(
        403,
        'employee_profile_required',
        'An active employee record is required to submit a maintenance request',
      );
    }
    employeeId = self.id;
  }
  if (!employeeId) {
    throw maintenanceError(400, 'employee_required', 'A requesting employee is required');
  }
  await assertEmployee(context, input.branchId, employeeId);
  if (input.componentId) {
    const component = await withSqliteRetry(() =>
      prisma.facilityComponent.findFirst({
        where: {
          id: input.componentId ?? undefined,
          organizationId,
          branchId: input.branchId,
          facilityId: input.facilityId,
        },
      }),
    );
    if (!component) throw maintenanceError(404, 'component_not_found', 'Component was not found');
  }
  if (input.fixedAssetId) {
    const asset = await withSqliteRetry(() =>
      prisma.fixedAsset.findFirst({
        where: { id: input.fixedAssetId ?? undefined, organizationId, branchId: input.branchId },
      }),
    );
    if (!asset) throw maintenanceError(404, 'asset_not_found', 'Fixed asset was not found');
  }
  const [category, priority, setting] = await Promise.all([
    withSqliteRetry(() =>
      prisma.maintenanceCategory.findFirst({
        where: { id: input.categoryId ?? undefined, organizationId, isActive: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenancePriority.findFirst({
        where: { id: input.priorityId ?? undefined, organizationId, isActive: true },
      }),
    ),
    getMaintenanceSetting(context, input.branchId),
  ]);
  if (!category)
    throw maintenanceError(404, 'category_not_found', 'Maintenance category was not found');
  if (!priority)
    throw maintenanceError(404, 'priority_not_found', 'Maintenance priority was not found');
  const status = input.submit ? 'SUBMITTED' : 'DRAFT';
  const request = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const requestNumber = await nextFacilityNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'request',
        prefix: setting.requestPrefix,
      });
      const created = await tx.maintenanceRequest.create({
        data: {
          organizationId,
          branchId: input.branchId,
          requestNumber,
          facilityId: input.facilityId,
          componentId: input.componentId ?? null,
          fixedAssetId: input.fixedAssetId ?? null,
          requestedByEmployeeId: employeeId,
          requestDate: input.requestDate ? parseDate(input.requestDate) : new Date(),
          categoryId: category.id,
          description: input.description,
          location: input.location ?? null,
          priorityId: priority.id,
          operationalImpact: input.operationalImpact ?? null,
          safetyRisk: input.safetyRisk ?? category.isSafetyCritical,
          preferredServiceDate: input.preferredServiceDate
            ? parseDate(input.preferredServiceDate)
            : null,
          status,
          submittedAt: input.submit ? new Date() : null,
          createdBy: context.user.id,
          updatedBy: context.user.id,
        },
        include: requestInclude,
      });
      await tx.maintenanceRequestHistory.create({
        data: {
          organizationId,
          branchId: input.branchId,
          requestId: created.id,
          fromStatus: null,
          toStatus: status,
          action: input.submit ? 'SUBMIT' : 'CREATE',
          actorId: context.user.id,
        },
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: input.branchId,
        entityType: 'maintenance_request',
        entityId: created.id,
        action: 'maintenance.request.created',
        toStatus: status,
        details: { requestNumber, facilityId: input.facilityId },
      });
      return created;
    }),
  );
  return request;
}

export async function updateMaintenanceRequest(
  context: AuthContext,
  requestId: string,
  input: {
    description?: string;
    location?: string | null;
    priorityId?: string;
    operationalImpact?: string | null;
    safetyRisk?: boolean;
    preferredServiceDate?: string | null;
  },
) {
  const existing = await withSqliteRetry(() =>
    prisma.maintenanceRequest.findFirst({
      where: { id: requestId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing)
    throw maintenanceError(404, 'request_not_found', 'Maintenance request was not found');
  await requireBranch(context, existing.branchId);
  if (existing.createdBy !== context.user.id) {
    assertPermission(context, MAINTENANCE_PERMISSIONS.requestReview);
  }
  if (existing.status !== 'DRAFT') {
    throw maintenanceError(409, 'invalid_status', 'Only draft requests can be edited');
  }
  return withSqliteRetry(() =>
    prisma.maintenanceRequest.update({
      where: { id: existing.id },
      data: {
        description: input.description,
        location: input.location,
        priorityId: input.priorityId,
        operationalImpact: input.operationalImpact,
        safetyRisk: input.safetyRisk,
        preferredServiceDate: input.preferredServiceDate
          ? parseDate(input.preferredServiceDate)
          : undefined,
        updatedBy: context.user.id,
      },
      include: requestInclude,
    }),
  );
}

export async function transitionMaintenanceRequest(
  context: AuthContext,
  requestId: string,
  input: { action: string; reason?: string | null },
) {
  const target = ACTION_TARGET[input.action];
  if (!target || !REQUEST_STATUSES.includes(target as (typeof REQUEST_STATUSES)[number])) {
    throw maintenanceError(400, 'invalid_action', 'Maintenance request action is not valid');
  }
  const permission = ACTION_PERMISSIONS[input.action];
  if (!permission)
    throw maintenanceError(400, 'invalid_action', 'Maintenance request action is not valid');
  assertPermission(context, permission);
  const request = await withSqliteRetry(() =>
    prisma.maintenanceRequest.findFirst({
      where: { id: requestId, organizationId: context.user.organizationId },
    }),
  );
  if (!request)
    throw maintenanceError(404, 'request_not_found', 'Maintenance request was not found');
  await requireBranch(context, request.branchId);
  const allowed = REQUEST_TRANSITIONS[request.status] ?? [];
  if (!allowed.includes(target)) {
    throw maintenanceError(409, 'invalid_transition', 'Invalid maintenance request transition');
  }
  if (['REJECT', 'HOLD', 'CANCEL'].includes(input.action) && !input.reason?.trim()) {
    throw maintenanceError(400, 'reason_required', 'A reason is required for this action');
  }
  if (input.action === 'APPROVE') {
    const setting = await getMaintenanceSetting(context, request.branchId);
    if (
      setting.requireSeparateApprover &&
      !setting.allowSelfApproval &&
      request.createdBy === context.user.id
    ) {
      throw maintenanceError(403, 'separation_of_duties', 'You cannot approve your own request');
    }
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const update = await tx.maintenanceRequest.updateMany({
        where: { id: request.id, status: request.status },
        data: {
          status: target,
          submittedAt: input.action === 'SUBMIT' ? new Date() : request.submittedAt,
          reviewedBy: input.action === 'REVIEW' ? context.user.id : request.reviewedBy,
          reviewedAt: input.action === 'REVIEW' ? new Date() : request.reviewedAt,
          approvedBy: input.action === 'APPROVE' ? context.user.id : request.approvedBy,
          approvedAt: input.action === 'APPROVE' ? new Date() : request.approvedAt,
          rejectionReason:
            input.action === 'REJECT' ? (input.reason ?? null) : request.rejectionReason,
          updatedBy: context.user.id,
        },
      });
      if (update.count !== 1) {
        throw maintenanceError(
          409,
          'concurrent_update',
          'The request changed; reload and try again',
        );
      }
      await tx.maintenanceRequestHistory.create({
        data: {
          organizationId: request.organizationId,
          branchId: request.branchId,
          requestId: request.id,
          fromStatus: request.status,
          toStatus: target,
          action: input.action,
          reason: input.reason ?? null,
          actorId: context.user.id,
        },
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: request.branchId,
        entityType: 'maintenance_request',
        entityId: request.id,
        action: `maintenance.request.${input.action.toLowerCase()}`,
        fromStatus: request.status,
        toStatus: target,
        reason: input.reason ?? null,
      });
      return tx.maintenanceRequest.findUniqueOrThrow({
        where: { id: request.id },
        include: requestInclude,
      });
    }),
  );
}
