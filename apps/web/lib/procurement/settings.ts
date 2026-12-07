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
  pageParams,
  procurementError,
  recordProcurementEvent,
  requireBranch,
} from './shared';

export async function getProcurementSettings(context: AuthContext, branchId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.settingsManage);
  return getProcurementSetting(context, branchId);
}

export async function updateProcurementSettings(
  context: AuthContext,
  input: {
    branchId: string;
    currencyCode: string;
    requisitionPrefix?: string;
    quotationPrefix?: string;
    purchaseOrderPrefix?: string;
    receiptPrefix?: string;
    issuePrefix?: string;
    transferPrefix?: string;
    adjustmentPrefix?: string;
    stockCountPrefix?: string;
    assetPrefix?: string;
    requireSeparateApprover?: boolean;
    allowPartialReceipts?: boolean;
    allowExcessReceipts?: boolean;
    allowNegativeStock?: boolean;
    maxRequisitionValueMinor?: number | null;
    maxPurchaseOrderValueMinor?: number | null;
    notes?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.settingsManage);
  await requireBranch(context, input.branchId);
  const enabled = await withSqliteRetry(() =>
    prisma.organizationCurrency.findFirst({
      where: {
        organizationId: context.user.organizationId,
        currencyCode: input.currencyCode,
        isEnabled: true,
      },
      select: { currencyCode: true },
    }),
  );
  if (!enabled) throw procurementError(400, 'currency_not_enabled', 'Currency is not enabled');
  const existing = await getProcurementSetting(context, input.branchId);
  const updated = await withSqliteRetry(() =>
    prisma.procurementSetting.update({
      where: { id: existing.id },
      data: {
        currencyCode: input.currencyCode,
        requisitionPrefix: input.requisitionPrefix,
        quotationPrefix: input.quotationPrefix,
        purchaseOrderPrefix: input.purchaseOrderPrefix,
        receiptPrefix: input.receiptPrefix,
        issuePrefix: input.issuePrefix,
        transferPrefix: input.transferPrefix,
        adjustmentPrefix: input.adjustmentPrefix,
        stockCountPrefix: input.stockCountPrefix,
        assetPrefix: input.assetPrefix,
        requireSeparateApprover: input.requireSeparateApprover,
        allowPartialReceipts: input.allowPartialReceipts,
        allowExcessReceipts: input.allowExcessReceipts,
        allowNegativeStock: input.allowNegativeStock,
        maxRequisitionValueMinor: input.maxRequisitionValueMinor,
        maxPurchaseOrderValueMinor: input.maxPurchaseOrderValueMinor,
        notes: input.notes,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: input.branchId,
    entityType: 'procurement_setting',
    entityId: updated.id,
    action: PROCUREMENT_AUDIT_ACTIONS.settingsConfigured,
    details: { currencyCode: input.currencyCode },
  });
  return updated;
}

export async function listInventoryCategories(context: AuthContext) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemView);
  return withSqliteRetry(() =>
    prisma.inventoryCategory.findMany({
      where: { organizationId: context.user.organizationId },
      include: { parent: { select: { id: true, code: true, nameEn: true, nameAr: true } } },
      orderBy: [{ parentId: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createInventoryCategory(
  context: AuthContext,
  input: {
    code: string;
    nameEn: string;
    nameAr: string;
    parentId?: string | null;
    itemType?: string | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemManage);
  const organizationId = context.user.organizationId;
  const parentId = input.parentId;
  if (parentId) {
    const parent = await withSqliteRetry(() =>
      prisma.inventoryCategory.findFirst({
        where: { id: parentId, organizationId },
        select: { id: true },
      }),
    );
    if (!parent) throw procurementError(404, 'category_not_found', 'Parent category was not found');
  }
  const category = await withSqliteRetry(() =>
    prisma.inventoryCategory.create({
      data: {
        organizationId,
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        parentId: input.parentId ?? null,
        itemType: input.itemType ?? null,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: null,
    entityType: 'inventory_category',
    entityId: category.id,
    action: PROCUREMENT_AUDIT_ACTIONS.categoryCreated,
  });
  return category;
}

export async function updateInventoryCategory(
  context: AuthContext,
  input: {
    id: string;
    code?: string;
    nameEn?: string;
    nameAr?: string;
    parentId?: string | null;
    itemType?: string | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemManage);
  const organizationId = context.user.organizationId;
  const existing = await withSqliteRetry(() =>
    prisma.inventoryCategory.findFirst({ where: { id: input.id, organizationId } }),
  );
  if (!existing) throw procurementError(404, 'category_not_found', 'Category was not found');
  if (input.parentId === input.id)
    throw procurementError(400, 'invalid_parent', 'A category cannot be its own parent');
  const category = await withSqliteRetry(() =>
    prisma.inventoryCategory.update({
      where: { id: existing.id },
      data: {
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        parentId: input.parentId,
        itemType: input.itemType,
        isActive: input.isActive,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: null,
    entityType: 'inventory_category',
    entityId: category.id,
    action: PROCUREMENT_AUDIT_ACTIONS.categoryUpdated,
  });
  return category;
}

export async function listInventoryUnits(context: AuthContext) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemView);
  return withSqliteRetry(() =>
    prisma.inventoryUnit.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: { code: 'asc' },
    }),
  );
}

export async function createInventoryUnit(
  context: AuthContext,
  input: { code: string; nameEn: string; nameAr: string; isActive?: boolean },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemManage);
  const unit = await withSqliteRetry(() =>
    prisma.inventoryUnit.create({
      data: {
        organizationId: context.user.organizationId,
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: null,
    entityType: 'inventory_unit',
    entityId: unit.id,
    action: PROCUREMENT_AUDIT_ACTIONS.unitCreated,
  });
  return unit;
}

export async function updateInventoryUnit(
  context: AuthContext,
  input: { id: string; code?: string; nameEn?: string; nameAr?: string; isActive?: boolean },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemManage);
  const existing = await withSqliteRetry(() =>
    prisma.inventoryUnit.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw procurementError(404, 'unit_not_found', 'Unit was not found');
  const unit = await withSqliteRetry(() =>
    prisma.inventoryUnit.update({
      where: { id: existing.id },
      data: {
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        isActive: input.isActive,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: null,
    entityType: 'inventory_unit',
    entityId: unit.id,
    action: PROCUREMENT_AUDIT_ACTIONS.unitUpdated,
  });
  return unit;
}

export async function listInventoryItems(
  context: AuthContext,
  query: { search?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemView);
  const organizationId = context.user.organizationId;
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.InventoryItemWhereInput = {
    organizationId,
    ...(query.search
      ? {
          OR: [
            { code: { contains: query.search } },
            { nameEn: { contains: query.search } },
            { nameAr: { contains: query.search } },
            { barcode: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.inventoryItem.findMany({
        where,
        include: { category: true, unit: true },
        orderBy: { code: 'asc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.inventoryItem.count({ where })),
  ]);
  return { items, total };
}

export async function createInventoryItem(
  context: AuthContext,
  input: {
    code: string;
    nameEn: string;
    nameAr: string;
    categoryId: string;
    unitId: string;
    description?: string | null;
    manufacturer?: string | null;
    model?: string | null;
    barcode?: string | null;
    trackingType?: string;
    reorderLevel?: number;
    maximumLevel?: number | null;
    reorderQuantity?: number;
    defaultUnitCostMinor?: number;
    currencyCode?: string | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemManage);
  const organizationId = context.user.organizationId;
  const [category, unit] = await Promise.all([
    withSqliteRetry(() =>
      prisma.inventoryCategory.findFirst({ where: { id: input.categoryId, organizationId } }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryUnit.findFirst({ where: { id: input.unitId, organizationId } }),
    ),
  ]);
  if (!category) throw procurementError(404, 'category_not_found', 'Category was not found');
  if (!unit) throw procurementError(404, 'unit_not_found', 'Unit was not found');
  const item = await withSqliteRetry(() =>
    prisma.inventoryItem.create({
      data: {
        organizationId,
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        categoryId: input.categoryId,
        unitId: input.unitId,
        description: input.description ?? null,
        manufacturer: input.manufacturer ?? null,
        model: input.model ?? null,
        barcode: input.barcode ?? null,
        trackingType: input.trackingType ?? 'CONSUMABLE',
        reorderLevel: input.reorderLevel ?? 0,
        maximumLevel: input.maximumLevel ?? null,
        reorderQuantity: input.reorderQuantity ?? 0,
        defaultUnitCostMinor: input.defaultUnitCostMinor ?? 0,
        currencyCode: input.currencyCode ?? null,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: null,
    entityType: 'inventory_item',
    entityId: item.id,
    action: PROCUREMENT_AUDIT_ACTIONS.itemCreated,
  });
  return item;
}

export async function updateInventoryItem(
  context: AuthContext,
  input: {
    id: string;
    code?: string;
    nameEn?: string;
    nameAr?: string;
    categoryId?: string;
    unitId?: string;
    description?: string | null;
    manufacturer?: string | null;
    model?: string | null;
    barcode?: string | null;
    trackingType?: string;
    reorderLevel?: number;
    maximumLevel?: number | null;
    reorderQuantity?: number;
    defaultUnitCostMinor?: number;
    currencyCode?: string | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.itemManage);
  const organizationId = context.user.organizationId;
  const existing = await withSqliteRetry(() =>
    prisma.inventoryItem.findFirst({ where: { id: input.id, organizationId } }),
  );
  if (!existing) throw procurementError(404, 'item_not_found', 'Item was not found');
  const item = await withSqliteRetry(() =>
    prisma.inventoryItem.update({
      where: { id: existing.id },
      data: {
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        categoryId: input.categoryId,
        unitId: input.unitId,
        description: input.description,
        manufacturer: input.manufacturer,
        model: input.model,
        barcode: input.barcode,
        trackingType: input.trackingType,
        reorderLevel: input.reorderLevel,
        maximumLevel: input.maximumLevel,
        reorderQuantity: input.reorderQuantity,
        defaultUnitCostMinor: input.defaultUnitCostMinor,
        currencyCode: input.currencyCode,
        isActive: input.isActive,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: null,
    entityType: 'inventory_item',
    entityId: item.id,
    action: PROCUREMENT_AUDIT_ACTIONS.itemUpdated,
  });
  return item;
}

export async function listWarehouses(context: AuthContext, query: { branchId?: string } = {}) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.warehouseView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.warehouse.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: {
        branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        responsibleEmployee: {
          select: { id: true, employeeNumber: true, nameEn: true, nameAr: true },
        },
        locations: { where: { isActive: true }, orderBy: { code: 'asc' } },
      },
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createWarehouse(
  context: AuthContext,
  input: {
    branchId: string;
    code: string;
    nameEn: string;
    nameAr: string;
    location?: string | null;
    responsibleEmployeeId?: string | null;
    status?: string;
    notes?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.warehouseManage);
  await requireBranch(context, input.branchId);
  const responsibleEmployeeId = input.responsibleEmployeeId;
  if (responsibleEmployeeId) {
    const employee = await withSqliteRetry(() =>
      prisma.hrEmployee.findFirst({
        where: {
          id: responsibleEmployeeId,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
        },
        select: { id: true },
      }),
    );
    if (!employee) throw procurementError(404, 'employee_not_found', 'Employee was not found');
  }
  const warehouse = await withSqliteRetry(() =>
    prisma.warehouse.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        location: input.location ?? null,
        responsibleEmployeeId: input.responsibleEmployeeId ?? null,
        status: input.status ?? 'ACTIVE',
        notes: input.notes ?? null,
        createdBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: warehouse.branchId,
    entityType: 'warehouse',
    entityId: warehouse.id,
    action: PROCUREMENT_AUDIT_ACTIONS.warehouseCreated,
  });
  return warehouse;
}

export async function updateWarehouse(
  context: AuthContext,
  input: {
    id: string;
    code?: string;
    nameEn?: string;
    nameAr?: string;
    location?: string | null;
    responsibleEmployeeId?: string | null;
    status?: string;
    notes?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.warehouseManage);
  const existing = await withSqliteRetry(() =>
    prisma.warehouse.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw procurementError(404, 'warehouse_not_found', 'Warehouse was not found');
  await requireBranch(context, existing.branchId);
  const warehouse = await withSqliteRetry(() =>
    prisma.warehouse.update({
      where: { id: existing.id },
      data: {
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        location: input.location,
        responsibleEmployeeId: input.responsibleEmployeeId,
        status: input.status,
        notes: input.notes,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: warehouse.branchId,
    entityType: 'warehouse',
    entityId: warehouse.id,
    action: PROCUREMENT_AUDIT_ACTIONS.warehouseUpdated,
  });
  return warehouse;
}

export async function createWarehouseLocation(
  context: AuthContext,
  input: { warehouseId: string; code: string; nameEn: string; nameAr: string; isActive?: boolean },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.warehouseManage);
  const warehouse = await withSqliteRetry(() =>
    prisma.warehouse.findFirst({
      where: { id: input.warehouseId, organizationId: context.user.organizationId },
    }),
  );
  if (!warehouse) throw procurementError(404, 'warehouse_not_found', 'Warehouse was not found');
  await requireBranch(context, warehouse.branchId);
  const location = await withSqliteRetry(() =>
    prisma.warehouseLocation.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: warehouse.branchId,
        warehouseId: warehouse.id,
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: location.branchId,
    entityType: 'warehouse_location',
    entityId: location.id,
    action: PROCUREMENT_AUDIT_ACTIONS.locationCreated,
  });
  return location;
}

export async function getProcurementDashboard(context: AuthContext, branchId?: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.dashboardView);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  const organizationId = context.user.organizationId;
  const [
    suppliers,
    items,
    warehouses,
    stocks,
    requisitions,
    purchaseOrders,
    receipts,
    openIssues,
    assets,
    maintenanceDue,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.supplier.count({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryItem.count({ where: { organizationId, isActive: true } }),
    ),
    withSqliteRetry(() =>
      prisma.warehouse.count({
        where: { organizationId, branchId: { in: branchIds }, status: 'ACTIVE' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryStock.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        include: { item: { select: { reorderLevel: true } } },
      }),
    ),
    withSqliteRetry(() =>
      prisma.purchaseRequisition.count({
        where: {
          organizationId,
          branchId: { in: branchIds },
          status: { in: ['SUBMITTED', 'UNDER_REVIEW'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.purchaseOrder.count({
        where: {
          organizationId,
          branchId: { in: branchIds },
          status: { in: ['PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIALLY_RECEIVED'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.goodsReceipt.count({
        where: { organizationId, branchId: { in: branchIds }, status: 'DRAFT' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.stockIssue.count({
        where: {
          organizationId,
          branchId: { in: branchIds },
          status: { in: ['SUBMITTED', 'APPROVED', 'PARTIALLY_ISSUED'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.fixedAsset.count({
        where: {
          organizationId,
          branchId: { in: branchIds },
          operationalStatus: { notIn: ['DISPOSED', 'RETIRED'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.fixedAssetMaintenance.count({
        where: {
          organizationId,
          branchId: { in: branchIds },
          status: { in: ['REQUESTED', 'IN_PROGRESS'] },
        },
      }),
    ),
  ]);
  return {
    suppliers,
    items,
    warehouses,
    lowStock: stocks.filter((stock) => stock.quantityOnHand <= stock.item.reorderLevel).length,
    stockValueMinor: stocks.reduce((sum, stock) => sum + stock.totalValueMinor, 0),
    pendingRequisitions: requisitions,
    openPurchaseOrders: purchaseOrders,
    draftReceipts: receipts,
    openIssues,
    activeAssets: assets,
    maintenanceDue,
  };
}

export async function getProcurementOptions(context: AuthContext) {
  const organizationId = context.user.organizationId;
  const branchIds = await accessibleBranchIds(context);
  const [
    organization,
    branches,
    employees,
    departments,
    categories,
    units,
    warehouses,
    items,
    suppliers,
    assetCategories,
    vehicles,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { baseCurrencyCode: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId, id: { in: branchIds }, isActive: true },
        select: { id: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.hrEmployee.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: {
          id: true,
          branchId: true,
          employeeNumber: true,
          nameEn: true,
          nameAr: true,
          departmentId: true,
        },
        orderBy: { employeeNumber: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.hrDepartment.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryCategory.findMany({
        where: { organizationId, isActive: true },
        select: { id: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryUnit.findMany({
        where: { organizationId, isActive: true },
        select: { id: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.warehouse.findMany({
        where: { organizationId, branchId: { in: branchIds }, status: 'ACTIVE' },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryItem.findMany({
        where: { organizationId, isActive: true },
        select: {
          id: true,
          code: true,
          nameEn: true,
          nameAr: true,
          unitId: true,
          defaultUnitCostMinor: true,
        },
        orderBy: { code: 'asc' },
        take: 1000,
      }),
    ),
    withSqliteRetry(() =>
      prisma.supplier.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.fixedAssetCategory.findMany({
        where: { organizationId, isActive: true },
        select: { id: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationVehicle.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        select: { id: true, branchId: true, vehicleNumber: true, registrationPlate: true },
        orderBy: { vehicleNumber: 'asc' },
        take: 500,
      }),
    ),
  ]);
  return {
    currencyCode: organization?.baseCurrencyCode ?? 'USD',
    branches,
    employees,
    departments,
    categories,
    units,
    warehouses,
    items,
    suppliers,
    assetCategories,
    vehicles,
  };
}
