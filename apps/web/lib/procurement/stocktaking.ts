import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { PROCUREMENT_AUDIT_ACTIONS, PROCUREMENT_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  getProcurementSetting,
  nextProcurementNumber,
  pageParams,
  procurementError,
  recordProcurementEvent,
  requireBranch,
  resolveWarehouse,
  stockIn,
  stockOut,
} from './shared';

const countInclude = {
  warehouse: { select: { id: true, code: true, nameEn: true, nameAr: true, branchId: true } },
  lines: { include: { item: true }, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.StockCountSessionInclude;

export async function listStockCounts(
  context: AuthContext,
  query: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.stocktakeView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.StockCountSessionWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
  };
  const [sessions, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.stockCountSession.findMany({
        where,
        include: countInclude,
        orderBy: { countDate: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.stockCountSession.count({ where })),
  ]);
  return { sessions, total };
}

export async function createStockCount(
  context: AuthContext,
  input: {
    branchId: string;
    warehouseId: string;
    countDate: Date;
    notes?: string | null;
    itemIds: string[];
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.stocktakeManage);
  await requireBranch(context, input.branchId);
  const warehouse = await resolveWarehouse(context, input.warehouseId);
  if (warehouse.branchId !== input.branchId)
    throw procurementError(
      400,
      'warehouse_branch_mismatch',
      'Warehouse is not in the selected branch',
    );
  const setting = await getProcurementSetting(context, input.branchId);
  const organizationId = context.user.organizationId;
  const stocks = await withSqliteRetry(() =>
    prisma.inventoryStock.findMany({
      where: { organizationId, warehouseId: warehouse.id, itemId: { in: input.itemIds } },
    }),
  );
  const stockByItem = new Map(stocks.map((stock) => [stock.itemId, stock]));
  const session = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const countNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'stock_count',
        prefix: setting.stockCountPrefix,
      });
      return tx.stockCountSession.create({
        data: {
          organizationId,
          branchId: input.branchId,
          countNumber,
          warehouseId: warehouse.id,
          countDate: input.countDate,
          notes: input.notes ?? null,
          createdBy: context.user.id,
          lines: {
            create: input.itemIds.map((itemId) => ({
              branchId: input.branchId,
              itemId,
              expectedQuantity: stockByItem.get(itemId)?.quantityOnHand ?? 0,
            })),
          },
        },
        include: countInclude,
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: session.branchId,
    entityType: 'stock_count_session',
    entityId: session.id,
    action: PROCUREMENT_AUDIT_ACTIONS.stockCountCreated,
  });
  return session;
}

export async function recordStockCount(
  context: AuthContext,
  sessionId: string,
  input: {
    lines: Array<{ lineId: string; countedQuantity: number; discrepancyReason?: string | null }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.stocktakeManage);
  const session = await withSqliteRetry(() =>
    prisma.stockCountSession.findFirst({
      where: { id: sessionId, organizationId: context.user.organizationId },
      include: { lines: true },
    }),
  );
  if (!session) throw procurementError(404, 'count_not_found', 'Stock count was not found');
  await requireBranch(context, session.branchId);
  if (!['DRAFT', 'IN_PROGRESS'].includes(session.status))
    throw procurementError(409, 'invalid_status', 'This count can no longer be edited');
  const lineById = new Map(session.lines.map((line) => [line.id, line]));
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const lock = await tx.stockCountSession.updateMany({
        where: { id: session.id, status: session.status },
        data: { status: 'IN_PROGRESS', countedBy: context.user.id, updatedBy: context.user.id },
      });
      if (lock.count !== 1)
        throw procurementError(409, 'concurrent_update', 'The count changed; reload and try again');
      for (const line of input.lines) {
        const existing = lineById.get(line.lineId);
        if (!existing) throw procurementError(400, 'invalid_line', 'Count line was not found');
        await tx.stockCountLine.update({
          where: { id: existing.id },
          data: {
            countedQuantity: line.countedQuantity,
            varianceQuantity: line.countedQuantity - existing.expectedQuantity,
            discrepancyReason: line.discrepancyReason ?? null,
            reviewed: false,
          },
        });
      }
      await recordProcurementEvent(tx, {
        context,
        branchId: session.branchId,
        entityType: 'stock_count_session',
        entityId: session.id,
        action: PROCUREMENT_AUDIT_ACTIONS.stockCountCounted,
      });
      return tx.stockCountSession.findUniqueOrThrow({
        where: { id: session.id },
        include: countInclude,
      });
    }),
  );
}

export async function transitionStockCount(
  context: AuthContext,
  sessionId: string,
  input: { action: 'SUBMIT' | 'APPROVE' | 'POST' | 'CANCEL'; reason?: string | null },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.stocktakeView);
  const session = await withSqliteRetry(() =>
    prisma.stockCountSession.findFirst({
      where: { id: sessionId, organizationId: context.user.organizationId },
      include: { lines: true, warehouse: true },
    }),
  );
  if (!session) throw procurementError(404, 'count_not_found', 'Stock count was not found');
  await requireBranch(context, session.branchId);
  if (input.action === 'SUBMIT') {
    if (!['DRAFT', 'IN_PROGRESS'].includes(session.status))
      throw procurementError(409, 'invalid_status', 'Invalid count status');
    if (session.lines.some((line) => line.countedQuantity === null))
      throw procurementError(400, 'incomplete_count', 'All count lines must be recorded');
    const result = await withSqliteRetry(() =>
      prisma.stockCountSession.updateMany({
        where: { id: session.id, status: session.status },
        data: { status: 'PENDING_REVIEW', updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1) throw procurementError(409, 'invalid_status', 'Invalid count status');
    return withSqliteRetry(() =>
      prisma.stockCountSession.findUniqueOrThrow({
        where: { id: session.id },
        include: countInclude,
      }),
    );
  }
  if (input.action === 'APPROVE') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.stocktakeApprove);
    if (session.status !== 'PENDING_REVIEW')
      throw procurementError(409, 'invalid_status', 'Invalid count status');
    if (session.createdBy === context.user.id)
      throw procurementError(
        403,
        'separation_of_duties',
        'You cannot approve your own stock count',
      );
    const result = await withSqliteRetry(() =>
      prisma.stockCountSession.updateMany({
        where: { id: session.id, status: 'PENDING_REVIEW' },
        data: {
          status: 'APPROVED',
          approvedBy: context.user.id,
          approvedAt: new Date(),
          updatedBy: context.user.id,
        },
      }),
    );
    if (result.count !== 1) throw procurementError(409, 'invalid_status', 'Invalid count status');
    return withSqliteRetry(() =>
      prisma.stockCountSession.findUniqueOrThrow({
        where: { id: session.id },
        include: countInclude,
      }),
    );
  }
  if (input.action === 'POST') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.stocktakeApprove);
    if (session.status !== 'APPROVED')
      throw procurementError(409, 'invalid_status', 'Invalid count status');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.stockCountSession.updateMany({
          where: { id: session.id, status: 'APPROVED' },
          data: { status: 'POSTED', postedAt: new Date(), updatedBy: context.user.id },
        });
        if (lock.count !== 1)
          throw procurementError(409, 'already_posted', 'This count was already posted');
        for (const [index, line] of session.lines.entries()) {
          const variance = (line.countedQuantity ?? line.expectedQuantity) - line.expectedQuantity;
          if (variance === 0) continue;
          const stock = await tx.inventoryStock.findUnique({
            where: {
              organizationId_warehouseId_itemId: {
                organizationId: session.organizationId,
                warehouseId: session.warehouseId,
                itemId: line.itemId,
              },
            },
          });
          const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: line.itemId } });
          const unitCostMinor = stock?.averageCostMinor ?? item.defaultUnitCostMinor;
          if (variance > 0) {
            await stockIn(tx, {
              organizationId: session.organizationId,
              branchId: session.branchId,
              warehouseId: session.warehouseId,
              itemId: line.itemId,
              quantity: variance,
              unitCostMinor,
              movementDate: new Date(),
            });
          } else {
            await stockOut(tx, {
              organizationId: session.organizationId,
              branchId: session.branchId,
              warehouseId: session.warehouseId,
              itemId: line.itemId,
              quantity: Math.abs(variance),
              movementDate: new Date(),
            });
          }
          await tx.inventoryMovement.create({
            data: {
              organizationId: session.organizationId,
              branchId: session.branchId,
              reference: `${session.countNumber}-${index + 1}`,
              movementType: 'ADJUSTMENT',
              itemId: line.itemId,
              direction: variance > 0 ? 'IN' : 'OUT',
              quantity: Math.abs(variance),
              ...(variance > 0
                ? { destinationWarehouseId: session.warehouseId }
                : { sourceWarehouseId: session.warehouseId }),
              unitCostMinor,
              totalCostMinor: Math.abs(variance) * unitCostMinor,
              movementDate: new Date(),
              reason: `Stock count ${session.countNumber}`,
              status: 'POSTED',
              relatedType: 'stock_count_session',
              relatedId: session.id,
              createdBy: context.user.id,
            },
          });
        }
        await recordProcurementEvent(tx, {
          context,
          branchId: session.branchId,
          entityType: 'stock_count_session',
          entityId: session.id,
          action: PROCUREMENT_AUDIT_ACTIONS.stockCountPosted,
          fromStatus: 'APPROVED',
          toStatus: 'POSTED',
        });
        return tx.stockCountSession.findUniqueOrThrow({
          where: { id: session.id },
          include: countInclude,
        });
      }),
    );
  }
  if (input.action === 'CANCEL') {
    if (!['DRAFT', 'IN_PROGRESS', 'PENDING_REVIEW'].includes(session.status))
      throw procurementError(409, 'invalid_status', 'Invalid count status');
    const result = await withSqliteRetry(() =>
      prisma.stockCountSession.updateMany({
        where: { id: session.id, status: session.status },
        data: { status: 'CANCELLED', updatedBy: context.user.id },
      }),
    );
    if (result.count !== 1) throw procurementError(409, 'invalid_status', 'Invalid count status');
    return withSqliteRetry(() =>
      prisma.stockCountSession.findUniqueOrThrow({
        where: { id: session.id },
        include: countInclude,
      }),
    );
  }
  throw procurementError(400, 'invalid_action', 'Unsupported stock count action');
}
