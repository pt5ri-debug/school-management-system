import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  PROCUREMENT_AUDIT_ACTIONS,
  PROCUREMENT_PERMISSIONS,
  type StockAdjustmentType,
} from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  dateRangeFilter,
  getCurrencyMetadata,
  getProcurementSetting,
  nextProcurementNumber,
  pageParams,
  parseAmount,
  procurementError,
  recordProcurementEvent,
  releaseReservation,
  requireBranch,
  reserveStock,
  resolveWarehouse,
  stockIn,
  stockOut,
} from './shared';

const issueInclude = {
  warehouse: { select: { id: true, code: true, nameEn: true, nameAr: true, branchId: true } },
  department: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  requestingEmployee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  receivingEmployee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  lines: { include: { item: true }, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.StockIssueInclude;

const transferInclude = {
  fromWarehouse: { select: { id: true, code: true, nameEn: true, nameAr: true, branchId: true } },
  toWarehouse: { select: { id: true, code: true, nameEn: true, nameAr: true, branchId: true } },
  lines: { include: { item: true }, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.StockTransferInclude;

const adjustmentInclude = {
  warehouse: { select: { id: true, code: true, nameEn: true, nameAr: true, branchId: true } },
  lines: { include: { item: true }, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.StockAdjustmentInclude;

function redactLineCosts<T extends { lines: Array<{ unitCostMinor?: number | null }> }>(
  rows: T[],
  canValue: boolean,
): T[] {
  if (canValue) return rows;
  return rows.map((row) => ({
    ...row,
    lines: row.lines.map((line) => ({ ...line, unitCostMinor: null })),
  }));
}

export async function listStock(
  context: AuthContext,
  query: {
    branchId?: string;
    warehouseId?: string;
    itemId?: string;
    lowStock?: boolean;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.stockView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.InventoryStockWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
    ...(query.itemId ? { itemId: query.itemId } : {}),
  };
  const [stocks, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.inventoryStock.findMany({
        where,
        include: {
          item: { include: { category: true, unit: true } },
          warehouse: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        },
        orderBy: [{ warehouseId: 'asc' }, { itemId: 'asc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.inventoryStock.count({ where })),
  ]);
  const filtered = query.lowStock
    ? stocks.filter((stock) => stock.quantityOnHand <= stock.item.reorderLevel)
    : stocks;
  const canValue = hasPermission(context, PROCUREMENT_PERMISSIONS.valuationView);
  return {
    stocks: filtered.map((stock) => ({
      ...stock,
      totalValueMinor: canValue ? stock.totalValueMinor : null,
      averageCostMinor: canValue ? stock.averageCostMinor : null,
    })),
    total,
  };
}

export async function listMovements(
  context: AuthContext,
  query: {
    branchId?: string;
    warehouseId?: string;
    itemId?: string;
    movementType?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.stockView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.InventoryMovementWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.warehouseId
      ? {
          OR: [
            { sourceWarehouseId: query.warehouseId },
            { destinationWarehouseId: query.warehouseId },
          ],
        }
      : {}),
    ...(query.itemId ? { itemId: query.itemId } : {}),
    ...(query.movementType ? { movementType: query.movementType } : {}),
    ...(query.from || query.to ? { movementDate: dateRangeFilter(query.from, query.to) } : {}),
  };
  const [movements, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.inventoryMovement.findMany({
        where,
        include: {
          item: true,
          sourceWarehouse: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          destinationWarehouse: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        },
        orderBy: { movementDate: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.inventoryMovement.count({ where })),
  ]);
  const canValue = hasPermission(context, PROCUREMENT_PERMISSIONS.valuationView);
  return {
    movements: canValue
      ? movements
      : movements.map((movement) => ({
          ...movement,
          unitCostMinor: null,
          totalCostMinor: null,
        })),
    total,
  };
}

export async function listStockIssues(
  context: AuthContext,
  query: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.issueView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.StockIssueWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
  };
  const [issues, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.stockIssue.findMany({
        where,
        include: issueInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.stockIssue.count({ where })),
  ]);
  return { issues, total };
}

export async function getStockIssue(context: AuthContext, issueId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.issueView);
  const issue = await withSqliteRetry(() =>
    prisma.stockIssue.findFirst({
      where: { id: issueId, organizationId: context.user.organizationId },
      include: issueInclude,
    }),
  );
  if (!issue) throw procurementError(404, 'issue_not_found', 'Stock issue was not found');
  await requireBranch(context, issue.branchId);
  return issue;
}

export async function createStockIssue(
  context: AuthContext,
  input: {
    branchId: string;
    warehouseId: string;
    departmentId?: string | null;
    requestingEmployeeId: string;
    receivingEmployeeId?: string | null;
    purpose?: string | null;
    requiredDate?: Date | null;
    lines: Array<{ itemId: string; requestedQuantity: number }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.issueCreate);
  await requireBranch(context, input.branchId);
  const warehouse = await resolveWarehouse(context, input.warehouseId);
  if (warehouse.branchId !== input.branchId)
    throw procurementError(
      400,
      'warehouse_branch_mismatch',
      'Warehouse is not in the selected branch',
    );
  const organizationId = context.user.organizationId;
  const employee = await withSqliteRetry(() =>
    prisma.hrEmployee.findFirst({
      where: { id: input.requestingEmployeeId, organizationId, branchId: input.branchId },
    }),
  );
  if (!employee)
    throw procurementError(404, 'employee_not_found', 'Requesting employee was not found');
  const setting = await getProcurementSetting(context, input.branchId);
  const issue = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const issueNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'stock_issue',
        prefix: setting.issuePrefix,
      });
      return tx.stockIssue.create({
        data: {
          organizationId,
          branchId: input.branchId,
          issueNumber,
          warehouseId: input.warehouseId,
          departmentId: input.departmentId ?? null,
          requestingEmployeeId: input.requestingEmployeeId,
          receivingEmployeeId: input.receivingEmployeeId ?? null,
          purpose: input.purpose ?? null,
          requiredDate: input.requiredDate ?? null,
          createdBy: context.user.id,
          lines: {
            create: input.lines.map((line) => ({
              branchId: input.branchId,
              itemId: line.itemId,
              requestedQuantity: line.requestedQuantity,
            })),
          },
        },
        include: issueInclude,
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: issue.branchId,
    entityType: 'stock_issue',
    entityId: issue.id,
    action: PROCUREMENT_AUDIT_ACTIONS.issueCreated,
  });
  return issue;
}

export async function transitionStockIssue(
  context: AuthContext,
  issueId: string,
  input: {
    action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'ISSUE' | 'ACKNOWLEDGE' | 'CANCEL';
    reason?: string | null;
    lines?: Array<{ lineId: string; quantity: number }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.issueView);
  const issue = await withSqliteRetry(() =>
    prisma.stockIssue.findFirst({
      where: { id: issueId, organizationId: context.user.organizationId },
      include: { lines: true, warehouse: true },
    }),
  );
  if (!issue) throw procurementError(404, 'issue_not_found', 'Stock issue was not found');
  await requireBranch(context, issue.branchId);
  const status = issue.status;

  if (input.action === 'SUBMIT') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.issueCreate);
    const result = await withSqliteRetry(() =>
      prisma.stockIssue.updateMany({
        where: { id: issue.id, status: 'DRAFT' },
        data: { status: 'SUBMITTED', updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    return getStockIssue(context, issue.id);
  }

  if (input.action === 'APPROVE') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.issueApprove);
    if (status !== 'SUBMITTED')
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    if (issue.createdBy === context.user.id)
      throw procurementError(
        403,
        'separation_of_duties',
        'You cannot approve your own stock request',
      );
    const approved = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockIssue.updateMany({
          where: { id: issue.id, status: 'SUBMITTED' },
          data: {
            status: 'APPROVED',
            approvedBy: context.user.id,
            approvedAt: new Date(),
            updatedBy: context.user.id,
          },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The issue changed; reload and try again',
          );
        for (const line of issue.lines) {
          await reserveStock(tx, {
            organizationId: issue.organizationId,
            warehouseId: issue.warehouseId,
            itemId: line.itemId,
            quantity: line.requestedQuantity,
          });
          await tx.stockIssueLine.update({
            where: { id: line.id },
            data: { approvedQuantity: line.requestedQuantity },
          });
        }
        await recordProcurementEvent(tx, {
          context,
          branchId: issue.branchId,
          entityType: 'stock_issue',
          entityId: issue.id,
          action: PROCUREMENT_AUDIT_ACTIONS.issueApproved,
          fromStatus: status,
          toStatus: 'APPROVED',
        });
        return tx.stockIssue.findUniqueOrThrow({ where: { id: issue.id }, include: issueInclude });
      }),
    );
    return approved;
  }

  if (input.action === 'REJECT') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.issueApprove);
    if (status !== 'SUBMITTED')
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    if (!input.reason?.trim())
      throw procurementError(400, 'reason_required', 'A reason is required');
    const result = await withSqliteRetry(() =>
      prisma.stockIssue.updateMany({
        where: { id: issue.id, status: 'SUBMITTED' },
        data: { status: 'REJECTED', rejectionReason: input.reason, updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    return getStockIssue(context, issue.id);
  }

  if (input.action === 'ISSUE') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.issueApprove);
    if (!['APPROVED', 'PARTIALLY_ISSUED'].includes(status))
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    const requested = new Map((input.lines ?? []).map((line) => [line.lineId, line.quantity]));
    const result = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockIssue.updateMany({
          where: { id: issue.id, status },
          data: {
            status: 'PARTIALLY_ISSUED',
            issuedBy: context.user.id,
            issuedAt: new Date(),
            updatedBy: context.user.id,
          },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The issue changed; reload and try again',
          );
        let allIssued = true;
        for (const [index, line] of issue.lines.entries()) {
          const remaining = line.approvedQuantity - line.issuedQuantity;
          const quantity = requested.has(line.id) ? requested.get(line.id)! : remaining;
          if (quantity < 0 || quantity > remaining)
            throw procurementError(
              400,
              'invalid_quantity',
              'Issue quantity exceeds the approved quantity',
            );
          if (quantity > 0) {
            const cost = await stockOut(tx, {
              organizationId: issue.organizationId,
              branchId: issue.branchId,
              warehouseId: issue.warehouseId,
              itemId: line.itemId,
              quantity,
              movementDate: new Date(),
              releaseReserved: quantity,
            });
            await tx.stockIssueLine.update({
              where: { id: line.id },
              data: { issuedQuantity: { increment: quantity } },
            });
            await tx.inventoryMovement.create({
              data: {
                organizationId: issue.organizationId,
                branchId: issue.branchId,
                reference: `${issue.issueNumber}-${index + 1}-${line.issuedQuantity + quantity}`,
                movementType: 'ISSUE',
                itemId: line.itemId,
                direction: 'OUT',
                quantity,
                sourceWarehouseId: issue.warehouseId,
                unitCostMinor: cost.unitCostMinor,
                totalCostMinor: cost.totalCostMinor,
                movementDate: new Date(),
                reason: `Stock issue ${issue.issueNumber}`,
                status: 'POSTED',
                relatedType: 'stock_issue',
                relatedId: issue.id,
                createdBy: context.user.id,
              },
            });
          }
          if (line.issuedQuantity + quantity < line.approvedQuantity) allIssued = false;
        }
        const updated = await tx.stockIssue.update({
          where: { id: issue.id },
          data: { status: allIssued ? 'FULLY_ISSUED' : 'PARTIALLY_ISSUED' },
          include: issueInclude,
        });
        await recordProcurementEvent(tx, {
          context,
          branchId: issue.branchId,
          entityType: 'stock_issue',
          entityId: issue.id,
          action: PROCUREMENT_AUDIT_ACTIONS.issuePosted,
          fromStatus: status,
          toStatus: updated.status,
        });
        return updated;
      }),
    );
    return result;
  }

  if (input.action === 'ACKNOWLEDGE') {
    if (!['FULLY_ISSUED', 'PARTIALLY_ISSUED'].includes(status))
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    if (!issue.receivingEmployeeId)
      throw procurementError(400, 'receiver_required', 'A receiving employee is required');
    const result = await withSqliteRetry(() =>
      prisma.stockIssue.updateMany({
        where: { id: issue.id, status },
        data: { acknowledgedAt: new Date(), updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    await recordProcurementEvent(prisma, {
      context,
      branchId: issue.branchId,
      entityType: 'stock_issue',
      entityId: issue.id,
      action: PROCUREMENT_AUDIT_ACTIONS.issueAcknowledged,
    });
    return getStockIssue(context, issue.id);
  }

  if (input.action === 'CANCEL') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.issueCreate);
    if (!['DRAFT', 'SUBMITTED', 'APPROVED'].includes(status))
      throw procurementError(409, 'invalid_transition', 'Invalid issue status');
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockIssue.updateMany({
          where: { id: issue.id, status },
          data: { status: 'CANCELLED', updatedBy: context.user.id },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The issue changed; reload and try again',
          );
        if (status === 'APPROVED') {
          for (const line of issue.lines) {
            await releaseReservation(tx, {
              organizationId: issue.organizationId,
              warehouseId: issue.warehouseId,
              itemId: line.itemId,
              quantity: line.approvedQuantity - line.issuedQuantity,
            });
          }
        }
        await recordProcurementEvent(tx, {
          context,
          branchId: issue.branchId,
          entityType: 'stock_issue',
          entityId: issue.id,
          action: PROCUREMENT_AUDIT_ACTIONS.issueRejected,
          fromStatus: status,
          toStatus: 'CANCELLED',
          reason: input.reason ?? null,
        });
        return tx.stockIssue.findUniqueOrThrow({ where: { id: issue.id }, include: issueInclude });
      }),
    );
    return updated;
  }
  throw procurementError(400, 'invalid_action', 'Unsupported issue action');
}

export async function listStockTransfers(
  context: AuthContext,
  query: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.transferView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.StockTransferWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
  };
  const [transfers, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.stockTransfer.findMany({
        where,
        include: transferInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.stockTransfer.count({ where })),
  ]);
  return {
    transfers: redactLineCosts(
      transfers,
      hasPermission(context, PROCUREMENT_PERMISSIONS.valuationView),
    ),
    total,
  };
}

export async function getStockTransfer(context: AuthContext, transferId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.transferView);
  const transfer = await withSqliteRetry(() =>
    prisma.stockTransfer.findFirst({
      where: { id: transferId, organizationId: context.user.organizationId },
      include: transferInclude,
    }),
  );
  if (!transfer) throw procurementError(404, 'transfer_not_found', 'Stock transfer was not found');
  await requireBranch(context, transfer.branchId);
  return redactLineCosts(
    [transfer],
    hasPermission(context, PROCUREMENT_PERMISSIONS.valuationView),
  )[0]!;
}

export async function createStockTransfer(
  context: AuthContext,
  input: {
    branchId: string;
    fromWarehouseId: string;
    toWarehouseId: string;
    reason?: string | null;
    lines: Array<{ itemId: string; quantity: number }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.transferManage);
  await requireBranch(context, input.branchId);
  if (input.fromWarehouseId === input.toWarehouseId)
    throw procurementError(
      400,
      'invalid_warehouse',
      'Source and destination warehouses must differ',
    );
  const [fromWarehouse, toWarehouse] = await Promise.all([
    resolveWarehouse(context, input.fromWarehouseId),
    resolveWarehouse(context, input.toWarehouseId),
  ]);
  if (fromWarehouse.branchId !== input.branchId)
    throw procurementError(
      400,
      'warehouse_branch_mismatch',
      'Source warehouse is not in the selected branch',
    );
  const setting = await getProcurementSetting(context, input.branchId);
  const organizationId = context.user.organizationId;
  const transfer = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const transferNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'stock_transfer',
        prefix: setting.transferPrefix,
      });
      return tx.stockTransfer.create({
        data: {
          organizationId,
          branchId: input.branchId,
          transferNumber,
          fromWarehouseId: fromWarehouse.id,
          toWarehouseId: toWarehouse.id,
          requestedBy: context.user.id,
          reason: input.reason ?? null,
          createdBy: context.user.id,
          lines: {
            create: input.lines.map((line) => ({
              branchId: input.branchId,
              itemId: line.itemId,
              quantity: line.quantity,
            })),
          },
        },
        include: transferInclude,
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: transfer.branchId,
    entityType: 'stock_transfer',
    entityId: transfer.id,
    action: PROCUREMENT_AUDIT_ACTIONS.transferCreated,
  });
  return transfer;
}

export async function transitionStockTransfer(
  context: AuthContext,
  transferId: string,
  input: {
    action: 'SUBMIT' | 'APPROVE' | 'DISPATCH' | 'RECEIVE' | 'CLOSE' | 'REJECT' | 'CANCEL';
    reason?: string | null;
    lines?: Array<{ lineId: string; receivedQuantity: number; discrepancyQuantity?: number }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.transferView);
  const transfer = await withSqliteRetry(() =>
    prisma.stockTransfer.findFirst({
      where: { id: transferId, organizationId: context.user.organizationId },
      include: { lines: true, fromWarehouse: true, toWarehouse: true },
    }),
  );
  if (!transfer) throw procurementError(404, 'transfer_not_found', 'Stock transfer was not found');
  await requireBranch(context, transfer.branchId);
  await requireBranch(context, transfer.toWarehouse.branchId);
  const status = transfer.status;

  if (input.action === 'SUBMIT') {
    const result = await withSqliteRetry(() =>
      prisma.stockTransfer.updateMany({
        where: { id: transfer.id, status: 'DRAFT' },
        data: { status: 'PENDING_APPROVAL', updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_transition', 'Invalid transfer status');
    return getStockTransfer(context, transfer.id);
  }
  if (input.action === 'APPROVE') {
    if (status !== 'PENDING_APPROVAL')
      throw procurementError(409, 'invalid_transition', 'Invalid transfer status');
    if (transfer.createdBy === context.user.id)
      throw procurementError(403, 'separation_of_duties', 'You cannot approve your own transfer');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockTransfer.updateMany({
          where: { id: transfer.id, status: 'PENDING_APPROVAL' },
          data: {
            status: 'APPROVED',
            approvedBy: context.user.id,
            approvedAt: new Date(),
            updatedBy: context.user.id,
          },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The transfer changed; reload and try again',
          );
        for (const line of transfer.lines) {
          await reserveStock(tx, {
            organizationId: transfer.organizationId,
            warehouseId: transfer.fromWarehouseId,
            itemId: line.itemId,
            quantity: line.quantity,
          });
        }
        await recordProcurementEvent(tx, {
          context,
          branchId: transfer.branchId,
          entityType: 'stock_transfer',
          entityId: transfer.id,
          action: PROCUREMENT_AUDIT_ACTIONS.transferApproved,
          fromStatus: status,
          toStatus: 'APPROVED',
        });
        return tx.stockTransfer.findUniqueOrThrow({
          where: { id: transfer.id },
          include: transferInclude,
        });
      }),
    );
  }
  if (input.action === 'DISPATCH') {
    if (status !== 'APPROVED')
      throw procurementError(409, 'invalid_transition', 'Invalid transfer status');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockTransfer.updateMany({
          where: { id: transfer.id, status: 'APPROVED' },
          data: {
            status: 'DISPATCHED',
            dispatchedBy: context.user.id,
            dispatchedAt: new Date(),
            updatedBy: context.user.id,
          },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The transfer changed; reload and try again',
          );
        for (const [index, line] of transfer.lines.entries()) {
          const cost = await stockOut(tx, {
            organizationId: transfer.organizationId,
            branchId: transfer.fromWarehouse.branchId,
            warehouseId: transfer.fromWarehouseId,
            itemId: line.itemId,
            quantity: line.quantity,
            movementDate: new Date(),
            releaseReserved: line.quantity,
          });
          await tx.stockTransferLine.update({
            where: { id: line.id },
            data: { dispatchedQuantity: line.quantity, unitCostMinor: cost.unitCostMinor },
          });
          await tx.inventoryMovement.create({
            data: {
              organizationId: transfer.organizationId,
              branchId: transfer.fromWarehouse.branchId,
              reference: `${transfer.transferNumber}-OUT-${index + 1}`,
              movementType: 'TRANSFER_OUT',
              itemId: line.itemId,
              direction: 'OUT',
              quantity: line.quantity,
              sourceWarehouseId: transfer.fromWarehouseId,
              unitCostMinor: cost.unitCostMinor,
              totalCostMinor: cost.totalCostMinor,
              movementDate: new Date(),
              reason: `Stock transfer ${transfer.transferNumber}`,
              status: 'POSTED',
              relatedType: 'stock_transfer',
              relatedId: transfer.id,
              createdBy: context.user.id,
            },
          });
        }
        await recordProcurementEvent(tx, {
          context,
          branchId: transfer.branchId,
          entityType: 'stock_transfer',
          entityId: transfer.id,
          action: PROCUREMENT_AUDIT_ACTIONS.transferDispatched,
          fromStatus: status,
          toStatus: 'DISPATCHED',
        });
        return tx.stockTransfer.findUniqueOrThrow({
          where: { id: transfer.id },
          include: transferInclude,
        });
      }),
    );
  }
  if (input.action === 'RECEIVE') {
    if (status !== 'DISPATCHED')
      throw procurementError(409, 'invalid_transition', 'Invalid transfer status');
    const requested = new Map((input.lines ?? []).map((line) => [line.lineId, line]));
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockTransfer.updateMany({
          where: { id: transfer.id, status: 'DISPATCHED' },
          data: {
            status: 'RECEIVED',
            receivedBy: context.user.id,
            receivedAt: new Date(),
            updatedBy: context.user.id,
          },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The transfer changed; reload and try again',
          );
        for (const [index, line] of transfer.lines.entries()) {
          const received = requested.get(line.id)?.receivedQuantity ?? line.dispatchedQuantity;
          if (received > line.dispatchedQuantity)
            throw procurementError(
              400,
              'invalid_quantity',
              'Received quantity exceeds dispatched quantity',
            );
          if (received > 0) {
            await stockIn(tx, {
              organizationId: transfer.organizationId,
              branchId: transfer.toWarehouse.branchId,
              warehouseId: transfer.toWarehouseId,
              itemId: line.itemId,
              quantity: received,
              unitCostMinor: line.unitCostMinor ?? 0,
              movementDate: new Date(),
            });
            await tx.inventoryMovement.create({
              data: {
                organizationId: transfer.organizationId,
                branchId: transfer.toWarehouse.branchId,
                reference: `${transfer.transferNumber}-IN-${index + 1}`,
                movementType: 'TRANSFER_IN',
                itemId: line.itemId,
                direction: 'IN',
                quantity: received,
                destinationWarehouseId: transfer.toWarehouseId,
                unitCostMinor: line.unitCostMinor ?? 0,
                totalCostMinor: received * (line.unitCostMinor ?? 0),
                movementDate: new Date(),
                reason: `Stock transfer ${transfer.transferNumber}`,
                status: 'POSTED',
                relatedType: 'stock_transfer',
                relatedId: transfer.id,
                createdBy: context.user.id,
              },
            });
          }
          await tx.stockTransferLine.update({
            where: { id: line.id },
            data: {
              receivedQuantity: received,
              discrepancyQuantity: line.dispatchedQuantity - received,
            },
          });
        }
        await recordProcurementEvent(tx, {
          context,
          branchId: transfer.branchId,
          entityType: 'stock_transfer',
          entityId: transfer.id,
          action: PROCUREMENT_AUDIT_ACTIONS.transferReceived,
          fromStatus: status,
          toStatus: 'RECEIVED',
        });
        return tx.stockTransfer.findUniqueOrThrow({
          where: { id: transfer.id },
          include: transferInclude,
        });
      }),
    );
  }
  if (input.action === 'CLOSE') {
    if (status !== 'RECEIVED')
      throw procurementError(409, 'invalid_transition', 'Invalid transfer status');
    const result = await withSqliteRetry(() =>
      prisma.stockTransfer.updateMany({
        where: { id: transfer.id, status: 'RECEIVED' },
        data: { status: 'COMPLETED', updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_transition', 'Invalid transfer status');
    return getStockTransfer(context, transfer.id);
  }
  if (['REJECT', 'CANCEL'].includes(input.action)) {
    if (!['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(status))
      throw procurementError(409, 'invalid_transition', 'Invalid transfer status');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockTransfer.updateMany({
          where: { id: transfer.id, status },
          data: {
            status: input.action === 'REJECT' ? 'REJECTED' : 'CANCELLED',
            updatedBy: context.user.id,
          },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The transfer changed; reload and try again',
          );
        if (status === 'APPROVED') {
          for (const line of transfer.lines) {
            await releaseReservation(tx, {
              organizationId: transfer.organizationId,
              warehouseId: transfer.fromWarehouseId,
              itemId: line.itemId,
              quantity: line.quantity,
            });
          }
        }
        return tx.stockTransfer.findUniqueOrThrow({
          where: { id: transfer.id },
          include: transferInclude,
        });
      }),
    );
  }
  throw procurementError(400, 'invalid_action', 'Unsupported transfer action');
}

export async function listStockAdjustments(
  context: AuthContext,
  query: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.adjustmentView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.StockAdjustmentWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
  };
  const [adjustments, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.stockAdjustment.findMany({
        where,
        include: adjustmentInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.stockAdjustment.count({ where })),
  ]);
  return {
    adjustments: redactLineCosts(
      adjustments,
      hasPermission(context, PROCUREMENT_PERMISSIONS.valuationView),
    ),
    total,
  };
}

export async function createStockAdjustment(
  context: AuthContext,
  input: {
    branchId: string;
    warehouseId: string;
    adjustmentType: StockAdjustmentType;
    reason: string;
    lines: Array<{
      itemId: string;
      quantity: number;
      unitCost?: string | null;
      reason?: string | null;
    }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.adjustmentManage);
  await requireBranch(context, input.branchId);
  const warehouse = await resolveWarehouse(context, input.warehouseId);
  if (warehouse.branchId !== input.branchId)
    throw procurementError(
      400,
      'warehouse_branch_mismatch',
      'Warehouse is not in the selected branch',
    );
  const setting = await getProcurementSetting(context, input.branchId);
  const currency = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    setting.currencyCode,
  );
  const organizationId = context.user.organizationId;
  const adjustment = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const adjustmentNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'stock_adjustment',
        prefix: setting.adjustmentPrefix,
      });
      return tx.stockAdjustment.create({
        data: {
          organizationId,
          branchId: input.branchId,
          adjustmentNumber,
          warehouseId: warehouse.id,
          adjustmentType: input.adjustmentType,
          reason: input.reason,
          createdBy: context.user.id,
          lines: {
            create: input.lines.map((line) => ({
              branchId: input.branchId,
              itemId: line.itemId,
              quantity: line.quantity,
              unitCostMinor: line.unitCost ? parseAmount(line.unitCost, currency.precision) : null,
              reason: line.reason ?? null,
            })),
          },
        },
        include: adjustmentInclude,
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: adjustment.branchId,
    entityType: 'stock_adjustment',
    entityId: adjustment.id,
    action: PROCUREMENT_AUDIT_ACTIONS.adjustmentCreated,
  });
  return adjustment;
}

export async function transitionStockAdjustment(
  context: AuthContext,
  adjustmentId: string,
  input: { action: 'APPROVE' | 'POST' | 'CANCEL'; reason?: string | null },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.adjustmentView);
  const adjustment = await withSqliteRetry(() =>
    prisma.stockAdjustment.findFirst({
      where: { id: adjustmentId, organizationId: context.user.organizationId },
      include: { lines: true, warehouse: true },
    }),
  );
  if (!adjustment) throw procurementError(404, 'adjustment_not_found', 'Adjustment was not found');
  await requireBranch(context, adjustment.branchId);
  if (input.action === 'APPROVE') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.adjustmentManage);
    if (adjustment.status !== 'DRAFT')
      throw procurementError(409, 'invalid_transition', 'Invalid adjustment status');
    if (adjustment.createdBy === context.user.id)
      throw procurementError(403, 'separation_of_duties', 'You cannot approve your own adjustment');
    const result = await withSqliteRetry(() =>
      prisma.stockAdjustment.updateMany({
        where: { id: adjustment.id, status: 'DRAFT' },
        data: {
          status: 'APPROVED',
          approvedBy: context.user.id,
          approvedAt: new Date(),
          updatedBy: context.user.id,
        },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_transition', 'Invalid adjustment status');
    return withSqliteRetry(() =>
      prisma.stockAdjustment.findUniqueOrThrow({
        where: { id: adjustment.id },
        include: adjustmentInclude,
      }),
    );
  }
  if (input.action === 'POST') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.adjustmentManage);
    if (adjustment.status !== 'APPROVED')
      throw procurementError(409, 'invalid_transition', 'Invalid adjustment status');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockAdjustment.updateMany({
          where: { id: adjustment.id, status: 'APPROVED' },
          data: {
            status: 'POSTED',
            postedBy: context.user.id,
            postedAt: new Date(),
            updatedBy: context.user.id,
          },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The adjustment changed; reload and try again',
          );
        for (const [index, line] of adjustment.lines.entries()) {
          const isIncrease = ['INCREASE', 'RETURN'].includes(adjustment.adjustmentType);
          if (isIncrease) {
            await stockIn(tx, {
              organizationId: adjustment.organizationId,
              branchId: adjustment.branchId,
              warehouseId: adjustment.warehouseId,
              itemId: line.itemId,
              quantity: line.quantity,
              unitCostMinor: line.unitCostMinor ?? 0,
              movementDate: new Date(),
            });
          } else {
            await stockOut(tx, {
              organizationId: adjustment.organizationId,
              branchId: adjustment.branchId,
              warehouseId: adjustment.warehouseId,
              itemId: line.itemId,
              quantity: line.quantity,
              movementDate: new Date(),
            });
          }
          await tx.inventoryMovement.create({
            data: {
              organizationId: adjustment.organizationId,
              branchId: adjustment.branchId,
              reference: `${adjustment.adjustmentNumber}-${index + 1}`,
              movementType: isIncrease
                ? 'ADJUSTMENT'
                : adjustment.adjustmentType === 'WRITE_OFF'
                  ? 'WRITE_OFF'
                  : adjustment.adjustmentType === 'DISPOSAL'
                    ? 'DISPOSAL'
                    : 'ADJUSTMENT',
              itemId: line.itemId,
              direction: isIncrease ? 'IN' : 'OUT',
              quantity: line.quantity,
              ...(isIncrease
                ? { destinationWarehouseId: adjustment.warehouseId }
                : { sourceWarehouseId: adjustment.warehouseId }),
              unitCostMinor: line.unitCostMinor ?? 0,
              totalCostMinor: line.quantity * (line.unitCostMinor ?? 0),
              movementDate: new Date(),
              reason: adjustment.reason,
              status: 'POSTED',
              relatedType: 'stock_adjustment',
              relatedId: adjustment.id,
              createdBy: context.user.id,
            },
          });
        }
        await recordProcurementEvent(tx, {
          context,
          branchId: adjustment.branchId,
          entityType: 'stock_adjustment',
          entityId: adjustment.id,
          action: PROCUREMENT_AUDIT_ACTIONS.adjustmentPosted,
          fromStatus: 'APPROVED',
          toStatus: 'POSTED',
        });
        return tx.stockAdjustment.findUniqueOrThrow({
          where: { id: adjustment.id },
          include: adjustmentInclude,
        });
      }),
    );
  }
  if (input.action === 'CANCEL') {
    if (!['DRAFT', 'APPROVED'].includes(adjustment.status))
      throw procurementError(409, 'invalid_transition', 'Invalid adjustment status');
    const result = await withSqliteRetry(() =>
      prisma.stockAdjustment.updateMany({
        where: { id: adjustment.id, status: adjustment.status },
        data: { status: 'CANCELLED', updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_transition', 'Invalid adjustment status');
    return withSqliteRetry(() =>
      prisma.stockAdjustment.findUniqueOrThrow({
        where: { id: adjustment.id },
        include: adjustmentInclude,
      }),
    );
  }
  throw procurementError(400, 'invalid_action', 'Unsupported adjustment action');
}
