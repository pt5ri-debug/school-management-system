import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { PROCUREMENT_AUDIT_ACTIONS, PROCUREMENT_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  dateRangeFilter,
  procurementError,
  recordProcurementEvent,
  requireBranch,
} from './shared';

export interface ProcurementReport {
  report: string;
  generatedAt: string;
  rows: Array<Record<string, unknown>>;
  summary: Record<string, unknown>;
}

function reportPermission(context: AuthContext, report: string) {
  assertPermission(
    context,
    report.startsWith('ASSET_')
      ? PROCUREMENT_PERMISSIONS.assetReportView
      : PROCUREMENT_PERMISSIONS.reportView,
  );
}

export async function generateProcurementReport(
  context: AuthContext,
  query: {
    report: string;
    branchId?: string;
    warehouseId?: string;
    itemId?: string;
    supplierId?: string;
    status?: string;
    from?: string;
    to?: string;
  },
): Promise<ProcurementReport> {
  reportPermission(context, query.report);
  const organizationId = context.user.organizationId;
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const dateFilter = dateRangeFilter(query.from, query.to);
  const generatedAt = new Date().toISOString();
  const base = { organizationId, branchId: { in: branchIds } };

  if (['STOCK_BALANCE', 'LOW_STOCK', 'STOCK_VALUATION'].includes(query.report)) {
    if (query.report === 'STOCK_VALUATION')
      assertPermission(context, PROCUREMENT_PERMISSIONS.valuationView);
    const stocks = await withSqliteRetry(() =>
      prisma.inventoryStock.findMany({
        where: {
          ...base,
          ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
          ...(query.itemId ? { itemId: query.itemId } : {}),
        },
        include: { item: { include: { category: true, unit: true } }, warehouse: true },
        orderBy: [{ warehouseId: 'asc' }, { itemId: 'asc' }],
        take: 5000,
      }),
    );
    const filtered =
      query.report === 'LOW_STOCK'
        ? stocks.filter((stock) => stock.quantityOnHand <= stock.item.reorderLevel)
        : stocks;
    return {
      report: query.report,
      generatedAt,
      rows: filtered.map((stock) => ({
        itemCode: stock.item.code,
        itemNameEn: stock.item.nameEn,
        itemNameAr: stock.item.nameAr,
        category: stock.item.category.nameEn,
        unit: stock.item.unit.code,
        warehouseCode: stock.warehouse.code,
        quantityOnHand: stock.quantityOnHand,
        quantityReserved: stock.quantityReserved,
        available: stock.quantityOnHand - stock.quantityReserved,
        reorderLevel: stock.item.reorderLevel,
        averageCostMinor: query.report === 'STOCK_VALUATION' ? stock.averageCostMinor : undefined,
        totalValueMinor: query.report === 'STOCK_VALUATION' ? stock.totalValueMinor : undefined,
      })),
      summary: {
        items: filtered.length,
        quantityOnHand: filtered.reduce((sum, stock) => sum + stock.quantityOnHand, 0),
        totalValueMinor:
          query.report === 'STOCK_VALUATION'
            ? filtered.reduce((sum, stock) => sum + stock.totalValueMinor, 0)
            : undefined,
      },
    };
  }

  if (query.report === 'STOCK_MOVEMENTS') {
    const movements = await withSqliteRetry(() =>
      prisma.inventoryMovement.findMany({
        where: {
          ...base,
          ...(query.warehouseId
            ? {
                OR: [
                  { sourceWarehouseId: query.warehouseId },
                  { destinationWarehouseId: query.warehouseId },
                ],
              }
            : {}),
          ...(query.itemId ? { itemId: query.itemId } : {}),
          ...(dateFilter ? { movementDate: dateFilter } : {}),
        },
        include: { item: true, sourceWarehouse: true, destinationWarehouse: true },
        orderBy: { movementDate: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: movements.map((movement) => ({
        reference: movement.reference,
        movementType: movement.movementType,
        direction: movement.direction,
        itemCode: movement.item.code,
        quantity: movement.quantity,
        sourceWarehouse: movement.sourceWarehouse?.code ?? '',
        destinationWarehouse: movement.destinationWarehouse?.code ?? '',
        movementDate: movement.movementDate.toISOString(),
        unitCostMinor: movement.unitCostMinor,
        totalCostMinor: movement.totalCostMinor,
        status: movement.status,
      })),
      summary: { movements: movements.length },
    };
  }

  if (query.report === 'PROCUREMENT_SUMMARY') {
    const orders = await withSqliteRetry(() =>
      prisma.purchaseOrder.findMany({
        where: {
          ...base,
          ...(query.status ? { status: query.status } : {}),
          ...(query.supplierId ? { supplierId: query.supplierId } : {}),
          ...(dateFilter ? { orderDate: dateFilter } : {}),
        },
        include: { supplier: true },
        orderBy: { orderDate: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: orders.map((order) => ({
        poNumber: order.poNumber,
        supplier: order.supplier.nameEn,
        orderDate: order.orderDate.toISOString(),
        expectedDate: order.expectedDate?.toISOString() ?? '',
        status: order.status,
        currencyCode: order.currencyCode,
        subtotalMinor: order.subtotalMinor,
        discountMinor: order.discountMinor,
        additionalCostMinor: order.additionalCostMinor,
        totalMinor: order.totalMinor,
      })),
      summary: {
        orders: orders.length,
        totalMinor: orders.reduce((sum, order) => sum + order.totalMinor, 0),
      },
    };
  }

  if (query.report === 'SUPPLIER_PERFORMANCE') {
    const suppliers = await withSqliteRetry(() =>
      prisma.supplier.findMany({
        where: { ...base, ...(query.supplierId ? { id: query.supplierId } : {}) },
        include: { purchaseOrders: { include: { receipts: { where: { status: 'POSTED' } } } } },
        orderBy: { code: 'asc' },
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: suppliers.map((supplier) => {
        const postedReceipts = supplier.purchaseOrders.flatMap((order) => order.receipts);
        const delays = supplier.purchaseOrders
          .filter((order) => order.expectedDate)
          .flatMap((order) =>
            order.receipts
              .filter((receipt) => receipt.status === 'POSTED')
              .map((receipt) =>
                Math.round(
                  (receipt.receivedDate.getTime() - order.expectedDate!.getTime()) / 86_400_000,
                ),
              ),
          );
        return {
          supplierCode: supplier.code,
          supplierName: supplier.nameEn,
          status: supplier.isActive ? 'ACTIVE' : 'INACTIVE',
          purchaseOrders: supplier.purchaseOrders.length,
          postedReceipts: postedReceipts.length,
          totalOrderedMinor: supplier.purchaseOrders.reduce(
            (sum, order) => sum + order.totalMinor,
            0,
          ),
          averageReceiptDelayDays:
            delays.length > 0
              ? Math.round(delays.reduce((sum, value) => sum + value, 0) / delays.length)
              : null,
          lateReceipts: delays.filter((value) => value > 0).length,
        };
      }),
      summary: { suppliers: suppliers.length },
    };
  }

  if (query.report === 'REQUISITION_STATUS') {
    const requisitions = await withSqliteRetry(() =>
      prisma.purchaseRequisition.findMany({
        where: {
          ...base,
          ...(query.status ? { status: query.status } : {}),
          ...(dateFilter ? { requestDate: dateFilter } : {}),
        },
        include: { requestingEmployee: true, department: true },
        orderBy: { requestDate: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: requisitions.map((requisition) => ({
        requestNumber: requisition.requestNumber,
        requestDate: requisition.requestDate.toISOString(),
        department: requisition.department?.nameEn ?? '',
        requester: requisition.requestingEmployee.nameEn,
        status: requisition.status,
        priority: requisition.priority,
        estimatedTotalMinor: requisition.estimatedTotalMinor,
      })),
      summary: { requisitions: requisitions.length },
    };
  }

  if (query.report === 'PURCHASE_ORDER_STATUS') {
    const orders = await withSqliteRetry(() =>
      prisma.purchaseOrder.findMany({
        where: {
          ...base,
          ...(query.status ? { status: query.status } : {}),
          ...(dateFilter ? { orderDate: dateFilter } : {}),
        },
        include: { supplier: true },
        orderBy: { orderDate: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: orders.map((order) => ({
        poNumber: order.poNumber,
        supplier: order.supplier.nameEn,
        orderDate: order.orderDate.toISOString(),
        status: order.status,
        totalMinor: order.totalMinor,
      })),
      summary: {
        orders: orders.length,
        totalMinor: orders.reduce((sum, order) => sum + order.totalMinor, 0),
      },
    };
  }

  if (query.report === 'STOCK_ISSUES') {
    const issues = await withSqliteRetry(() =>
      prisma.stockIssue.findMany({
        where: {
          ...base,
          ...(query.status ? { status: query.status } : {}),
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
        include: { requestingEmployee: true, department: true, warehouse: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: issues.map((issue) => ({
        issueNumber: issue.issueNumber,
        status: issue.status,
        warehouse: issue.warehouse.code,
        department: issue.department?.nameEn ?? '',
        requester: issue.requestingEmployee.nameEn,
        issuedAt: issue.issuedAt?.toISOString() ?? '',
      })),
      summary: { issues: issues.length },
    };
  }

  if (query.report === 'STOCK_TRANSFERS') {
    const transfers = await withSqliteRetry(() =>
      prisma.stockTransfer.findMany({
        where: {
          ...base,
          ...(query.status ? { status: query.status } : {}),
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
        include: { fromWarehouse: true, toWarehouse: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: transfers.map((transfer) => ({
        transferNumber: transfer.transferNumber,
        fromWarehouse: transfer.fromWarehouse.code,
        toWarehouse: transfer.toWarehouse.code,
        status: transfer.status,
        dispatchedAt: transfer.dispatchedAt?.toISOString() ?? '',
        receivedAt: transfer.receivedAt?.toISOString() ?? '',
      })),
      summary: { transfers: transfers.length },
    };
  }

  if (query.report === 'STOCK_ADJUSTMENTS') {
    const adjustments = await withSqliteRetry(() =>
      prisma.stockAdjustment.findMany({
        where: {
          ...base,
          ...(query.status ? { status: query.status } : {}),
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
        include: { warehouse: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: adjustments.map((adjustment) => ({
        adjustmentNumber: adjustment.adjustmentNumber,
        warehouse: adjustment.warehouse.code,
        type: adjustment.adjustmentType,
        reason: adjustment.reason,
        status: adjustment.status,
        postedAt: adjustment.postedAt?.toISOString() ?? '',
      })),
      summary: { adjustments: adjustments.length },
    };
  }

  if (query.report === 'ASSET_REGISTER') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.assetReportView);
    const assets = await withSqliteRetry(() =>
      prisma.fixedAsset.findMany({
        where: {
          ...base,
          ...(query.status ? { operationalStatus: query.status } : {}),
          ...(dateFilter ? { acquisitionDate: dateFilter } : {}),
        },
        include: { category: true, custodianEmployee: true, department: true, branch: true },
        orderBy: { assetNumber: 'asc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: assets.map((asset) => ({
        assetNumber: asset.assetNumber,
        nameEn: asset.nameEn,
        nameAr: asset.nameAr,
        category: asset.category.nameEn,
        branch: asset.branch.code,
        department: asset.department?.nameEn ?? '',
        custodian: asset.custodianEmployee?.nameEn ?? '',
        location: asset.location ?? '',
        acquisitionDate: asset.acquisitionDate.toISOString(),
        acquisitionCostMinor: asset.acquisitionCostMinor,
        currencyCode: asset.currencyCode,
        condition: asset.condition,
        operationalStatus: asset.operationalStatus,
      })),
      summary: {
        assets: assets.length,
        acquisitionCostMinor: assets.reduce((sum, asset) => sum + asset.acquisitionCostMinor, 0),
      },
    };
  }

  if (query.report === 'ASSET_MAINTENANCE_DUE') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.assetReportView);
    const dueDate = new Date(Date.now() + 30 * 86_400_000);
    const maintenance = await withSqliteRetry(() =>
      prisma.fixedAssetMaintenance.findMany({
        where: {
          ...base,
          OR: [
            { status: { in: ['REQUESTED', 'IN_PROGRESS'] } },
            { nextServiceDate: { lte: dueDate } },
          ],
        },
        include: { asset: true },
        orderBy: { nextServiceDate: 'asc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: maintenance.map((record) => ({
        assetNumber: record.asset.assetNumber,
        assetName: record.asset.nameEn,
        maintenanceType: record.maintenanceType,
        status: record.status,
        requestDate: record.requestDate.toISOString(),
        nextServiceDate: record.nextServiceDate?.toISOString() ?? '',
        serviceProvider: record.serviceProvider ?? '',
      })),
      summary: { records: maintenance.length },
    };
  }

  if (query.report === 'ASSET_DISPOSALS') {
    assertPermission(context, PROCUREMENT_PERMISSIONS.assetReportView);
    const disposals = await withSqliteRetry(() =>
      prisma.fixedAssetDisposal.findMany({
        where: {
          ...base,
          ...(query.status ? { status: query.status } : {}),
          ...(dateFilter ? { disposalDate: dateFilter } : {}),
        },
        include: { asset: true },
        orderBy: { disposalDate: 'desc' },
        take: 5000,
      }),
    );
    return {
      report: query.report,
      generatedAt,
      rows: disposals.map((disposal) => ({
        disposalNumber: disposal.disposalNumber,
        assetNumber: disposal.asset.assetNumber,
        assetName: disposal.asset.nameEn,
        reason: disposal.reason,
        disposalDate: disposal.disposalDate.toISOString(),
        disposalMethod: disposal.disposalMethod,
        proceedsMinor: disposal.proceedsMinor,
        status: disposal.status,
      })),
      summary: { disposals: disposals.length },
    };
  }

  throw procurementError(400, 'invalid_report', 'Unsupported report type');
}

export function reportToCsv(report: ProcurementReport): string {
  const headers = [...new Set(report.rows.flatMap((row) => Object.keys(row)))];
  const escape = (value: unknown) => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [
    headers.join(','),
    ...report.rows.map((row) => headers.map((header) => escape(row[header])).join(',')),
  ].join('\r\n');
}

export async function recordReportExport(
  context: AuthContext,
  branchId: string | null,
  report: string,
) {
  await recordProcurementEvent(prisma, {
    context,
    branchId,
    entityType: 'report',
    entityId: report,
    action: PROCUREMENT_AUDIT_ACTIONS.reportExported,
    details: { report },
  });
}
