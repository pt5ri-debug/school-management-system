import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { PROCUREMENT_AUDIT_ACTIONS, PROCUREMENT_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  dateRangeFilter,
  getProcurementSetting,
  nextProcurementNumber,
  pageParams,
  procurementError,
  recordProcurementEvent,
  requireBranch,
  stockIn,
} from './shared';

const receiptInclude = {
  purchaseOrder: {
    include: {
      supplier: true,
      lines: { include: { item: true }, orderBy: { createdAt: 'asc' as const } },
    },
  },
  warehouse: { select: { id: true, code: true, nameEn: true, nameAr: true, branchId: true } },
  lines: {
    include: { item: true, purchaseOrderLine: true },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.GoodsReceiptInclude;

export async function listGoodsReceipts(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    purchaseOrderId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.receiptView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.GoodsReceiptWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
    ...(query.purchaseOrderId ? { purchaseOrderId: query.purchaseOrderId } : {}),
    ...(query.from || query.to ? { receivedDate: dateRangeFilter(query.from, query.to) } : {}),
  };
  const [receipts, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.goodsReceipt.findMany({
        where,
        include: receiptInclude,
        orderBy: { receivedDate: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.goodsReceipt.count({ where })),
  ]);
  return { receipts, total };
}

export async function getGoodsReceipt(context: AuthContext, receiptId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.receiptView);
  const receipt = await withSqliteRetry(() =>
    prisma.goodsReceipt.findFirst({
      where: { id: receiptId, organizationId: context.user.organizationId },
      include: receiptInclude,
    }),
  );
  if (!receipt) throw procurementError(404, 'receipt_not_found', 'Goods receipt was not found');
  await requireBranch(context, receipt.branchId);
  return receipt;
}

export async function createGoodsReceipt(
  context: AuthContext,
  input: {
    branchId: string;
    purchaseOrderId: string;
    warehouseId: string;
    receivedDate: Date;
    receivedBy: string;
    inspectedBy?: string | null;
    notes?: string | null;
    exceptionApproved?: boolean;
    lines: Array<{
      purchaseOrderLineId: string;
      receivedQuantity: number;
      acceptedQuantity: number;
      rejectedQuantity?: number;
      damagedQuantity?: number;
      batchNumber?: string | null;
      serialNumber?: string | null;
      inspectionNotes?: string | null;
    }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.receiptPost);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const [order, warehouse, setting] = await Promise.all([
    withSqliteRetry(() =>
      prisma.purchaseOrder.findFirst({
        where: { id: input.purchaseOrderId, organizationId, branchId: input.branchId },
        include: { lines: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.warehouse.findFirst({
        where: { id: input.warehouseId, organizationId, branchId: input.branchId },
      }),
    ),
    getProcurementSetting(context, input.branchId),
  ]);
  if (!order)
    throw procurementError(404, 'purchase_order_not_found', 'Purchase order was not found');
  if (!warehouse) throw procurementError(404, 'warehouse_not_found', 'Warehouse was not found');
  if (!['APPROVED', 'SENT', 'PARTIALLY_RECEIVED'].includes(order.status)) {
    throw procurementError(409, 'invalid_status', 'This purchase order cannot be received');
  }
  const lineById = new Map(order.lines.map((line) => [line.id, line]));
  const canExceed = Boolean(
    input.exceptionApproved &&
    setting.allowExcessReceipts &&
    hasPermission(context, PROCUREMENT_PERMISSIONS.receiptException),
  );
  const lines = input.lines.map((line) => {
    const orderLine = lineById.get(line.purchaseOrderLineId);
    if (!orderLine) {
      throw procurementError(
        400,
        'invalid_line',
        'Receipt line does not belong to the purchase order',
      );
    }
    const rejected = line.rejectedQuantity ?? 0;
    const damaged = line.damagedQuantity ?? 0;
    if (line.acceptedQuantity + rejected !== line.receivedQuantity) {
      throw procurementError(
        400,
        'invalid_quantities',
        'Accepted and rejected must equal received',
      );
    }
    if (damaged > rejected) {
      throw procurementError(400, 'invalid_quantities', 'Damaged quantity cannot exceed rejected');
    }
    if (!canExceed) {
      const remaining = orderLine.orderedQuantity - orderLine.receivedQuantity;
      if (line.receivedQuantity > remaining) {
        throw procurementError(
          409,
          'excess_receipt',
          'Received quantity exceeds the remaining order',
        );
      }
    }
    return {
      branchId: input.branchId,
      purchaseOrderLineId: orderLine.id,
      itemId: orderLine.itemId,
      orderedQuantity: orderLine.orderedQuantity,
      receivedQuantity: line.receivedQuantity,
      acceptedQuantity: line.acceptedQuantity,
      rejectedQuantity: rejected,
      damagedQuantity: damaged,
      unitCostMinor: orderLine.unitPriceMinor,
      lineTotalMinor: line.acceptedQuantity * orderLine.unitPriceMinor,
      batchNumber: line.batchNumber ?? null,
      serialNumber: line.serialNumber ?? null,
      inspectionNotes: line.inspectionNotes ?? null,
    };
  });
  const receipt = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const receiptNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'goods_receipt',
        prefix: setting.receiptPrefix,
      });
      const created = await tx.goodsReceipt.create({
        data: {
          organizationId,
          branchId: input.branchId,
          receiptNumber,
          purchaseOrderId: order.id,
          warehouseId: warehouse.id,
          receivedDate: dateOnly(input.receivedDate),
          receivedBy: input.receivedBy,
          inspectedBy: input.inspectedBy ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
          lines: { create: lines },
        },
        include: receiptInclude,
      });
      await recordProcurementEvent(tx, {
        context,
        branchId: created.branchId,
        entityType: 'goods_receipt',
        entityId: created.id,
        action: PROCUREMENT_AUDIT_ACTIONS.receiptCreated,
      });
      return created;
    }),
  );
  return receipt;
}

export async function postGoodsReceipt(context: AuthContext, receiptId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.receiptPost);
  const receipt = await withSqliteRetry(() =>
    prisma.goodsReceipt.findFirst({
      where: { id: receiptId, organizationId: context.user.organizationId },
      include: { lines: true, purchaseOrder: { include: { lines: true } } },
    }),
  );
  if (!receipt) throw procurementError(404, 'receipt_not_found', 'Goods receipt was not found');
  await requireBranch(context, receipt.branchId);
  if (receipt.status !== 'DRAFT') {
    throw procurementError(409, 'already_posted', 'This receipt has already been posted');
  }
  const setting = await getProcurementSetting(context, receipt.branchId);
  const orderLineById = new Map(receipt.purchaseOrder.lines.map((line) => [line.id, line]));
  const posted = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const lock = await tx.goodsReceipt.updateMany({
        where: { id: receipt.id, organizationId: receipt.organizationId, status: 'DRAFT' },
        data: {
          status: 'POSTED',
          postedAt: new Date(),
          postedBy: context.user.id,
          updatedBy: context.user.id,
        },
      });
      if (lock.count !== 1) {
        throw procurementError(409, 'already_posted', 'This receipt has already been posted');
      }
      for (const [index, line] of receipt.lines.entries()) {
        const orderLine = orderLineById.get(line.purchaseOrderLineId);
        if (!orderLine) throw procurementError(400, 'invalid_line', 'Receipt line is invalid');
        const update = await tx.purchaseOrderLine.updateMany({
          where: {
            id: orderLine.id,
            organizationId: receipt.organizationId,
            receivedQuantity: { lte: orderLine.orderedQuantity - line.receivedQuantity },
          },
          data: {
            receivedQuantity: { increment: line.receivedQuantity },
            rejectedQuantity: { increment: line.rejectedQuantity },
          },
        });
        if (update.count !== 1) {
          if (!setting.allowExcessReceipts) {
            throw procurementError(
              409,
              'excess_receipt',
              'Received quantity exceeds the remaining order',
            );
          }
          await tx.purchaseOrderLine.update({
            where: { id: orderLine.id },
            data: {
              receivedQuantity: { increment: line.receivedQuantity },
              rejectedQuantity: { increment: line.rejectedQuantity },
            },
          });
        }
        if (line.acceptedQuantity > 0) {
          const stock = await stockIn(tx, {
            organizationId: receipt.organizationId,
            branchId: receipt.branchId,
            warehouseId: receipt.warehouseId,
            itemId: line.itemId,
            quantity: line.acceptedQuantity,
            unitCostMinor: line.unitCostMinor,
            movementDate: receipt.receivedDate,
          });
          await tx.inventoryMovement.create({
            data: {
              organizationId: receipt.organizationId,
              branchId: receipt.branchId,
              reference: `${receipt.receiptNumber}-${index + 1}`,
              movementType: 'GOODS_RECEIPT',
              itemId: line.itemId,
              direction: 'IN',
              quantity: line.acceptedQuantity,
              destinationWarehouseId: receipt.warehouseId,
              unitCostMinor: line.unitCostMinor,
              totalCostMinor: line.acceptedQuantity * line.unitCostMinor,
              currencyCode: receipt.purchaseOrder.currencyCode,
              movementDate: receipt.receivedDate,
              reason: `Goods receipt ${receipt.receiptNumber}`,
              status: 'POSTED',
              relatedType: 'goods_receipt',
              relatedId: receipt.id,
              createdBy: context.user.id,
            },
          });
          void stock;
        }
      }
      const refreshedLines = await tx.purchaseOrderLine.findMany({
        where: { organizationId: receipt.organizationId, purchaseOrderId: receipt.purchaseOrderId },
      });
      const fullyReceived = refreshedLines.every(
        (line) => line.receivedQuantity >= line.orderedQuantity,
      );
      await tx.purchaseOrder.update({
        where: { id: receipt.purchaseOrderId },
        data: {
          status: fullyReceived ? 'FULLY_RECEIVED' : 'PARTIALLY_RECEIVED',
          updatedBy: context.user.id,
        },
      });
      await recordProcurementEvent(tx, {
        context,
        branchId: receipt.branchId,
        entityType: 'goods_receipt',
        entityId: receipt.id,
        action: PROCUREMENT_AUDIT_ACTIONS.receiptPosted,
        fromStatus: 'DRAFT',
        toStatus: 'POSTED',
        details: {
          purchaseOrderId: receipt.purchaseOrderId,
          totalCostMinor: receipt.lines.reduce((sum, line) => sum + line.lineTotalMinor, 0),
        },
      });
      return tx.goodsReceipt.findUniqueOrThrow({
        where: { id: receipt.id },
        include: receiptInclude,
      });
    }),
  );
  return posted;
}
