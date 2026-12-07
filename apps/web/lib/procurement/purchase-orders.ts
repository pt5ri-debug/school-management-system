import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  PROCUREMENT_AUDIT_ACTIONS,
  PROCUREMENT_PERMISSIONS,
  PURCHASE_ORDER_TRANSITIONS,
  type PurchaseOrderStatus,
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

const purchaseOrderInclude = {
  branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  supplier: true,
  requisition: { select: { id: true, requestNumber: true, status: true } },
  lines: { include: { item: true }, orderBy: { createdAt: 'asc' as const } },
  receipts: {
    select: {
      id: true,
      receiptNumber: true,
      receivedDate: true,
      status: true,
      postedAt: true,
    },
    orderBy: { receivedDate: 'desc' as const },
  },
} satisfies Prisma.PurchaseOrderInclude;

export type PurchaseOrderRecord = Prisma.PurchaseOrderGetPayload<{
  include: typeof purchaseOrderInclude;
}>;

export async function listPurchaseOrders(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    supplierId?: string;
    search?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.PurchaseOrderWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
    ...(query.supplierId ? { supplierId: query.supplierId } : {}),
    ...(query.search ? { poNumber: { contains: query.search } } : {}),
    ...(query.from || query.to ? { orderDate: dateRangeFilter(query.from, query.to) } : {}),
  };
  const [purchaseOrders, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.purchaseOrder.findMany({
        where,
        include: purchaseOrderInclude,
        orderBy: { orderDate: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.purchaseOrder.count({ where })),
  ]);
  return { purchaseOrders, total };
}

export async function getPurchaseOrder(context: AuthContext, purchaseOrderId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderView);
  const order = await withSqliteRetry(() =>
    prisma.purchaseOrder.findFirst({
      where: { id: purchaseOrderId, organizationId: context.user.organizationId },
      include: purchaseOrderInclude,
    }),
  );
  if (!order)
    throw procurementError(404, 'purchase_order_not_found', 'Purchase order was not found');
  await requireBranch(context, order.branchId);
  const events = await withSqliteRetry(() =>
    prisma.procurementEvent.findMany({
      where: {
        organizationId: context.user.organizationId,
        entityType: 'purchase_order',
        entityId: order.id,
      },
      orderBy: { createdAt: 'asc' },
    }),
  );
  return { ...order, events };
}

export async function createPurchaseOrder(
  context: AuthContext,
  input: {
    branchId: string;
    requisitionId?: string | null;
    quotationId?: string | null;
    supplierId: string;
    orderDate: Date;
    expectedDate?: Date | null;
    currencyCode: string;
    discount?: string;
    additionalCost?: string;
    paymentTerms?: string | null;
    deliveryAddress?: string | null;
    lines: Array<{
      itemId: string;
      description?: string | null;
      quantity: number;
      unitPrice: string;
      discount?: string;
    }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderCreate);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const [supplier, requisition, quotation, setting, currency] = await Promise.all([
    withSqliteRetry(() =>
      prisma.supplier.findFirst({
        where: { id: input.supplierId, organizationId, branchId: input.branchId, isActive: true },
      }),
    ),
    input.requisitionId
      ? withSqliteRetry(() =>
          prisma.purchaseRequisition.findFirst({
            where: { id: input.requisitionId!, organizationId, branchId: input.branchId },
          }),
        )
      : Promise.resolve(null),
    input.quotationId
      ? withSqliteRetry(() =>
          prisma.supplierQuotation.findFirst({
            where: { id: input.quotationId!, organizationId, branchId: input.branchId },
          }),
        )
      : Promise.resolve(null),
    getProcurementSetting(context, input.branchId),
    getCurrencyMetadata(prisma, organizationId, input.currencyCode),
  ]);
  if (!supplier) throw procurementError(404, 'supplier_not_found', 'Supplier was not found');
  if (input.requisitionId && !requisition) {
    throw procurementError(404, 'requisition_not_found', 'Requisition was not found');
  }
  if (requisition && requisition.status !== 'APPROVED') {
    throw procurementError(
      409,
      'requisition_not_approved',
      'Only approved requisitions can become orders',
    );
  }
  if (requisition && requisition.currencyCode !== input.currencyCode) {
    throw procurementError(
      400,
      'currency_mismatch',
      'Purchase order currency must match the requisition',
    );
  }
  if (input.quotationId && !quotation) {
    throw procurementError(404, 'quotation_not_found', 'Quotation was not found');
  }
  if (quotation && quotation.supplierId !== input.supplierId) {
    throw procurementError(
      400,
      'supplier_mismatch',
      'Quotation does not belong to the selected supplier',
    );
  }
  const lines = input.lines.map((line) => {
    const unitPriceMinor = parseAmount(line.unitPrice, currency.precision);
    const discountMinor = line.discount ? parseAmount(line.discount, currency.precision) : 0;
    if (discountMinor > unitPriceMinor * line.quantity) {
      throw procurementError(400, 'invalid_discount', 'Line discount exceeds the line value');
    }
    return {
      branchId: input.branchId,
      itemId: line.itemId,
      description: line.description ?? null,
      orderedQuantity: line.quantity,
      unitPriceMinor,
      discountMinor,
      lineTotalMinor: unitPriceMinor * line.quantity - discountMinor,
    };
  });
  const subtotalMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  const discountMinor = input.discount ? parseAmount(input.discount, currency.precision) : 0;
  const additionalCostMinor = input.additionalCost
    ? parseAmount(input.additionalCost, currency.precision)
    : 0;
  if (discountMinor > subtotalMinor) {
    throw procurementError(400, 'invalid_discount', 'Order discount exceeds the order value');
  }
  const totalMinor = subtotalMinor - discountMinor + additionalCostMinor;
  const order = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const poNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'purchase_order',
        prefix: setting.purchaseOrderPrefix,
      });
      const created = await tx.purchaseOrder.create({
        data: {
          organizationId,
          branchId: input.branchId,
          poNumber,
          requisitionId: input.requisitionId ?? null,
          quotationId: input.quotationId ?? null,
          supplierId: input.supplierId,
          orderDate: dateOnly(input.orderDate),
          expectedDate: input.expectedDate ? dateOnly(input.expectedDate) : null,
          currencyCode: input.currencyCode,
          subtotalMinor,
          discountMinor,
          additionalCostMinor,
          totalMinor,
          paymentTerms: input.paymentTerms ?? supplier.paymentTerms,
          deliveryAddress: input.deliveryAddress ?? null,
          createdBy: context.user.id,
          lines: { create: lines },
        },
        include: purchaseOrderInclude,
      });
      if (requisition) {
        await tx.purchaseRequisition.update({
          where: { id: requisition.id },
          data: { status: 'CONVERTED', updatedBy: context.user.id },
        });
      }
      await recordProcurementEvent(tx, {
        context,
        branchId: created.branchId,
        entityType: 'purchase_order',
        entityId: created.id,
        action: PROCUREMENT_AUDIT_ACTIONS.purchaseOrderCreated,
        details: { requisitionId: input.requisitionId ?? null, totalMinor },
      });
      return created;
    }),
  );
  return order;
}

export async function transitionPurchaseOrder(
  context: AuthContext,
  purchaseOrderId: string,
  input: {
    action: 'SUBMIT' | 'APPROVE' | 'RETURN' | 'SEND' | 'CLOSE' | 'CANCEL';
    reason?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderView);
  const order = await withSqliteRetry(() =>
    prisma.purchaseOrder.findFirst({
      where: { id: purchaseOrderId, organizationId: context.user.organizationId },
      include: { supplier: true, lines: true },
    }),
  );
  if (!order)
    throw procurementError(404, 'purchase_order_not_found', 'Purchase order was not found');
  await requireBranch(context, order.branchId);
  const current = order.status as PurchaseOrderStatus;
  const targetByAction: Record<typeof input.action, PurchaseOrderStatus> = {
    SUBMIT: 'PENDING_APPROVAL',
    APPROVE: 'APPROVED',
    RETURN: 'DRAFT',
    SEND: 'SENT',
    CLOSE: 'CLOSED',
    CANCEL: 'CANCELLED',
  };
  const target = targetByAction[input.action];
  if (!PURCHASE_ORDER_TRANSITIONS[current].includes(target)) {
    throw procurementError(
      409,
      'invalid_transition',
      `Cannot move purchase order from ${current} to ${target}`,
    );
  }
  if (['APPROVE', 'RETURN'].includes(input.action)) {
    assertPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderApprove);
    if (order.createdBy === context.user.id) {
      throw procurementError(
        403,
        'separation_of_duties',
        'You cannot approve your own purchase order',
      );
    }
    const setting = await getProcurementSetting(context, order.branchId);
    if (
      input.action === 'APPROVE' &&
      setting.maxPurchaseOrderValueMinor !== null &&
      order.totalMinor > setting.maxPurchaseOrderValueMinor &&
      !hasPermission(context, PROCUREMENT_PERMISSIONS.settingsManage)
    ) {
      throw procurementError(
        403,
        'approval_limit',
        'This purchase order exceeds your approval limit',
      );
    }
  }
  if (['RETURN', 'CANCEL'].includes(input.action) && !input.reason?.trim()) {
    throw procurementError(400, 'reason_required', 'A reason is required');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const result = await tx.purchaseOrder.updateMany({
        where: { id: order.id, organizationId: order.organizationId, status: current },
        data: {
          status: target,
          ...(target === 'APPROVED' ? { approvedBy: context.user.id, approvedAt: new Date() } : {}),
          ...(target === 'SENT' ? { sentAt: new Date() } : {}),
          ...(target === 'CLOSED' ? { closedAt: new Date() } : {}),
          ...(target === 'CANCELLED' ? { cancellationReason: input.reason ?? null } : {}),
          updatedBy: context.user.id,
        },
      });
      if (result.count !== 1) {
        throw procurementError(
          409,
          'concurrent_update',
          'The purchase order changed; reload and try again',
        );
      }
      const action =
        target === 'APPROVED'
          ? PROCUREMENT_AUDIT_ACTIONS.purchaseOrderApproved
          : target === 'SENT'
            ? PROCUREMENT_AUDIT_ACTIONS.purchaseOrderSent
            : target === 'CLOSED'
              ? PROCUREMENT_AUDIT_ACTIONS.purchaseOrderClosed
              : target === 'CANCELLED'
                ? PROCUREMENT_AUDIT_ACTIONS.purchaseOrderCancelled
                : PROCUREMENT_AUDIT_ACTIONS.purchaseOrderSubmitted;
      await recordProcurementEvent(tx, {
        context,
        branchId: order.branchId,
        entityType: 'purchase_order',
        entityId: order.id,
        action,
        fromStatus: current,
        toStatus: target,
        reason: input.reason ?? null,
      });
      return tx.purchaseOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: purchaseOrderInclude,
      });
    }),
  );
  return updated;
}
