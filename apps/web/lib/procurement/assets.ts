import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { PROCUREMENT_AUDIT_ACTIONS, PROCUREMENT_PERMISSIONS } from './constants';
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
  requireBranch,
} from './shared';

const assetInclude = {
  branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  category: true,
  supplier: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  purchaseOrder: { select: { id: true, poNumber: true } },
  warehouse: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  department: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  custodianEmployee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  vehicle: { select: { id: true, vehicleNumber: true, registrationPlate: true } },
} satisfies Prisma.FixedAssetInclude;

export async function listAssetCategories(context: AuthContext) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsView);
  return withSqliteRetry(() =>
    prisma.fixedAssetCategory.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: { code: 'asc' },
    }),
  );
}

export async function createAssetCategory(
  context: AuthContext,
  input: { code: string; nameEn: string; nameAr: string; isActive?: boolean },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsManage);
  const category = await withSqliteRetry(() =>
    prisma.fixedAssetCategory.create({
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
    entityType: 'fixed_asset_category',
    entityId: category.id,
    action: PROCUREMENT_AUDIT_ACTIONS.assetCategoryCreated,
  });
  return category;
}

export async function listFixedAssets(
  context: AuthContext,
  query: {
    branchId?: string;
    categoryId?: string;
    operationalStatus?: string;
    search?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.FixedAssetWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.operationalStatus ? { operationalStatus: query.operationalStatus } : {}),
    ...(query.search
      ? {
          OR: [
            { assetNumber: { contains: query.search } },
            { nameEn: { contains: query.search } },
            { nameAr: { contains: query.search } },
            { serialNumber: { contains: query.search } },
          ],
        }
      : {}),
    ...(query.from || query.to ? { acquisitionDate: dateRangeFilter(query.from, query.to) } : {}),
  };
  const [assets, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.fixedAsset.findMany({
        where,
        include: assetInclude,
        orderBy: { assetNumber: 'asc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.fixedAsset.count({ where })),
  ]);
  return { assets, total };
}

export async function getFixedAsset(context: AuthContext, assetId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsView);
  const asset = await withSqliteRetry(() =>
    prisma.fixedAsset.findFirst({
      where: { id: assetId, organizationId: context.user.organizationId },
      include: {
        ...assetInclude,
        assignments: {
          include: {
            previousCustodian: {
              select: { id: true, employeeNumber: true, nameEn: true, nameAr: true },
            },
            newCustodian: {
              select: { id: true, employeeNumber: true, nameEn: true, nameAr: true },
            },
            previousDepartment: { select: { id: true, code: true, nameEn: true, nameAr: true } },
            newDepartment: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          },
          orderBy: { effectiveDate: 'desc' },
        },
        maintenance: { orderBy: { requestDate: 'desc' } },
        disposals: { orderBy: { disposalDate: 'desc' } },
      },
    }),
  );
  if (!asset) throw procurementError(404, 'asset_not_found', 'Fixed asset was not found');
  await requireBranch(context, asset.branchId);
  return asset;
}

async function validateAssetReferences(
  context: AuthContext,
  input: {
    branchId: string;
    supplierId?: string | null;
    purchaseOrderId?: string | null;
    warehouseId?: string | null;
    departmentId?: string | null;
    custodianEmployeeId?: string | null;
    vehicleId?: string | null;
  },
) {
  const organizationId = context.user.organizationId;
  const checks: Array<Promise<unknown>> = [];
  if (input.supplierId)
    checks.push(
      prisma.supplier
        .findFirst({ where: { id: input.supplierId, organizationId, branchId: input.branchId } })
        .then((row) => {
          if (!row) throw procurementError(404, 'supplier_not_found', 'Supplier was not found');
        }),
    );
  if (input.purchaseOrderId)
    checks.push(
      prisma.purchaseOrder
        .findFirst({
          where: { id: input.purchaseOrderId, organizationId, branchId: input.branchId },
        })
        .then((row) => {
          if (!row)
            throw procurementError(404, 'purchase_order_not_found', 'Purchase order was not found');
        }),
    );
  if (input.warehouseId)
    checks.push(
      prisma.warehouse
        .findFirst({ where: { id: input.warehouseId, organizationId, branchId: input.branchId } })
        .then((row) => {
          if (!row) throw procurementError(404, 'warehouse_not_found', 'Warehouse was not found');
        }),
    );
  if (input.departmentId)
    checks.push(
      prisma.hrDepartment
        .findFirst({ where: { id: input.departmentId, organizationId, branchId: input.branchId } })
        .then((row) => {
          if (!row) throw procurementError(404, 'department_not_found', 'Department was not found');
        }),
    );
  if (input.custodianEmployeeId)
    checks.push(
      prisma.hrEmployee
        .findFirst({
          where: { id: input.custodianEmployeeId, organizationId, branchId: input.branchId },
        })
        .then((row) => {
          if (!row)
            throw procurementError(404, 'employee_not_found', 'Custodian employee was not found');
        }),
    );
  if (input.vehicleId)
    checks.push(
      prisma.transportationVehicle
        .findFirst({ where: { id: input.vehicleId, organizationId, branchId: input.branchId } })
        .then((row) => {
          if (!row) throw procurementError(404, 'vehicle_not_found', 'Vehicle was not found');
        }),
    );
  await Promise.all(checks);
}

export async function createFixedAsset(
  context: AuthContext,
  input: {
    branchId: string;
    assetNumber?: string | null;
    nameEn: string;
    nameAr: string;
    categoryId: string;
    manufacturer?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    acquisitionDate: Date;
    acquisitionCost: string;
    currencyCode: string;
    supplierId?: string | null;
    purchaseOrderId?: string | null;
    warehouseId?: string | null;
    location?: string | null;
    departmentId?: string | null;
    custodianEmployeeId?: string | null;
    condition?: string;
    operationalStatus?: string;
    warrantyStart?: Date | null;
    warrantyEnd?: Date | null;
    notes?: string | null;
    vehicleId?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsManage);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const [category, setting, currency] = await Promise.all([
    withSqliteRetry(() =>
      prisma.fixedAssetCategory.findFirst({ where: { id: input.categoryId, organizationId } }),
    ),
    getProcurementSetting(context, input.branchId),
    getCurrencyMetadata(prisma, organizationId, input.currencyCode),
  ]);
  if (!category)
    throw procurementError(404, 'asset_category_not_found', 'Asset category was not found');
  await validateAssetReferences(context, input);
  const acquisitionCostMinor = parseAmount(input.acquisitionCost, currency.precision);
  const asset = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const assetNumber =
        input.assetNumber?.trim() ||
        (await nextProcurementNumber(tx, {
          organizationId,
          branchId: input.branchId,
          key: 'fixed_asset',
          prefix: setting.assetPrefix,
        }));
      return tx.fixedAsset.create({
        data: {
          organizationId,
          branchId: input.branchId,
          assetNumber,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          categoryId: input.categoryId,
          manufacturer: input.manufacturer ?? null,
          model: input.model ?? null,
          serialNumber: input.serialNumber ?? null,
          acquisitionDate: input.acquisitionDate,
          acquisitionCostMinor,
          currencyCode: input.currencyCode,
          supplierId: input.supplierId ?? null,
          purchaseOrderId: input.purchaseOrderId ?? null,
          warehouseId: input.warehouseId ?? null,
          location: input.location ?? null,
          departmentId: input.departmentId ?? null,
          custodianEmployeeId: input.custodianEmployeeId ?? null,
          condition: input.condition ?? 'GOOD',
          operationalStatus: input.operationalStatus ?? 'IN_USE',
          warrantyStart: input.warrantyStart ?? null,
          warrantyEnd: input.warrantyEnd ?? null,
          notes: input.notes ?? null,
          vehicleId: input.vehicleId ?? null,
          createdBy: context.user.id,
        },
        include: assetInclude,
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: asset.branchId,
    entityType: 'fixed_asset',
    entityId: asset.id,
    action: PROCUREMENT_AUDIT_ACTIONS.assetCreated,
  });
  return asset;
}

export async function updateFixedAsset(
  context: AuthContext,
  assetId: string,
  input: {
    nameEn?: string;
    nameAr?: string;
    categoryId?: string;
    manufacturer?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    location?: string | null;
    condition?: string;
    operationalStatus?: string;
    warrantyStart?: Date | null;
    warrantyEnd?: Date | null;
    notes?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsManage);
  const existing = await withSqliteRetry(() =>
    prisma.fixedAsset.findFirst({
      where: { id: assetId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw procurementError(404, 'asset_not_found', 'Fixed asset was not found');
  await requireBranch(context, existing.branchId);
  const asset = await withSqliteRetry(() =>
    prisma.fixedAsset.update({
      where: { id: existing.id },
      data: {
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        categoryId: input.categoryId,
        manufacturer: input.manufacturer,
        model: input.model,
        serialNumber: input.serialNumber,
        location: input.location,
        condition: input.condition,
        operationalStatus: input.operationalStatus,
        warrantyStart: input.warrantyStart,
        warrantyEnd: input.warrantyEnd,
        notes: input.notes,
        updatedBy: context.user.id,
      },
      include: assetInclude,
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: asset.branchId,
    entityType: 'fixed_asset',
    entityId: asset.id,
    action: PROCUREMENT_AUDIT_ACTIONS.assetUpdated,
  });
  return asset;
}

export async function assignFixedAsset(
  context: AuthContext,
  assetId: string,
  input: {
    assignmentType: 'ASSIGN' | 'TRANSFER' | 'RETURN' | 'TEMPORARY' | 'LOSS' | 'DAMAGE';
    newCustodianId?: string | null;
    newLocation?: string | null;
    newDepartmentId?: string | null;
    effectiveDate: Date;
    reason: string;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsAssign);
  const asset = await withSqliteRetry(() =>
    prisma.fixedAsset.findFirst({
      where: { id: assetId, organizationId: context.user.organizationId },
    }),
  );
  if (!asset) throw procurementError(404, 'asset_not_found', 'Fixed asset was not found');
  await requireBranch(context, asset.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.fixedAssetAssignment.create({
        data: {
          organizationId: asset.organizationId,
          branchId: asset.branchId,
          assetId: asset.id,
          assignmentType: input.assignmentType,
          previousCustodianId: asset.custodianEmployeeId,
          newCustodianId: input.newCustodianId ?? null,
          previousLocation: asset.location,
          newLocation: input.newLocation ?? null,
          previousDepartmentId: asset.departmentId,
          newDepartmentId: input.newDepartmentId ?? null,
          effectiveDate: input.effectiveDate,
          reason: input.reason,
          createdBy: context.user.id,
        },
      });
      const result = await tx.fixedAsset.update({
        where: { id: asset.id },
        data: {
          custodianEmployeeId: input.newCustodianId ?? null,
          location: input.newLocation ?? null,
          departmentId: input.newDepartmentId ?? null,
          operationalStatus: input.assignmentType === 'LOSS' ? 'LOST' : asset.operationalStatus,
          condition: input.assignmentType === 'DAMAGE' ? 'DAMAGED' : asset.condition,
          updatedBy: context.user.id,
        },
        include: assetInclude,
      });
      await recordProcurementEvent(tx, {
        context,
        branchId: asset.branchId,
        entityType: 'fixed_asset',
        entityId: asset.id,
        action: PROCUREMENT_AUDIT_ACTIONS.assetAssigned,
        reason: input.reason,
        details: {
          assignmentType: input.assignmentType,
          previousCustodianId: asset.custodianEmployeeId,
          newCustodianId: input.newCustodianId ?? null,
        },
      });
      return result;
    }),
  );
}

export async function listAssetMaintenance(context: AuthContext, assetId?: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsView);
  const branchIds = await accessibleBranchIds(context);
  return withSqliteRetry(() =>
    prisma.fixedAssetMaintenance.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(assetId ? { assetId } : {}),
      },
      include: { asset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } } },
      orderBy: { requestDate: 'desc' },
      take: 500,
    }),
  );
}

export async function createAssetMaintenance(
  context: AuthContext,
  assetId: string,
  input: {
    maintenanceType: string;
    status?: string;
    requestDate: Date;
    workPerformed?: string | null;
    serviceProvider?: string | null;
    cost?: string | null;
    currencyCode?: string | null;
    startDate?: Date | null;
    completionDate?: Date | null;
    nextServiceDate?: Date | null;
    warrantyClaim?: boolean;
    notes?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsMaintain);
  const asset = await withSqliteRetry(() =>
    prisma.fixedAsset.findFirst({
      where: { id: assetId, organizationId: context.user.organizationId },
    }),
  );
  if (!asset) throw procurementError(404, 'asset_not_found', 'Fixed asset was not found');
  await requireBranch(context, asset.branchId);
  const currency = input.currencyCode
    ? await getCurrencyMetadata(prisma, context.user.organizationId, input.currencyCode)
    : null;
  const costMinor = input.cost && currency ? parseAmount(input.cost, currency.precision) : null;
  const record = await withSqliteRetry(() =>
    prisma.fixedAssetMaintenance.create({
      data: {
        organizationId: asset.organizationId,
        branchId: asset.branchId,
        assetId: asset.id,
        maintenanceType: input.maintenanceType,
        status: input.status ?? 'REQUESTED',
        requestDate: input.requestDate,
        workPerformed: input.workPerformed ?? null,
        serviceProvider: input.serviceProvider ?? null,
        costMinor,
        currencyCode: input.currencyCode ?? null,
        startDate: input.startDate ?? null,
        completionDate: input.completionDate ?? null,
        nextServiceDate: input.nextServiceDate ?? null,
        warrantyClaim: input.warrantyClaim ?? false,
        notes: input.notes ?? null,
        createdBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: asset.branchId,
    entityType: 'fixed_asset_maintenance',
    entityId: record.id,
    action: PROCUREMENT_AUDIT_ACTIONS.assetMaintenanceRecorded,
  });
  return record;
}

export async function listAssetAudits(context: AuthContext) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsView);
  const branchIds = await accessibleBranchIds(context);
  return withSqliteRetry(() =>
    prisma.fixedAssetAuditSession.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: {
        lines: {
          include: {
            asset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } },
          },
        },
      },
      orderBy: { auditDate: 'desc' },
      take: 100,
    }),
  );
}

export async function createAssetAudit(
  context: AuthContext,
  input: { branchId: string; auditDate: Date; notes?: string | null; assetIds: string[] },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsAudit);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const assets = await withSqliteRetry(() =>
    prisma.fixedAsset.findMany({
      where: {
        organizationId,
        branchId: input.branchId,
        id: { in: input.assetIds },
        operationalStatus: { notIn: ['DISPOSED', 'RETIRED'] },
      },
    }),
  );
  const session = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const auditNumber = await nextProcurementNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'asset_audit',
        prefix: 'AUD',
      });
      return tx.fixedAssetAuditSession.create({
        data: {
          organizationId,
          branchId: input.branchId,
          auditNumber,
          auditDate: input.auditDate,
          notes: input.notes ?? null,
          createdBy: context.user.id,
          lines: {
            create: assets.map((asset) => ({
              organizationId,
              branchId: input.branchId,
              assetId: asset.id,
              expectedStatus: asset.operationalStatus,
              expectedLocation: asset.location,
            })),
          },
        },
        include: {
          lines: {
            include: {
              asset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } },
            },
          },
        },
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: session.branchId,
    entityType: 'fixed_asset_audit_session',
    entityId: session.id,
    action: PROCUREMENT_AUDIT_ACTIONS.assetAuditCreated,
  });
  return session;
}

export async function recordAssetAudit(
  context: AuthContext,
  sessionId: string,
  input: {
    lines: Array<{
      lineId: string;
      present: boolean;
      actualStatus?: string | null;
      actualLocation?: string | null;
      notes?: string | null;
    }>;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsAudit);
  const session = await withSqliteRetry(() =>
    prisma.fixedAssetAuditSession.findFirst({
      where: { id: sessionId, organizationId: context.user.organizationId },
      include: { lines: true },
    }),
  );
  if (!session) throw procurementError(404, 'audit_not_found', 'Asset audit was not found');
  await requireBranch(context, session.branchId);
  if (session.status !== 'DRAFT')
    throw procurementError(409, 'invalid_status', 'This audit is not editable');
  const lineById = new Map(session.lines.map((line) => [line.id, line]));
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      for (const line of input.lines) {
        const existing = lineById.get(line.lineId);
        if (!existing) throw procurementError(400, 'invalid_line', 'Audit line was not found');
        await tx.fixedAssetAuditLine.update({
          where: { id: existing.id },
          data: {
            present: line.present,
            actualStatus: line.actualStatus ?? null,
            actualLocation: line.actualLocation ?? null,
            variance:
              line.present && line.actualStatus === existing.expectedStatus
                ? null
                : line.present
                  ? 'STATUS_OR_LOCATION_CHANGED'
                  : 'MISSING',
            notes: line.notes ?? null,
          },
        });
      }
      return tx.fixedAssetAuditSession.update({
        where: { id: session.id },
        data: { status: 'PENDING_REVIEW' },
        include: { lines: { include: { asset: true } } },
      });
    }),
  );
}

export async function transitionAssetAudit(
  context: AuthContext,
  sessionId: string,
  action: 'APPROVE' | 'CANCEL',
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsAudit);
  const session = await withSqliteRetry(() =>
    prisma.fixedAssetAuditSession.findFirst({
      where: { id: sessionId, organizationId: context.user.organizationId },
    }),
  );
  if (!session) throw procurementError(404, 'audit_not_found', 'Asset audit was not found');
  await requireBranch(context, session.branchId);
  if (action === 'APPROVE') {
    if (session.status !== 'PENDING_REVIEW')
      throw procurementError(409, 'invalid_status', 'Invalid audit status');
    if (session.createdBy === context.user.id)
      throw procurementError(
        403,
        'separation_of_duties',
        'You cannot approve your own asset audit',
      );
    const result = await withSqliteRetry(() =>
      prisma.fixedAssetAuditSession.updateMany({
        where: { id: session.id, status: 'PENDING_REVIEW' },
        data: { status: 'APPROVED', approvedBy: context.user.id, approvedAt: new Date() },
      }),
    );
    if (result.count !== 1) throw procurementError(409, 'invalid_status', 'Invalid audit status');
    await recordProcurementEvent(prisma, {
      context,
      branchId: session.branchId,
      entityType: 'fixed_asset_audit_session',
      entityId: session.id,
      action: PROCUREMENT_AUDIT_ACTIONS.assetAuditApproved,
    });
    return withSqliteRetry(() =>
      prisma.fixedAssetAuditSession.findUniqueOrThrow({
        where: { id: session.id },
        include: { lines: true },
      }),
    );
  }
  if (!['DRAFT', 'PENDING_REVIEW'].includes(session.status))
    throw procurementError(409, 'invalid_status', 'Invalid audit status');
  const result = await withSqliteRetry(() =>
    prisma.fixedAssetAuditSession.updateMany({
      where: { id: session.id, status: session.status },
      data: { status: 'CANCELLED' },
    }),
  );
  if (result.count !== 1) throw procurementError(409, 'invalid_status', 'Invalid audit status');
  return withSqliteRetry(() =>
    prisma.fixedAssetAuditSession.findUniqueOrThrow({
      where: { id: session.id },
      include: { lines: true },
    }),
  );
}

export async function listAssetDisposals(context: AuthContext) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsView);
  const branchIds = await accessibleBranchIds(context);
  return withSqliteRetry(() =>
    prisma.fixedAssetDisposal.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { asset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } } },
      orderBy: { disposalDate: 'desc' },
      take: 200,
    }),
  );
}

export async function createAssetDisposal(
  context: AuthContext,
  assetId: string,
  input: {
    reason: string;
    disposalDate: Date;
    disposalMethod: string;
    proceeds?: string | null;
    currencyCode?: string | null;
    notes?: string | null;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsDispose);
  const asset = await withSqliteRetry(() =>
    prisma.fixedAsset.findFirst({
      where: { id: assetId, organizationId: context.user.organizationId },
    }),
  );
  if (!asset) throw procurementError(404, 'asset_not_found', 'Fixed asset was not found');
  await requireBranch(context, asset.branchId);
  if (['DISPOSED', 'RETIRED'].includes(asset.operationalStatus))
    throw procurementError(409, 'already_disposed', 'This asset is already disposed');
  const currency = input.currencyCode
    ? await getCurrencyMetadata(prisma, context.user.organizationId, input.currencyCode)
    : null;
  const proceedsMinor =
    input.proceeds && currency ? parseAmount(input.proceeds, currency.precision) : null;
  const disposal = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const disposalNumber = await nextProcurementNumber(tx, {
        organizationId: asset.organizationId,
        branchId: asset.branchId,
        key: 'asset_disposal',
        prefix: 'DSP',
      });
      return tx.fixedAssetDisposal.create({
        data: {
          organizationId: asset.organizationId,
          branchId: asset.branchId,
          assetId: asset.id,
          disposalNumber,
          reason: input.reason,
          disposalDate: input.disposalDate,
          disposalMethod: input.disposalMethod,
          proceedsMinor,
          currencyCode: input.currencyCode ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: asset.branchId,
    entityType: 'fixed_asset_disposal',
    entityId: disposal.id,
    action: PROCUREMENT_AUDIT_ACTIONS.assetDisposalCreated,
  });
  return disposal;
}

export async function transitionAssetDisposal(
  context: AuthContext,
  disposalId: string,
  action: 'APPROVE' | 'COMPLETE' | 'CANCEL',
  reason?: string | null,
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.assetsDispose);
  const disposal = await withSqliteRetry(() =>
    prisma.fixedAssetDisposal.findFirst({
      where: { id: disposalId, organizationId: context.user.organizationId },
      include: { asset: true },
    }),
  );
  if (!disposal) throw procurementError(404, 'disposal_not_found', 'Asset disposal was not found');
  await requireBranch(context, disposal.branchId);
  if (action === 'APPROVE') {
    if (disposal.status !== 'PENDING_APPROVAL')
      throw procurementError(409, 'invalid_status', 'Invalid disposal status');
    if (disposal.createdBy === context.user.id)
      throw procurementError(403, 'separation_of_duties', 'You cannot approve your own disposal');
    const result = await withSqliteRetry(() =>
      prisma.fixedAssetDisposal.updateMany({
        where: { id: disposal.id, status: 'PENDING_APPROVAL' },
        data: { status: 'APPROVED', approvedBy: context.user.id, approvedAt: new Date() },
      }),
    );
    if (result.count !== 1)
      throw procurementError(409, 'invalid_status', 'Invalid disposal status');
    return withSqliteRetry(() =>
      prisma.fixedAssetDisposal.findUniqueOrThrow({ where: { id: disposal.id } }),
    );
  }
  if (action === 'COMPLETE') {
    if (disposal.status !== 'APPROVED')
      throw procurementError(409, 'invalid_status', 'Invalid disposal status');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const lock = await tx.fixedAssetDisposal.updateMany({
          where: { id: disposal.id, status: 'APPROVED' },
          data: { status: 'COMPLETED' },
        });
        if (lock.count !== 1)
          throw procurementError(
            409,
            'concurrent_update',
            'The disposal changed; reload and try again',
          );
        await tx.fixedAsset.update({
          where: { id: disposal.assetId },
          data: {
            operationalStatus: 'DISPOSED',
            condition: 'DAMAGED',
            custodianEmployeeId: null,
            updatedBy: context.user.id,
          },
        });
        await recordProcurementEvent(tx, {
          context,
          branchId: disposal.branchId,
          entityType: 'fixed_asset_disposal',
          entityId: disposal.id,
          action: PROCUREMENT_AUDIT_ACTIONS.assetDisposalApproved,
          fromStatus: disposal.status,
          toStatus: 'COMPLETED',
          reason: reason ?? null,
        });
        return tx.fixedAssetDisposal.findUniqueOrThrow({ where: { id: disposal.id } });
      }),
    );
  }
  if (disposal.status === 'COMPLETED')
    throw procurementError(409, 'invalid_status', 'Completed disposal cannot be cancelled');
  const result = await withSqliteRetry(() =>
    prisma.fixedAssetDisposal.updateMany({
      where: { id: disposal.id, status: disposal.status },
      data: { status: 'CANCELLED' },
    }),
  );
  if (result.count !== 1) throw procurementError(409, 'invalid_status', 'Invalid disposal status');
  return withSqliteRetry(() =>
    prisma.fixedAssetDisposal.findUniqueOrThrow({ where: { id: disposal.id } }),
  );
}
