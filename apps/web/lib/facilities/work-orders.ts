import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { notifyEmployeeWorkflow } from '../communications/workflow';
import { createStockIssue } from '../procurement/stock';
import { MAINTENANCE_PERMISSIONS, WORK_ORDER_STATUSES, WORK_ORDER_TRANSITIONS } from './constants';
import {
  accessibleBranchIds,
  assertEmployee,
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

const workOrderInclude = {
  facility: { select: { id: true, code: true, nameEn: true, nameAr: true, status: true } },
  component: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  fixedAsset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } },
  request: { select: { id: true, requestNumber: true, status: true } },
  category: true,
  priority: true,
  team: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  assignedEmployee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  materials: {
    include: {
      item: { select: { id: true, code: true, nameEn: true, nameAr: true } },
      stockIssue: { select: { id: true, issueNumber: true, status: true } },
    },
  },
  costs: { orderBy: { createdAt: 'desc' } },
  contractorServices: {
    include: { supplier: { select: { id: true, code: true, nameEn: true, nameAr: true } } },
    orderBy: { serviceDate: 'desc' },
  },
  inspections: {
    orderBy: { inspectionDate: 'desc' },
    include: { items: true },
  },
} satisfies Prisma.WorkOrderInclude;

const ACTION_TARGET: Record<string, string> = {
  APPROVE: 'APPROVED',
  ASSIGN: 'ASSIGNED',
  SCHEDULE: 'SCHEDULED',
  START: 'IN_PROGRESS',
  WAIT_PARTS: 'WAITING_FOR_PARTS',
  WAIT_SUPPLIER: 'WAITING_FOR_SUPPLIER',
  HOLD: 'ON_HOLD',
  RESUME: 'IN_PROGRESS',
  COMPLETE: 'COMPLETED',
  VERIFY: 'VERIFIED',
  CLOSE: 'CLOSED',
  CANCEL: 'CANCELLED',
};

const ACTION_PERMISSIONS: Record<string, string> = {
  APPROVE: MAINTENANCE_PERMISSIONS.workOrderManage,
  ASSIGN: MAINTENANCE_PERMISSIONS.workOrderAssign,
  SCHEDULE: MAINTENANCE_PERMISSIONS.workOrderManage,
  START: MAINTENANCE_PERMISSIONS.workOrderManage,
  WAIT_PARTS: MAINTENANCE_PERMISSIONS.workOrderManage,
  WAIT_SUPPLIER: MAINTENANCE_PERMISSIONS.workOrderManage,
  HOLD: MAINTENANCE_PERMISSIONS.workOrderManage,
  RESUME: MAINTENANCE_PERMISSIONS.workOrderManage,
  COMPLETE: MAINTENANCE_PERMISSIONS.workOrderComplete,
  VERIFY: MAINTENANCE_PERMISSIONS.workOrderVerify,
  CLOSE: MAINTENANCE_PERMISSIONS.workOrderClose,
  CANCEL: MAINTENANCE_PERMISSIONS.workOrderManage,
};

export async function listWorkOrders(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    priorityId?: string;
    facilityId?: string;
    assetId?: string;
    assignedEmployeeId?: string;
    from?: string;
    to?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.workOrderView);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.WorkOrderWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
    ...(query.priorityId ? { priorityId: query.priorityId } : {}),
    ...(query.facilityId ? { facilityId: query.facilityId } : {}),
    ...(query.assetId ? { fixedAssetId: query.assetId } : {}),
    ...(query.assignedEmployeeId ? { assignedEmployeeId: query.assignedEmployeeId } : {}),
    ...(dateRangeFilter(query.from, query.to)
      ? { createdAt: dateRangeFilter(query.from, query.to) }
      : {}),
    ...(query.search
      ? {
          OR: [
            { workOrderNumber: { contains: query.search } },
            { title: { contains: query.search } },
            { description: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [workOrders, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.workOrder.findMany({
        where,
        include: workOrderInclude,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.workOrder.count({ where })),
  ]);
  return { workOrders, total };
}

export async function getWorkOrder(context: AuthContext, workOrderId: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.workOrderView);
  const workOrder = await withSqliteRetry(() =>
    prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId: context.user.organizationId },
      include: {
        ...workOrderInclude,
        history: { orderBy: { createdAt: 'desc' } },
        documents: {
          include: { attachment: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    }),
  );
  if (!workOrder) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
  await requireBranch(context, workOrder.branchId);
  return workOrder;
}

export async function createWorkOrderFromRequest(
  context: AuthContext,
  requestId: string,
  input: {
    approve?: boolean;
    teamId?: string | null;
    assignedEmployeeId?: string | null;
    plannedStart?: string | null;
    targetCompletion?: string | null;
    instructions?: string | null;
    estimatedCostMinor?: number;
  } = {},
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.workOrderManage);
  const request = await withSqliteRetry(() =>
    prisma.maintenanceRequest.findFirst({
      where: { id: requestId, organizationId: context.user.organizationId },
      include: { category: true },
    }),
  );
  if (!request)
    throw maintenanceError(404, 'request_not_found', 'Maintenance request was not found');
  await requireBranch(context, request.branchId);
  if (request.status !== 'APPROVED') {
    throw maintenanceError(
      409,
      'request_not_approved',
      'Only approved requests can become work orders',
    );
  }
  const existing = await withSqliteRetry(() =>
    prisma.workOrder.findFirst({
      where: {
        organizationId: context.user.organizationId,
        requestId: request.id,
        status: { not: 'CANCELLED' },
      },
      select: { id: true },
    }),
  );
  if (existing) {
    throw maintenanceError(
      409,
      'work_order_exists',
      'A work order already exists for this request',
    );
  }
  if (input.teamId) {
    const team = await withSqliteRetry(() =>
      prisma.maintenanceTeam.findFirst({
        where: {
          id: input.teamId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: request.branchId,
          isActive: true,
        },
      }),
    );
    if (!team) throw maintenanceError(404, 'team_not_found', 'Maintenance team was not found');
  }
  await assertEmployee(context, request.branchId, input.assignedEmployeeId);
  const setting = await getMaintenanceSetting(context, request.branchId);
  const workOrder = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const claimed = await tx.maintenanceRequest.updateMany({
        where: { id: request.id, status: 'APPROVED' },
        data: { status: 'ASSIGNED', updatedBy: context.user.id },
      });
      if (claimed.count !== 1) {
        throw maintenanceError(
          409,
          'concurrent_update',
          'The request changed; reload and try again',
        );
      }
      const workOrderNumber = await nextFacilityNumber(tx, {
        organizationId: request.organizationId,
        branchId: request.branchId,
        key: 'work_order',
        prefix: setting.workOrderPrefix,
      });
      const created = await tx.workOrder.create({
        data: {
          organizationId: request.organizationId,
          branchId: request.branchId,
          workOrderNumber,
          requestId: request.id,
          facilityId: request.facilityId,
          componentId: request.componentId,
          fixedAssetId: request.fixedAssetId,
          categoryId: request.categoryId,
          priorityId: request.priorityId,
          title: request.description.slice(0, 160),
          description: request.description,
          teamId: input.teamId ?? null,
          assignedEmployeeId: input.assignedEmployeeId ?? null,
          status: input.approve ? 'APPROVED' : 'DRAFT',
          safetyCritical: request.safetyRisk || request.category.isSafetyCritical,
          plannedStart: input.plannedStart ? parseDate(input.plannedStart) : null,
          targetCompletion: input.targetCompletion ? parseDate(input.targetCompletion) : null,
          instructions: input.instructions ?? null,
          estimatedCostMinor: input.estimatedCostMinor ?? 0,
          currencyCode: setting.currencyCode,
          createdBy: context.user.id,
          updatedBy: context.user.id,
        },
        include: workOrderInclude,
      });
      await tx.workOrderHistory.create({
        data: {
          organizationId: request.organizationId,
          branchId: request.branchId,
          workOrderId: created.id,
          fromStatus: null,
          toStatus: created.status,
          action: 'CREATE',
          reason: `Created from request ${request.requestNumber}`,
          actorId: context.user.id,
        },
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: request.branchId,
        entityType: 'work_order',
        entityId: created.id,
        action: 'maintenance.work_order.created',
        toStatus: created.status,
        details: { requestId: request.id, safetyCritical: created.safetyCritical },
      });
      return created;
    }),
  );
  return workOrder;
}

export async function transitionWorkOrder(
  context: AuthContext,
  workOrderId: string,
  input: {
    action: string;
    reason?: string | null;
    teamId?: string | null;
    assignedEmployeeId?: string | null;
    plannedStart?: string | null;
    targetCompletion?: string | null;
    completionNotes?: string | null;
    inspectionResult?: string | null;
  },
) {
  if (input.action === 'REOPEN') {
    assertPermission(context, MAINTENANCE_PERMISSIONS.workOrderReopen);
    if (!input.reason?.trim())
      throw maintenanceError(400, 'reason_required', 'A reason is required');
    const order = await withSqliteRetry(() =>
      prisma.workOrder.findFirst({
        where: { id: workOrderId, organizationId: context.user.organizationId },
      }),
    );
    if (!order) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
    await requireBranch(context, order.branchId);
    if (order.status !== 'CLOSED') {
      throw maintenanceError(409, 'invalid_transition', 'Only closed work orders can be reopened');
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.workOrder.update({
          where: { id: order.id },
          data: {
            status: 'IN_PROGRESS',
            reopenedCount: { increment: 1 },
            closedAt: null,
            closedBy: null,
            verifiedAt: null,
            verifiedBy: null,
            updatedBy: context.user.id,
          },
          include: workOrderInclude,
        });
        await tx.workOrderHistory.create({
          data: {
            organizationId: order.organizationId,
            branchId: order.branchId,
            workOrderId: order.id,
            fromStatus: 'CLOSED',
            toStatus: 'IN_PROGRESS',
            action: 'REOPEN',
            reason: input.reason,
            actorId: context.user.id,
          },
        });
        await recordMaintenanceEvent(tx, {
          context,
          branchId: order.branchId,
          entityType: 'work_order',
          entityId: order.id,
          action: 'maintenance.work_order.reopened',
          fromStatus: 'CLOSED',
          toStatus: 'IN_PROGRESS',
          reason: input.reason,
        });
        return updated;
      }),
    );
  }

  const target = ACTION_TARGET[input.action];
  if (!target || !WORK_ORDER_STATUSES.includes(target as (typeof WORK_ORDER_STATUSES)[number])) {
    throw maintenanceError(400, 'invalid_action', 'Work order action is not valid');
  }
  const permission = ACTION_PERMISSIONS[input.action];
  if (!permission) throw maintenanceError(400, 'invalid_action', 'Work order action is not valid');
  assertPermission(context, permission);
  const order = await withSqliteRetry(() =>
    prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId: context.user.organizationId },
    }),
  );
  if (!order) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
  await requireBranch(context, order.branchId);
  if (order.status === 'CLOSED') {
    throw maintenanceError(409, 'work_order_closed', 'Closed work orders can only be reopened');
  }
  const allowed = WORK_ORDER_TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(target)) {
    throw maintenanceError(409, 'invalid_transition', 'Invalid work order transition');
  }
  if (['CANCEL', 'HOLD'].includes(input.action) && !input.reason?.trim()) {
    throw maintenanceError(400, 'reason_required', 'A reason is required for this action');
  }
  if (input.action === 'ASSIGN') {
    if (!input.teamId && !input.assignedEmployeeId) {
      throw maintenanceError(400, 'assignee_required', 'A technician or team is required');
    }
    await assertEmployee(context, order.branchId, input.assignedEmployeeId);
    if (input.teamId) {
      const team = await withSqliteRetry(() =>
        prisma.maintenanceTeam.findFirst({
          where: {
            id: input.teamId ?? undefined,
            organizationId: context.user.organizationId,
            branchId: order.branchId,
            isActive: true,
          },
        }),
      );
      if (!team) throw maintenanceError(404, 'team_not_found', 'Maintenance team was not found');
    }
  }
  if (input.action === 'COMPLETE' && !input.completionNotes?.trim()) {
    throw maintenanceError(400, 'completion_notes_required', 'Completion notes are required');
  }
  if (input.action === 'VERIFY') {
    const setting = await getMaintenanceSetting(context, order.branchId);
    if (order.safetyCritical && setting.safetyVerificationRequired) {
      const passed = await withSqliteRetry(() =>
        prisma.maintenanceInspection.findFirst({
          where: {
            organizationId: context.user.organizationId,
            workOrderId: order.id,
            status: 'COMPLETED',
            overallResult: 'PASS',
          },
          select: { id: true },
        }),
      );
      if (!passed) {
        throw maintenanceError(
          409,
          'inspection_required',
          'A passed inspection is required before verifying safety-critical work',
        );
      }
    }
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const data: Prisma.WorkOrderUncheckedUpdateManyInput = {
        status: target,
        updatedBy: context.user.id,
      };
      if (input.action === 'ASSIGN') {
        data.teamId = input.teamId ?? null;
        data.assignedEmployeeId = input.assignedEmployeeId ?? null;
      }
      if (input.action === 'SCHEDULE') {
        data.plannedStart = input.plannedStart ? parseDate(input.plannedStart) : order.plannedStart;
        data.targetCompletion = input.targetCompletion
          ? parseDate(input.targetCompletion)
          : order.targetCompletion;
      }
      if (input.action === 'START') data.actualStart = new Date();
      if (input.action === 'COMPLETE') {
        data.actualCompletion = new Date();
        data.completionNotes = input.completionNotes ?? null;
        data.inspectionResult = input.inspectionResult ?? null;
      }
      if (input.action === 'VERIFY') {
        data.verifiedBy = context.user.id;
        data.verifiedAt = new Date();
      }
      if (input.action === 'CLOSE') {
        data.closedBy = context.user.id;
        data.closedAt = new Date();
      }
      if (input.action === 'CANCEL') data.cancelledReason = input.reason ?? null;
      const updatedMany = await tx.workOrder.updateMany({
        where: { id: order.id, status: order.status },
        data,
      });
      if (updatedMany.count !== 1) {
        throw maintenanceError(
          409,
          'concurrent_update',
          'The work order changed; reload and try again',
        );
      }
      const linkedRequestStatus =
        input.action === 'COMPLETE'
          ? 'COMPLETED'
          : input.action === 'VERIFY'
            ? 'VERIFIED'
            : input.action === 'CLOSE'
              ? 'CLOSED'
              : null;
      if (order.requestId && linkedRequestStatus) {
        await tx.maintenanceRequest.updateMany({
          where: { id: order.requestId },
          data: { status: linkedRequestStatus, updatedBy: context.user.id },
        });
        await tx.maintenanceRequestHistory.create({
          data: {
            organizationId: order.organizationId,
            branchId: order.branchId,
            requestId: order.requestId,
            fromStatus: 'ASSIGNED',
            toStatus: linkedRequestStatus,
            action: input.action,
            reason: input.reason ?? null,
            actorId: context.user.id,
          },
        });
      }
      await tx.workOrderHistory.create({
        data: {
          organizationId: order.organizationId,
          branchId: order.branchId,
          workOrderId: order.id,
          fromStatus: order.status,
          toStatus: target,
          action: input.action,
          reason: input.reason ?? null,
          actorId: context.user.id,
        },
      });
      if (input.action === 'ASSIGN' && input.assignedEmployeeId) {
        await notifyEmployeeWorkflow(tx, {
          organizationId: context.user.organizationId,
          branchId: order.branchId,
          employeeId: input.assignedEmployeeId,
          category: 'MAINTENANCE',
          priority: order.safetyCritical ? 'URGENT' : 'HIGH',
          titleEn: 'Work order assigned',
          titleAr: 'تم إسناد أمر عمل',
          bodyEn: `Work order ${order.workOrderNumber} was assigned to you.`,
          bodyAr: `تم إسناد أمر العمل ${order.workOrderNumber} إليك.`,
          entityType: 'WorkOrder',
          entityId: order.id,
          actionUrl: '/admin/maintenance',
          dedupeKey: `maintenance-work-order-assigned:${order.id}:${context.user.id}:${target}`,
        });
      }
      await recordMaintenanceEvent(tx, {
        context,
        branchId: order.branchId,
        entityType: 'work_order',
        entityId: order.id,
        action: `maintenance.work_order.${input.action.toLowerCase()}`,
        fromStatus: order.status,
        toStatus: target,
        reason: input.reason ?? null,
      });
      return tx.workOrder.findUniqueOrThrow({ where: { id: order.id }, include: workOrderInclude });
    }),
  );
}

export async function requestWorkOrderMaterials(
  context: AuthContext,
  workOrderId: string,
  input: { warehouseId: string; lines: Array<{ itemId: string; requestedQuantity: number }> },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.materialsRequest);
  const order = await withSqliteRetry(() =>
    prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId: context.user.organizationId },
    }),
  );
  if (!order) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
  await requireBranch(context, order.branchId);
  if (['CLOSED', 'CANCELLED'].includes(order.status)) {
    throw maintenanceError(
      409,
      'work_order_closed',
      'Materials cannot be requested for this work order',
    );
  }
  if (input.lines.length === 0) {
    throw maintenanceError(400, 'lines_required', 'At least one material line is required');
  }
  const existing = await withSqliteRetry(() =>
    prisma.workOrderMaterial.findFirst({
      where: {
        organizationId: context.user.organizationId,
        workOrderId: order.id,
        stockIssueId: { not: null },
      },
      select: { id: true },
    }),
  );
  if (existing) {
    throw maintenanceError(
      409,
      'materials_already_requested',
      'An inventory issue already exists for this work order',
    );
  }
  const items = await withSqliteRetry(() =>
    prisma.inventoryItem.findMany({
      where: {
        organizationId: context.user.organizationId,
        id: { in: input.lines.map((line) => line.itemId) },
        isActive: true,
      },
      select: { id: true, defaultUnitCostMinor: true },
    }),
  );
  const itemMap = new Map(items.map((item) => [item.id, item]));
  for (const line of input.lines) {
    if (!itemMap.has(line.itemId)) {
      throw maintenanceError(404, 'item_not_found', 'Inventory item was not found');
    }
  }
  let requestingEmployeeId = order.assignedEmployeeId;
  if (!requestingEmployeeId) {
    const requester = await withSqliteRetry(() =>
      prisma.hrEmployee.findFirst({
        where: {
          organizationId: context.user.organizationId,
          branchId: order.branchId,
          userId: order.createdBy,
          isActive: true,
        },
        select: { id: true },
      }),
    );
    requestingEmployeeId = requester?.id ?? null;
  }
  if (!requestingEmployeeId) {
    throw maintenanceError(
      409,
      'employee_required',
      'Assign the work order or link the creator to an employee before requesting materials',
    );
  }
  const issue = await createStockIssue(context, {
    branchId: order.branchId,
    warehouseId: input.warehouseId,
    requestingEmployeeId,
    receivingEmployeeId: order.assignedEmployeeId ?? requestingEmployeeId,
    purpose: `Work order ${order.workOrderNumber}`,
    lines: input.lines.map((line) => ({
      itemId: line.itemId,
      requestedQuantity: line.requestedQuantity,
    })),
  });
  await withSqliteRetry(() =>
    prisma.workOrderMaterial.createMany({
      data: input.lines.map((line) => ({
        organizationId: context.user.organizationId,
        branchId: order.branchId,
        workOrderId: order.id,
        itemId: line.itemId,
        requestedQuantity: line.requestedQuantity,
        unitCostMinor: itemMap.get(line.itemId)?.defaultUnitCostMinor ?? 0,
        currencyCode: order.currencyCode,
        stockIssueId: issue.id,
        status: 'REQUESTED',
        createdBy: context.user.id,
      })),
    }),
  );
  return getWorkOrder(context, order.id);
}

export async function syncWorkOrderMaterials(context: AuthContext, workOrderId: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.workOrderManage);
  const materials = await withSqliteRetry(() =>
    prisma.workOrderMaterial.findMany({
      where: {
        organizationId: context.user.organizationId,
        workOrderId,
        stockIssueId: { not: null },
      },
      include: { stockIssue: { include: { lines: true } } },
    }),
  );
  for (const material of materials) {
    const line = material.stockIssue?.lines.find((row) => row.itemId === material.itemId);
    if (!line) continue;
    const issued = line.issuedQuantity;
    await withSqliteRetry(() =>
      prisma.workOrderMaterial.update({
        where: { id: material.id },
        data: {
          issuedQuantity: issued,
          status:
            issued <= 0
              ? 'REQUESTED'
              : issued < material.requestedQuantity
                ? 'PARTIALLY_ISSUED'
                : 'ISSUED',
          updatedBy: context.user.id,
        },
      }),
    );
  }
  return getWorkOrder(context, workOrderId);
}

export async function recordMaintenanceCost(
  context: AuthContext,
  workOrderId: string,
  input: {
    costType: string;
    status: string;
    amountMinor: number;
    currencyCode: string;
    supplierId?: string | null;
    reference?: string | null;
    notes?: string | null;
    incurredDate?: string | null;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.costManage);
  if (!Number.isInteger(input.amountMinor) || input.amountMinor < 0) {
    throw maintenanceError(400, 'invalid_amount', 'A valid amount is required');
  }
  const order = await withSqliteRetry(() =>
    prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId: context.user.organizationId },
    }),
  );
  if (!order) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
  await requireBranch(context, order.branchId);
  const enabledCurrency = await withSqliteRetry(() =>
    prisma.organizationCurrency.findFirst({
      where: {
        organizationId: context.user.organizationId,
        currencyCode: input.currencyCode,
        isEnabled: true,
      },
      select: { currencyCode: true },
    }),
  );
  if (!enabledCurrency) {
    throw maintenanceError(400, 'currency_not_enabled', 'Currency is not enabled');
  }
  if (input.supplierId) {
    const supplier = await withSqliteRetry(() =>
      prisma.supplier.findFirst({
        where: {
          id: input.supplierId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: order.branchId,
        },
      }),
    );
    if (!supplier) throw maintenanceError(404, 'supplier_not_found', 'Supplier was not found');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const cost = await tx.maintenanceCost.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: order.branchId,
          workOrderId: order.id,
          costType: input.costType,
          status: input.status,
          amountMinor: input.amountMinor,
          currencyCode: input.currencyCode,
          supplierId: input.supplierId ?? null,
          reference: input.reference ?? null,
          notes: input.notes ?? null,
          incurredDate: input.incurredDate ? parseDate(input.incurredDate) : null,
          recordedBy: context.user.id,
        },
      });
      const [estimated, actual] = await Promise.all([
        tx.maintenanceCost.aggregate({
          where: {
            workOrderId: order.id,
            status: { in: ['ESTIMATED', 'APPROVED'] },
          },
          _sum: { amountMinor: true },
        }),
        tx.maintenanceCost.aggregate({
          where: {
            workOrderId: order.id,
            status: { in: ['INCURRED', 'INVOICED', 'PAID'] },
          },
          _sum: { amountMinor: true },
        }),
      ]);
      await tx.workOrder.update({
        where: { id: order.id },
        data: {
          estimatedCostMinor: estimated._sum.amountMinor ?? 0,
          actualCostMinor: actual._sum.amountMinor ?? 0,
          updatedBy: context.user.id,
        },
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: order.branchId,
        entityType: 'maintenance_cost',
        entityId: cost.id,
        action: 'maintenance.cost.recorded',
        details: {
          workOrderId: order.id,
          costType: input.costType,
          status: input.status,
          amountMinor: input.amountMinor,
        },
      });
      return cost;
    }),
  );
}

export async function getWorkOrderCosts(context: AuthContext, workOrderId: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.costView);
  const order = await withSqliteRetry(() =>
    prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId: context.user.organizationId },
    }),
  );
  if (!order) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
  await requireBranch(context, order.branchId);
  return withSqliteRetry(() =>
    prisma.maintenanceCost.findMany({
      where: { workOrderId: order.id },
      include: { supplier: { select: { id: true, code: true, nameEn: true, nameAr: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  );
}

export async function createContractorService(
  context: AuthContext,
  workOrderId: string,
  input: {
    supplierId: string;
    contractId?: string | null;
    serviceType: string;
    serviceDate: string;
    quotationMinor?: number | null;
    actualCostMinor?: number | null;
    currencyCode?: string | null;
    warrantyUntil?: string | null;
    evidenceAttachmentId?: string | null;
    notes?: string | null;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.contractorManage);
  const order = await withSqliteRetry(() =>
    prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId: context.user.organizationId },
    }),
  );
  if (!order) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
  await requireBranch(context, order.branchId);
  const supplier = await withSqliteRetry(() =>
    prisma.supplier.findFirst({
      where: {
        id: input.supplierId ?? undefined,
        organizationId: context.user.organizationId,
        branchId: order.branchId,
        isActive: true,
      },
    }),
  );
  if (!supplier) throw maintenanceError(404, 'supplier_not_found', 'Supplier was not found');
  if (input.contractId) {
    const contract = await withSqliteRetry(() =>
      prisma.maintenanceContract.findFirst({
        where: {
          id: input.contractId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: order.branchId,
          supplierId: supplier.id,
        },
      }),
    );
    if (!contract)
      throw maintenanceError(404, 'contract_not_found', 'Maintenance contract was not found');
  }
  if (input.evidenceAttachmentId) {
    const attachment = await withSqliteRetry(() =>
      prisma.attachment.findFirst({
        where: {
          id: input.evidenceAttachmentId ?? undefined,
          organizationId: context.user.organizationId,
        },
      }),
    );
    if (!attachment || (attachment.branchId && attachment.branchId !== order.branchId)) {
      throw maintenanceError(404, 'attachment_not_found', 'Evidence attachment was not found');
    }
  }
  const service = await withSqliteRetry(() =>
    prisma.contractorService.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: order.branchId,
        workOrderId: order.id,
        supplierId: supplier.id,
        contractId: input.contractId ?? null,
        serviceType: input.serviceType,
        serviceDate: parseDate(input.serviceDate),
        quotationMinor: input.quotationMinor ?? null,
        actualCostMinor: input.actualCostMinor ?? null,
        currencyCode: input.currencyCode ?? order.currencyCode,
        warrantyUntil: input.warrantyUntil ? parseDate(input.warrantyUntil) : null,
        evidenceAttachmentId: input.evidenceAttachmentId ?? null,
        reviewStatus: 'PENDING',
        reviewNotes: input.notes ?? null,
        createdBy: context.user.id,
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: order.branchId,
    entityType: 'contractor_service',
    entityId: service.id,
    action: 'maintenance.contractor_service.recorded',
    details: { workOrderId: order.id, supplierId: supplier.id },
  });
  return service;
}

export async function acceptContractorService(
  context: AuthContext,
  serviceId: string,
  input: { notes?: string | null; accepted?: boolean },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.contractorManage);
  const service = await withSqliteRetry(() =>
    prisma.contractorService.findFirst({
      where: { id: serviceId, organizationId: context.user.organizationId },
    }),
  );
  if (!service)
    throw maintenanceError(404, 'service_not_found', 'Contractor service was not found');
  await requireBranch(context, service.branchId);
  if (service.reviewStatus !== 'PENDING') {
    throw maintenanceError(409, 'invalid_transition', 'Contractor service is already reviewed');
  }
  const updated = await withSqliteRetry(() =>
    prisma.contractorService.update({
      where: { id: service.id },
      data: {
        reviewStatus: input.accepted === false ? 'REJECTED' : 'ACCEPTED',
        reviewNotes: input.notes ?? service.reviewNotes,
        acceptedBy: context.user.id,
        acceptedAt: new Date(),
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: service.branchId,
    entityType: 'contractor_service',
    entityId: service.id,
    action:
      input.accepted === false
        ? 'maintenance.contractor_service.rejected'
        : 'maintenance.contractor_service.accepted',
  });
  return updated;
}

export async function createMaintenanceContract(
  context: AuthContext,
  input: {
    branchId: string;
    supplierId: string;
    title: string;
    contractType: string;
    startDate: string;
    endDate: string;
    coverageDetails?: string | null;
    responseHours?: number | null;
    serviceFrequency?: string | null;
    attachmentId?: string | null;
    notes?: string | null;
    coverages?: Array<{
      facilityId?: string | null;
      componentId?: string | null;
      fixedAssetId?: string | null;
      notes?: string | null;
    }>;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.contractManage);
  await requireBranch(context, input.branchId);
  const supplier = await withSqliteRetry(() =>
    prisma.supplier.findFirst({
      where: {
        id: input.supplierId ?? undefined,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        isActive: true,
      },
    }),
  );
  if (!supplier) throw maintenanceError(404, 'supplier_not_found', 'Supplier was not found');
  for (const coverage of input.coverages ?? []) {
    if (!coverage.facilityId && !coverage.componentId && !coverage.fixedAssetId) {
      throw maintenanceError(400, 'coverage_target_required', 'A coverage target is required');
    }
    if (coverage.facilityId) {
      const facility = await withSqliteRetry(() =>
        prisma.facility.findFirst({
          where: {
            id: coverage.facilityId ?? undefined,
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            isActive: true,
          },
          select: { id: true },
        }),
      );
      if (!facility)
        throw maintenanceError(404, 'facility_not_found', 'Coverage facility was not found');
    }
    if (coverage.componentId) {
      const component = await withSqliteRetry(() =>
        prisma.facilityComponent.findFirst({
          where: {
            id: coverage.componentId ?? undefined,
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            ...(coverage.facilityId ? { facilityId: coverage.facilityId } : {}),
          },
          select: { id: true },
        }),
      );
      if (!component) {
        throw maintenanceError(404, 'component_not_found', 'Coverage component was not found');
      }
    }
    if (coverage.fixedAssetId) {
      const asset = await withSqliteRetry(() =>
        prisma.fixedAsset.findFirst({
          where: {
            id: coverage.fixedAssetId ?? undefined,
            organizationId: context.user.organizationId,
            branchId: input.branchId,
          },
          select: { id: true },
        }),
      );
      if (!asset) throw maintenanceError(404, 'asset_not_found', 'Coverage asset was not found');
    }
  }
  if (input.attachmentId) {
    const attachment = await withSqliteRetry(() =>
      prisma.attachment.findFirst({
        where: {
          id: input.attachmentId ?? undefined,
          organizationId: context.user.organizationId,
        },
      }),
    );
    if (!attachment || (attachment.branchId && attachment.branchId !== input.branchId)) {
      throw maintenanceError(404, 'attachment_not_found', 'Contract attachment was not found');
    }
  }
  const setting = await getMaintenanceSetting(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const contractNumber = await nextFacilityNumber(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        key: 'contract',
        prefix: setting.contractPrefix,
      });
      const contract = await tx.maintenanceContract.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          contractNumber,
          supplierId: supplier.id,
          title: input.title,
          contractType: input.contractType,
          startDate: parseDate(input.startDate),
          endDate: parseDate(input.endDate),
          coverageDetails: input.coverageDetails ?? null,
          responseHours: input.responseHours ?? null,
          serviceFrequency: input.serviceFrequency ?? null,
          attachmentId: input.attachmentId ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      for (const coverage of input.coverages ?? []) {
        await tx.maintenanceContractCoverage.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            contractId: contract.id,
            facilityId: coverage.facilityId ?? null,
            componentId: coverage.componentId ?? null,
            fixedAssetId: coverage.fixedAssetId ?? null,
            notes: coverage.notes ?? null,
          },
        });
      }
      await recordMaintenanceEvent(tx, {
        context,
        branchId: input.branchId,
        entityType: 'maintenance_contract',
        entityId: contract.id,
        action: 'maintenance.contract.created',
        details: { contractNumber, supplierId: supplier.id },
      });
      return tx.maintenanceContract.findUniqueOrThrow({
        where: { id: contract.id },
        include: { supplier: true, coverages: true, attachment: true },
      });
    }),
  );
}

export async function listMaintenanceContracts(
  context: AuthContext,
  query: { branchId?: string; expiringDays?: number } = {},
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.contractManage);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  const now = new Date();
  const expiry = new Date(now.getTime() + (query.expiringDays ?? 60) * 86_400_000);
  return withSqliteRetry(() =>
    prisma.maintenanceContract.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.expiringDays ? { endDate: { lte: expiry } } : {}),
      },
      include: {
        supplier: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        coverages: {
          include: {
            facility: { select: { id: true, code: true, nameEn: true, nameAr: true } },
            fixedAsset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } },
          },
        },
        attachment: true,
      },
      orderBy: { endDate: 'asc' },
    }),
  );
}
