import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { PROCUREMENT_AUDIT_ACTIONS, PROCUREMENT_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  getCurrencyMetadata,
  pageParams,
  parseAmount,
  procurementError,
  recordProcurementEvent,
  requireBranch,
} from './shared';

const quotationInclude = {
  supplier: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  requisition: {
    select: { id: true, requestNumber: true, status: true, estimatedTotalMinor: true },
  },
  lines: { include: { item: true }, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.SupplierQuotationInclude;

export async function listQuotations(
  context: AuthContext,
  query: {
    branchId?: string;
    requisitionId?: string;
    supplierId?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.quotationView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.SupplierQuotationWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.requisitionId ? { requisitionId: query.requisitionId } : {}),
    ...(query.supplierId ? { supplierId: query.supplierId } : {}),
  };
  const [quotations, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.supplierQuotation.findMany({
        where,
        include: quotationInclude,
        orderBy: { quotationDate: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.supplierQuotation.count({ where })),
  ]);
  return { quotations, total };
}

export async function compareQuotations(context: AuthContext, requisitionId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.quotationView);
  const requisition = await withSqliteRetry(() =>
    prisma.purchaseRequisition.findFirst({
      where: { id: requisitionId, organizationId: context.user.organizationId },
      include: {
        lines: { include: { item: true }, orderBy: { sortOrder: 'asc' } },
        quotations: {
          include: {
            supplier: true,
            lines: { include: { item: true } },
          },
          orderBy: { totalMinor: 'asc' },
        },
      },
    }),
  );
  if (!requisition)
    throw procurementError(404, 'requisition_not_found', 'Requisition was not found');
  await requireBranch(context, requisition.branchId);
  return {
    requisition,
    quotations: requisition.quotations.map((quotation) => ({
      ...quotation,
      isCheapest:
        quotation.totalMinor === Math.min(...requisition.quotations.map((item) => item.totalMinor)),
    })),
  };
}

export async function createQuotation(
  context: AuthContext,
  input: {
    branchId: string;
    requisitionId?: string | null;
    supplierId: string;
    quotationReference: string;
    quotationDate: Date;
    validUntil?: Date | null;
    currencyCode: string;
    deliveryDays?: number | null;
    paymentTerms?: string | null;
    additionalCost?: string;
    notes?: string | null;
    lines: Array<{
      itemId?: string | null;
      description?: string | null;
      quantity: number;
      unitPrice: string;
    }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.quotationManage);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const [supplier, requisition, currency] = await Promise.all([
    withSqliteRetry(() =>
      prisma.supplier.findFirst({
        where: { id: input.supplierId, organizationId, branchId: input.branchId },
      }),
    ),
    input.requisitionId
      ? withSqliteRetry(() =>
          prisma.purchaseRequisition.findFirst({
            where: { id: input.requisitionId!, organizationId, branchId: input.branchId },
          }),
        )
      : Promise.resolve(null),
    getCurrencyMetadata(prisma, organizationId, input.currencyCode),
  ]);
  if (!supplier) throw procurementError(404, 'supplier_not_found', 'Supplier was not found');
  if (input.requisitionId && !requisition) {
    throw procurementError(404, 'requisition_not_found', 'Requisition was not found');
  }
  const additionalCostMinor = input.additionalCost
    ? parseAmount(input.additionalCost, currency.precision)
    : 0;
  const lines = input.lines.map((line) => {
    const unitPriceMinor = parseAmount(line.unitPrice, currency.precision);
    return {
      branchId: input.branchId,
      itemId: line.itemId ?? null,
      description: line.description ?? null,
      quantity: line.quantity,
      unitPriceMinor,
      lineTotalMinor: unitPriceMinor * line.quantity,
    };
  });
  const totalMinor =
    lines.reduce((sum, line) => sum + line.lineTotalMinor, 0) + additionalCostMinor;
  const quotation = await withSqliteRetry(() =>
    prisma.supplierQuotation.create({
      data: {
        organizationId,
        branchId: input.branchId,
        requisitionId: input.requisitionId ?? null,
        supplierId: input.supplierId,
        quotationReference: input.quotationReference,
        quotationDate: dateOnly(input.quotationDate),
        validUntil: input.validUntil ? dateOnly(input.validUntil) : null,
        currencyCode: input.currencyCode,
        deliveryDays: input.deliveryDays ?? null,
        paymentTerms: input.paymentTerms ?? null,
        additionalCostMinor,
        totalMinor,
        notes: input.notes ?? null,
        createdBy: context.user.id,
        lines: { create: lines },
      },
      include: quotationInclude,
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: quotation.branchId,
    entityType: 'supplier_quotation',
    entityId: quotation.id,
    action: PROCUREMENT_AUDIT_ACTIONS.quotationCreated,
  });
  return quotation;
}

export async function selectQuotation(context: AuthContext, quotationId: string, reason: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.quotationSelect);
  const quotation = await withSqliteRetry(() =>
    prisma.supplierQuotation.findFirst({
      where: { id: quotationId, organizationId: context.user.organizationId },
      include: { supplier: true, requisition: true },
    }),
  );
  if (!quotation) throw procurementError(404, 'quotation_not_found', 'Quotation was not found');
  await requireBranch(context, quotation.branchId);
  if (quotation.status === 'SELECTED') return quotation;
  if (!['RECEIVED', 'DRAFT'].includes(quotation.status)) {
    throw procurementError(409, 'invalid_status', 'This quotation cannot be selected');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.supplierQuotation.updateMany({
        where: {
          organizationId: quotation.organizationId,
          requisitionId: quotation.requisitionId,
          id: { not: quotation.id },
          status: 'SELECTED',
        },
        data: { status: 'RECEIVED', updatedBy: context.user.id },
      });
      const result = await tx.supplierQuotation.update({
        where: { id: quotation.id },
        data: {
          status: 'SELECTED',
          selectionReason: reason,
          selectedBy: context.user.id,
          selectedAt: new Date(),
          updatedBy: context.user.id,
        },
        include: quotationInclude,
      });
      await recordProcurementEvent(tx, {
        context,
        branchId: quotation.branchId,
        entityType: 'supplier_quotation',
        entityId: quotation.id,
        action: PROCUREMENT_AUDIT_ACTIONS.quotationSelected,
        fromStatus: quotation.status,
        toStatus: 'SELECTED',
        reason,
      });
      return result;
    }),
  );
  return updated;
}
