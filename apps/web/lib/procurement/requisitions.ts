import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  PROCUREMENT_AUDIT_ACTIONS,
  PROCUREMENT_PERMISSIONS,
  REQUISITION_TRANSITIONS,
  type RequisitionStatus,
} from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  dateRangeFilter,
  getCurrencyMetadata,
  getProcurementSetting,
  nextProcurementNumber,
  pageParams,
  parseAmount,
  procurementError,
  recordProcurementEvent,
  requireBranch,
} from './shared';

const requisitionInclude = {
  branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  department: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  requestingEmployee: {
    select: { id: true, employeeNumber: true, nameEn: true, nameAr: true, userId: true },
  },
  lines: { include: { item: true }, orderBy: { sortOrder: 'asc' as const } },
  quotations: {
    include: { supplier: { select: { id: true, code: true, nameEn: true, nameAr: true } } },
    orderBy: { quotationDate: 'desc' as const },
  },
  purchaseOrder: { select: { id: true, poNumber: true, status: true, totalMinor: true } },
} satisfies Prisma.PurchaseRequisitionInclude;

export type RequisitionRecord = Prisma.PurchaseRequisitionGetPayload<{
  include: typeof requisitionInclude;
}>;

async function getRequisition(
  context: AuthContext,
  requisitionId: string,
): Promise<RequisitionRecord> {
  const requisition = await withSqliteRetry(() =>
    prisma.purchaseRequisition.findFirst({
      where: { id: requisitionId, organizationId: context.user.organizationId },
      include: requisitionInclude,
    }),
  );
  if (!requisition)
    throw procurementError(404, 'requisition_not_found', 'Requisition was not found');
  await requireBranch(context, requisition.branchId);
  return requisition;
}

export async function listRequisitions(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    search?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.requisitionView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.PurchaseRequisitionWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { requestNumber: { contains: query.search } },
            { justification: { contains: query.search } },
            { requestingEmployee: { nameEn: { contains: query.search } } },
            { requestingEmployee: { nameAr: { contains: query.search } } },
          ],
        }
      : {}),
    ...(query.from || query.to ? { requestDate: dateRangeFilter(query.from, query.to) } : {}),
  };
  const [requisitions, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.purchaseRequisition.findMany({
        where,
        include: requisitionInclude,
        orderBy: { requestDate: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.purchaseRequisition.count({ where })),
  ]);
  return { requisitions, total };
}

export async function getRequisitionDetail(context: AuthContext, requisitionId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.requisitionView);
  const requisition = await getRequisition(context, requisitionId);
  const events = await withSqliteRetry(() =>
    prisma.procurementEvent.findMany({
      where: {
        organizationId: context.user.organizationId,
        entityType: 'purchase_requisition',
        entityId: requisitionId,
      },
      orderBy: { createdAt: 'asc' },
    }),
  );
  return { ...requisition, events };
}

export async function createRequisition(
  context: AuthContext,
  input: {
    branchId: string;
    departmentId?: string | null;
    requestingEmployeeId: string;
    requestDate: Date;
    requiredDate?: Date | null;
    justification?: string | null;
    priority?: string;
    currencyCode: string;
    lines: Array<{
      itemId?: string | null;
      description?: string | null;
      quantity: number;
      estimatedUnitPrice?: string | null;
    }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.requisitionCreate);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const [employee, department, setting, currency] = await Promise.all([
    withSqliteRetry(() =>
      prisma.hrEmployee.findFirst({
        where: { id: input.requestingEmployeeId, organizationId, branchId: input.branchId },
      }),
    ),
    input.departmentId
      ? withSqliteRetry(() =>
          prisma.hrDepartment.findFirst({
            where: { id: input.departmentId!, organizationId, branchId: input.branchId },
          }),
        )
      : Promise.resolve(null),
    getProcurementSetting(context, input.branchId),
    getCurrencyMetadata(prisma, organizationId, input.currencyCode),
  ]);
  if (!employee)
    throw procurementError(404, 'employee_not_found', 'Requesting employee was not found');
  if (input.departmentId && !department) {
    throw procurementError(404, 'department_not_found', 'Department was not found');
  }
  const lines = await Promise.all(
    input.lines.map(async (line, index) => {
      if (!line.itemId && !line.description) {
        throw procurementError(400, 'invalid_line', 'Each line needs an item or description');
      }
      if (line.itemId) {
        const item = await withSqliteRetry(() =>
          prisma.inventoryItem.findFirst({
            where: { id: line.itemId!, organizationId },
            select: { id: true },
          }),
        );
        if (!item) throw procurementError(404, 'item_not_found', 'Inventory item was not found');
      }
      const unit = line.estimatedUnitPrice
        ? parseAmount(line.estimatedUnitPrice, currency.precision)
        : 0;
      return {
        branchId: input.branchId,
        itemId: line.itemId ?? null,
        description: line.description ?? null,
        quantity: line.quantity,
        estimatedUnitPriceMinor: line.estimatedUnitPrice ? unit : null,
        lineTotalMinor: unit * line.quantity,
        sortOrder: index,
      };
    }),
  );
  const estimatedTotalMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  const requisition = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const requestNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'requisition',
        prefix: setting.requisitionPrefix,
      });
      return tx.purchaseRequisition.create({
        data: {
          organizationId,
          branchId: input.branchId,
          requestNumber,
          departmentId: input.departmentId ?? null,
          requestingEmployeeId: input.requestingEmployeeId,
          requestDate: dateOnly(input.requestDate),
          requiredDate: input.requiredDate ? dateOnly(input.requiredDate) : null,
          justification: input.justification ?? null,
          priority: input.priority ?? 'NORMAL',
          currencyCode: input.currencyCode,
          estimatedTotalMinor,
          createdBy: context.user.id,
          lines: { create: lines },
        },
        include: requisitionInclude,
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: requisition.branchId,
    entityType: 'purchase_requisition',
    entityId: requisition.id,
    action: PROCUREMENT_AUDIT_ACTIONS.requisitionCreated,
  });
  return requisition;
}

export async function transitionRequisition(
  context: AuthContext,
  requisitionId: string,
  input: {
    action: 'SUBMIT' | 'REVIEW' | 'APPROVE' | 'RETURN' | 'REJECT' | 'CANCEL';
    reason?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.requisitionView);
  const requisition = await getRequisition(context, requisitionId);
  const current = requisition.status as RequisitionStatus;
  const targetByAction: Record<typeof input.action, RequisitionStatus> = {
    SUBMIT: 'SUBMITTED',
    REVIEW: 'UNDER_REVIEW',
    APPROVE: 'APPROVED',
    RETURN: 'RETURNED',
    REJECT: 'REJECTED',
    CANCEL: 'CANCELLED',
  };
  const target = targetByAction[input.action];
  if (!REQUISITION_TRANSITIONS[current].includes(target)) {
    throw procurementError(
      409,
      'invalid_transition',
      `Cannot move requisition from ${current} to ${target}`,
    );
  }
  const requiresApproval = ['APPROVE', 'RETURN', 'REJECT'].includes(input.action);
  if (requiresApproval) {
    assertPermission(context, PROCUREMENT_PERMISSIONS.requisitionApprove);
    if (
      requisition.createdBy === context.user.id &&
      requisition.requestingEmployee.userId === context.user.id
    ) {
      throw procurementError(
        403,
        'separation_of_duties',
        'You cannot approve your own requisition',
      );
    }
    if (requisition.createdBy === context.user.id) {
      throw procurementError(
        403,
        'separation_of_duties',
        'You cannot approve your own requisition',
      );
    }
    const setting = await getProcurementSetting(context, requisition.branchId);
    if (
      input.action === 'APPROVE' &&
      setting.maxRequisitionValueMinor !== null &&
      requisition.estimatedTotalMinor > setting.maxRequisitionValueMinor &&
      !hasPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderApprove)
    ) {
      throw procurementError(403, 'approval_limit', 'This requisition exceeds your approval limit');
    }
  }
  if (['RETURN', 'REJECT'].includes(input.action) && !input.reason?.trim()) {
    throw procurementError(400, 'reason_required', 'A reason is required');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const result = await tx.purchaseRequisition.updateMany({
        where: { id: requisition.id, organizationId: requisition.organizationId, status: current },
        data: {
          status: target,
          ...(target === 'APPROVED' ? { approvedBy: context.user.id, approvedAt: new Date() } : {}),
          ...(target === 'REJECTED' ? { rejectionReason: input.reason ?? null } : {}),
          updatedBy: context.user.id,
        },
      });
      if (result.count !== 1) {
        throw procurementError(
          409,
          'concurrent_update',
          'The requisition changed; reload and try again',
        );
      }
      await recordProcurementEvent(tx, {
        context,
        branchId: requisition.branchId,
        entityType: 'purchase_requisition',
        entityId: requisition.id,
        action:
          target === 'APPROVED'
            ? PROCUREMENT_AUDIT_ACTIONS.requisitionApproved
            : target === 'REJECTED'
              ? PROCUREMENT_AUDIT_ACTIONS.requisitionRejected
              : target === 'RETURNED'
                ? PROCUREMENT_AUDIT_ACTIONS.requisitionReturned
                : PROCUREMENT_AUDIT_ACTIONS.requisitionSubmitted,
        fromStatus: current,
        toStatus: target,
        reason: input.reason ?? null,
      });
      return tx.purchaseRequisition.findUniqueOrThrow({
        where: { id: requisition.id },
        include: requisitionInclude,
      });
    }),
  );
  return updated;
}
