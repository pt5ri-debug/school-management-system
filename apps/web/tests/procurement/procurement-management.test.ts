// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { ensureSecurityPermissions } from '@/lib/security/permissions';
import { PROCUREMENT_PERMISSIONS } from '@/lib/procurement/constants';
import {
  TEST_ORIGIN,
  authHeaders,
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  loginUser,
  type TestDatabase,
} from '../security/helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchAId: string;
let branchBId: string;
let adminContext: AuthContext;
let approverContext: AuthContext;
let limitedContext: AuthContext;
let adminUserId: string;
let employeeId: string;
let supplierId: string;
let categoryId: string;
let unitId: string;
let itemId: string;
let warehouseAId: string;
let warehouseBId: string;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

beforeAll(async () => {
  database = await createTestDatabase('procurement-management');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'procurement-management', 'MAIN');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'SECOND', nameEn: 'Second branch', nameAr: 'الفرع الثاني' },
  });
  branchBId = branchB.id;
  await ensureSecurityPermissions(prisma);
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  const approverRole = await createRole(
    prisma,
    organizationId,
    'procurement-approver',
    allPermissions.map((permission) => permission.code),
  );
  const limitedRole = await createRole(prisma, organizationId, 'procurement-limited', [
    PROCUREMENT_PERMISSIONS.itemView,
  ]);
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'proc-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminUserId = admin.id;
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'proc-approver@example.test',
    roleId: approverRole.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'proc-limited@example.test',
    roleId: limitedRole.id,
  });
  adminContext = await contextFor('proc-admin@example.test');
  approverContext = await contextFor('proc-approver@example.test');
  limitedContext = await contextFor('proc-limited@example.test');
  const status = await prisma.hrEmploymentStatus.create({
    data: {
      organizationId,
      code: 'ACTIVE',
      nameEn: 'Active',
      nameAr: 'نشط',
      category: 'ACTIVE',
      createdBy: adminUserId,
    },
  });
  const department = await prisma.hrDepartment.create({
    data: {
      organizationId,
      branchId: branchAId,
      code: 'OPS',
      nameEn: 'Operations',
      nameAr: 'العمليات',
      createdBy: adminUserId,
    },
  });
  const employee = await prisma.hrEmployee.create({
    data: {
      organizationId,
      branchId: branchAId,
      employeeNumber: 'EMP-100',
      nameEn: 'Store Keeper',
      nameAr: 'أمين المخزن',
      employmentStatusId: status.id,
      departmentId: department.id,
      hireDate: new Date('2025-01-01T00:00:00.000Z'),
      createdBy: adminUserId,
    },
  });
  employeeId = employee.id;
  const { updateProcurementSettings } = await import('@/lib/procurement/settings');
  await updateProcurementSettings(adminContext, {
    branchId: branchAId,
    currencyCode: 'USD',
    requireSeparateApprover: true,
    allowPartialReceipts: true,
    allowExcessReceipts: false,
    allowNegativeStock: false,
  });
  const { createSupplier } = await import('@/lib/procurement/suppliers');
  supplierId = (
    await createSupplier(adminContext, {
      branchId: branchAId,
      code: 'SUP-1',
      nameEn: 'Main Supplier',
      nameAr: 'المورد الرئيسي',
    })
  ).id;
  const { createInventoryCategory, createInventoryUnit, createInventoryItem, createWarehouse } =
    await import('@/lib/procurement/settings');
  categoryId = (
    await createInventoryCategory(adminContext, {
      code: 'STAT',
      nameEn: 'Stationery',
      nameAr: 'قرطاسية',
    })
  ).id;
  unitId = (
    await createInventoryUnit(adminContext, { code: 'BOX', nameEn: 'Box', nameAr: 'صندوق' })
  ).id;
  itemId = (
    await createInventoryItem(adminContext, {
      code: 'PEN',
      nameEn: 'Pen',
      nameAr: 'قلم',
      categoryId,
      unitId,
      reorderLevel: 2,
    })
  ).id;
  warehouseAId = (
    await createWarehouse(adminContext, {
      branchId: branchAId,
      code: 'WH-A',
      nameEn: 'Main store',
      nameAr: 'المخزن الرئيسي',
    })
  ).id;
  warehouseBId = (
    await createWarehouse(adminContext, {
      branchId: branchAId,
      code: 'WH-B',
      nameEn: 'Annex store',
      nameAr: 'المخزن الفرعي',
    })
  ).id;
});

afterAll(async () => {
  await database.close();
});

describe('procurement, inventory, and fixed asset workflows', () => {
  it('posts an opening stock adjustment with separate approval', async () => {
    const { createStockAdjustment, transitionStockAdjustment, listStock } =
      await import('@/lib/procurement/stock');
    const adjustment = await createStockAdjustment(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      adjustmentType: 'INCREASE',
      reason: 'Opening stock',
      lines: [{ itemId, quantity: 20, unitCost: '5.00' }],
    });
    await transitionStockAdjustment(approverContext, adjustment.id, { action: 'APPROVE' });
    await transitionStockAdjustment(adminContext, adjustment.id, { action: 'POST' });
    const stock = await listStock(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      itemId,
    });
    expect(stock.stocks[0]?.quantityOnHand).toBe(20);
    expect(stock.stocks[0]?.averageCostMinor).toBe(500);
  });

  it('runs requisition to purchase order to posted receipt', async () => {
    const { createRequisition, transitionRequisition } =
      await import('@/lib/procurement/requisitions');
    const { createPurchaseOrder, transitionPurchaseOrder } =
      await import('@/lib/procurement/purchase-orders');
    const { createGoodsReceipt, postGoodsReceipt } = await import('@/lib/procurement/receipts');
    const { listStock } = await import('@/lib/procurement/stock');
    const requisition = await createRequisition(adminContext, {
      branchId: branchAId,
      requestingEmployeeId: employeeId,
      requestDate: new Date('2026-01-10T00:00:00.000Z'),
      currencyCode: 'USD',
      lines: [{ itemId, quantity: 5, estimatedUnitPrice: '10.00' }],
    });
    await transitionRequisition(adminContext, requisition.id, { action: 'SUBMIT' });
    await transitionRequisition(approverContext, requisition.id, { action: 'APPROVE' });
    const order = await createPurchaseOrder(adminContext, {
      branchId: branchAId,
      requisitionId: requisition.id,
      supplierId,
      orderDate: new Date('2026-01-11T00:00:00.000Z'),
      currencyCode: 'USD',
      lines: [{ itemId, quantity: 5, unitPrice: '10.00' }],
    });
    await transitionPurchaseOrder(adminContext, order.id, { action: 'SUBMIT' });
    await transitionPurchaseOrder(approverContext, order.id, { action: 'APPROVE' });
    await transitionPurchaseOrder(approverContext, order.id, { action: 'SEND' });
    const detail = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: order.id },
      include: { lines: true },
    });
    const line = detail.lines[0]!;
    const receipt = await createGoodsReceipt(adminContext, {
      branchId: branchAId,
      purchaseOrderId: order.id,
      warehouseId: warehouseAId,
      receivedDate: new Date('2026-01-12T00:00:00.000Z'),
      receivedBy: employeeId,
      lines: [{ purchaseOrderLineId: line.id, receivedQuantity: 5, acceptedQuantity: 5 }],
    });
    await postGoodsReceipt(adminContext, receipt.id);
    const stock = await listStock(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      itemId,
    });
    expect(stock.stocks[0]?.quantityOnHand).toBe(25);
  });

  it('issues, transfers, and posts a stock count without negative stock', async () => {
    const {
      createStockIssue,
      transitionStockIssue,
      createStockTransfer,
      transitionStockTransfer,
      listStock,
    } = await import('@/lib/procurement/stock');
    const { createStockCount, recordStockCount, transitionStockCount } =
      await import('@/lib/procurement/stocktaking');
    const issue = await createStockIssue(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      requestingEmployeeId: employeeId,
      purpose: 'Classroom supplies',
      lines: [{ itemId, requestedQuantity: 3 }],
    });
    await transitionStockIssue(adminContext, issue.id, { action: 'SUBMIT' });
    await transitionStockIssue(approverContext, issue.id, { action: 'APPROVE' });
    await transitionStockIssue(approverContext, issue.id, { action: 'ISSUE' });
    let stock = await listStock(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      itemId,
    });
    expect(stock.stocks[0]?.quantityOnHand).toBe(22);
    expect(stock.stocks[0]?.quantityReserved).toBe(0);

    const transfer = await createStockTransfer(adminContext, {
      branchId: branchAId,
      fromWarehouseId: warehouseAId,
      toWarehouseId: warehouseBId,
      reason: 'Annex replenishment',
      lines: [{ itemId, quantity: 3 }],
    });
    await transitionStockTransfer(adminContext, transfer.id, { action: 'SUBMIT' });
    await transitionStockTransfer(approverContext, transfer.id, { action: 'APPROVE' });
    await transitionStockTransfer(approverContext, transfer.id, { action: 'DISPATCH' });
    await transitionStockTransfer(adminContext, transfer.id, { action: 'RECEIVE' });
    stock = await listStock(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      itemId,
    });
    expect(stock.stocks[0]?.quantityOnHand).toBe(19);

    const count = await createStockCount(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      countDate: new Date('2026-02-01T00:00:00.000Z'),
      itemIds: [itemId],
    });
    await recordStockCount(adminContext, count.id, {
      lines: [
        { lineId: count.lines[0]!.id, countedQuantity: 17, discrepancyReason: 'Damaged units' },
      ],
    });
    await transitionStockCount(adminContext, count.id, { action: 'SUBMIT' });
    await transitionStockCount(approverContext, count.id, { action: 'APPROVE' });
    await transitionStockCount(approverContext, count.id, { action: 'POST' });
    stock = await listStock(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      itemId,
    });
    expect(stock.stocks[0]?.quantityOnHand).toBe(17);
  });

  it('prevents overselling when two issues are approved concurrently', async () => {
    const { createStockIssue, transitionStockIssue } = await import('@/lib/procurement/stock');
    const first = await createStockIssue(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      requestingEmployeeId: employeeId,
      purpose: 'Concurrent request A',
      lines: [{ itemId, requestedQuantity: 10 }],
    });
    const second = await createStockIssue(adminContext, {
      branchId: branchAId,
      warehouseId: warehouseAId,
      requestingEmployeeId: employeeId,
      purpose: 'Concurrent request B',
      lines: [{ itemId, requestedQuantity: 10 }],
    });
    await transitionStockIssue(adminContext, first.id, { action: 'SUBMIT' });
    await transitionStockIssue(adminContext, second.id, { action: 'SUBMIT' });
    const results = await Promise.allSettled([
      transitionStockIssue(approverContext, first.id, { action: 'APPROVE' }),
      transitionStockIssue(approverContext, second.id, { action: 'APPROVE' }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });

  it('manages fixed asset custody, maintenance, and disposal', async () => {
    const {
      createAssetCategory,
      createFixedAsset,
      assignFixedAsset,
      createAssetMaintenance,
      createAssetDisposal,
      transitionAssetDisposal,
      getFixedAsset,
    } = await import('@/lib/procurement/assets');
    const category = await createAssetCategory(adminContext, {
      code: 'IT',
      nameEn: 'IT equipment',
      nameAr: 'أجهزة تقنية',
    });
    const asset = await createFixedAsset(adminContext, {
      branchId: branchAId,
      nameEn: 'Projector',
      nameAr: 'جهاز عرض',
      categoryId: category.id,
      acquisitionDate: new Date('2026-01-01T00:00:00.000Z'),
      acquisitionCost: '1000.00',
      currencyCode: 'USD',
      custodianEmployeeId: employeeId,
    });
    await assignFixedAsset(adminContext, asset.id, {
      assignmentType: 'TRANSFER',
      newCustodianId: employeeId,
      effectiveDate: new Date('2026-01-05T00:00:00.000Z'),
      reason: 'Room change',
    });
    await createAssetMaintenance(adminContext, asset.id, {
      maintenanceType: 'PREVENTIVE',
      requestDate: new Date('2026-01-06T00:00:00.000Z'),
      cost: '25.00',
      currencyCode: 'USD',
    });
    const disposal = await createAssetDisposal(adminContext, asset.id, {
      reason: 'Beyond repair',
      disposalDate: new Date('2026-02-01T00:00:00.000Z'),
      disposalMethod: 'SCRAP',
    });
    await transitionAssetDisposal(approverContext, disposal.id, 'APPROVE');
    await transitionAssetDisposal(approverContext, disposal.id, 'COMPLETE');
    const updated = await getFixedAsset(adminContext, asset.id);
    expect(updated.operationalStatus).toBe('DISPOSED');
    expect(updated.assignments.length).toBe(1);
    expect(updated.maintenance.length).toBe(1);
    expect(updated.disposals[0]?.status).toBe('COMPLETED');
  });

  it('enforces permission and branch isolation', async () => {
    const { listSuppliers } = await import('@/lib/procurement/suppliers');
    const { createWarehouse } = await import('@/lib/procurement/settings');
    await expect(listSuppliers(limitedContext, {})).rejects.toThrow();
    const branchRole = await createRole(
      prisma,
      organizationId,
      'procurement-branch-manager',
      await prisma.permission
        .findMany({ select: { code: true } })
        .then((rows) => rows.map((row) => row.code)),
    );
    await createTestUser(prisma, {
      organizationId,
      branchId: branchAId,
      email: 'proc-branch@example.test',
      roleId: branchRole.id,
      allBranches: false,
    });
    const branchContext = await contextFor('proc-branch@example.test');
    await expect(
      createWarehouse(branchContext, {
        branchId: branchBId,
        code: 'WH-B2',
        nameEn: 'Other branch store',
        nameAr: 'مخزن فرع آخر',
      }),
    ).rejects.toThrow();
  });
});
