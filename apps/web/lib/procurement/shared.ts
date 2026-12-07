import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { fromMinorUnits, toMinorUnits } from '@sms/shared';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess, hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { getCurrencyMetadata, getOrganization } from '../finance/shared';
import { PROCUREMENT_PERMISSIONS } from './constants';

export type ProcurementClient = Prisma.TransactionClient | PrismaClient;

export function procurementError(status: number, code: string, message: string, details?: unknown) {
  return new SecurityError(status, code, message, details);
}

export function assertPermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw procurementError(403, 'forbidden', 'You do not have permission for this action');
  }
}

export async function requireBranch(context: AuthContext, branchId: string): Promise<void> {
  await assertBranchAccess(context, branchId);
}

export async function accessibleBranchIds(context: AuthContext): Promise<string[]> {
  if (context.allBranches) {
    const branches = await withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true },
      }),
    );
    return branches.map((branch) => branch.id);
  }
  return [...context.branchIds];
}

export function dateOnly(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw procurementError(400, 'invalid_date', 'A valid date is required');
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function dateRangeFilter(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  const filter: Prisma.DateTimeFilter = {};
  if (from) filter.gte = dateOnly(from);
  if (to) filter.lte = addDays(dateOnly(to), 1);
  return Object.keys(filter).length > 0 ? filter : undefined;
}

export function pageParams(page?: number, pageSize?: number) {
  const safePage = Math.max(1, page ?? 1);
  const safePageSize = Math.min(100, Math.max(1, pageSize ?? 25));
  return {
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
    page: safePage,
    pageSize: safePageSize,
  };
}

export function parseAmount(value: string, precision: number): number {
  try {
    const minor = toMinorUnits(value, precision);
    if (minor < 0n) throw new RangeError('Amount must not be negative');
    if (minor > 9_000_000_000_000n) throw new RangeError('Amount is too large');
    return Number(minor);
  } catch (error) {
    throw procurementError(
      400,
      'invalid_amount',
      error instanceof Error ? error.message : 'A valid amount is required',
    );
  }
}

export function formatMinor(minor: number, precision: number): string {
  return fromMinorUnits(BigInt(minor), precision);
}

export async function nextProcurementNumber(
  client: ProcurementClient,
  input: {
    organizationId: string;
    key: string;
    prefix: string;
    branchId: string;
    padding?: number;
  },
): Promise<string> {
  const sequenceKey = `procurement:${input.key}:${input.branchId}`;
  await client.numberSequence.upsert({
    where: { organizationId_key: { organizationId: input.organizationId, key: sequenceKey } },
    create: { organizationId: input.organizationId, key: sequenceKey, nextValue: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { organizationId_key: { organizationId: input.organizationId, key: sequenceKey } },
    data: { nextValue: { increment: 1 } },
  });
  return `${input.prefix}-${String(updated.nextValue - 1).padStart(input.padding ?? 5, '0')}`;
}

export async function recordProcurementEvent(
  client: ProcurementClient,
  input: {
    context: AuthContext;
    branchId: string | null;
    entityType: string;
    entityId: string;
    action: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    reason?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await client.procurementEvent.create({
    data: {
      organizationId: input.context.user.organizationId,
      branchId: input.branchId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      reason: input.reason ?? null,
      actorId: input.context.user.id,
      details: input.details ? JSON.stringify(input.details) : null,
    },
  });
  await recordAuditEvent(client, {
    organizationId: input.context.user.organizationId,
    branchId: input.branchId,
    actorType: 'user',
    actorId: input.context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: {
      ...(input.fromStatus ? { fromStatus: input.fromStatus } : {}),
      ...(input.toStatus ? { toStatus: input.toStatus } : {}),
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.details ?? {}),
    },
  });
}

export async function getProcurementSetting(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  const organizationId = context.user.organizationId;
  const existing = await withSqliteRetry(() =>
    prisma.procurementSetting.findUnique({
      where: { organizationId_branchId: { organizationId, branchId } },
    }),
  );
  if (existing) return existing;
  const organization = await getOrganization(prisma, organizationId);
  return withSqliteRetry(() =>
    prisma.procurementSetting.create({
      data: {
        organizationId,
        branchId,
        currencyCode: organization.baseCurrencyCode,
        createdBy: context.user.id,
      },
    }),
  );
}

export async function ensureProcurementSetting(
  client: ProcurementClient,
  input: { organizationId: string; branchId: string; userId: string },
) {
  const existing = await client.procurementSetting.findUnique({
    where: {
      organizationId_branchId: { organizationId: input.organizationId, branchId: input.branchId },
    },
  });
  if (existing) return existing;
  const organization = await client.organization.findUniqueOrThrow({
    where: { id: input.organizationId },
  });
  return client.procurementSetting.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId,
      currencyCode: organization.baseCurrencyCode,
      createdBy: input.userId,
    },
  });
}

export async function resolveWarehouse(context: AuthContext, warehouseId: string) {
  const warehouse = await withSqliteRetry(() =>
    prisma.warehouse.findFirst({
      where: { id: warehouseId, organizationId: context.user.organizationId },
    }),
  );
  if (!warehouse) throw procurementError(404, 'warehouse_not_found', 'Warehouse was not found');
  await requireBranch(context, warehouse.branchId);
  return warehouse;
}

export async function ensureStockRow(
  tx: Prisma.TransactionClient,
  input: { organizationId: string; branchId: string; warehouseId: string; itemId: string },
) {
  return tx.inventoryStock.upsert({
    where: {
      organizationId_warehouseId_itemId: {
        organizationId: input.organizationId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
      },
    },
    create: {
      organizationId: input.organizationId,
      branchId: input.branchId,
      warehouseId: input.warehouseId,
      itemId: input.itemId,
    },
    update: {},
  });
}

export async function stockIn(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    branchId: string;
    warehouseId: string;
    itemId: string;
    quantity: number;
    unitCostMinor: number;
    movementDate: Date;
  },
) {
  if (input.quantity <= 0)
    throw procurementError(400, 'invalid_quantity', 'Quantity must be positive');
  if (input.unitCostMinor < 0)
    throw procurementError(400, 'invalid_cost', 'Cost must not be negative');
  await ensureStockRow(tx, input);
  const value = input.quantity * input.unitCostMinor;
  const updated = await tx.inventoryStock.update({
    where: {
      organizationId_warehouseId_itemId: {
        organizationId: input.organizationId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
      },
    },
    data: {
      quantityOnHand: { increment: input.quantity },
      totalValueMinor: { increment: value },
      lastMovementAt: input.movementDate,
    },
  });
  const averageCostMinor =
    updated.quantityOnHand > 0 ? Math.round(updated.totalValueMinor / updated.quantityOnHand) : 0;
  await tx.inventoryStock.update({
    where: { id: updated.id },
    data: { averageCostMinor },
  });
  return {
    quantityOnHand: updated.quantityOnHand,
    averageCostMinor,
    totalValueMinor: updated.totalValueMinor,
  };
}

export async function stockOut(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    branchId: string;
    warehouseId: string;
    itemId: string;
    quantity: number;
    movementDate: Date;
    releaseReserved?: number;
  },
) {
  if (input.quantity <= 0)
    throw procurementError(400, 'invalid_quantity', 'Quantity must be positive');
  const stock = await tx.inventoryStock.findUnique({
    where: {
      organizationId_warehouseId_itemId: {
        organizationId: input.organizationId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
      },
    },
  });
  if (!stock) throw procurementError(409, 'insufficient_stock', 'Stock is not available');
  if (stock.quantityOnHand < input.quantity) {
    throw procurementError(409, 'insufficient_stock', 'Stock quantity is insufficient');
  }
  const release = input.releaseReserved ?? 0;
  if (release > stock.quantityReserved) {
    throw procurementError(409, 'invalid_reservation', 'Reserved quantity is inconsistent');
  }
  const value =
    stock.quantityOnHand === input.quantity
      ? stock.totalValueMinor
      : Math.round((stock.totalValueMinor * input.quantity) / stock.quantityOnHand);
  const updated = await tx.inventoryStock.updateMany({
    where: {
      organizationId: input.organizationId,
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      quantityOnHand: { gte: input.quantity },
      quantityReserved: { gte: release },
      totalValueMinor: { gte: value },
    },
    data: {
      quantityOnHand: { decrement: input.quantity },
      quantityReserved: { decrement: release },
      totalValueMinor: { decrement: value },
      lastMovementAt: input.movementDate,
    },
  });
  if (updated.count !== 1) {
    throw procurementError(409, 'insufficient_stock', 'Stock quantity is insufficient');
  }
  const after = await tx.inventoryStock.findUniqueOrThrow({
    where: {
      organizationId_warehouseId_itemId: {
        organizationId: input.organizationId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
      },
    },
  });
  const averageCostMinor =
    after.quantityOnHand > 0 ? Math.round(after.totalValueMinor / after.quantityOnHand) : 0;
  await tx.inventoryStock.update({ where: { id: after.id }, data: { averageCostMinor } });
  return {
    quantityOnHand: after.quantityOnHand,
    unitCostMinor: averageCostMinor,
    totalCostMinor: value,
  };
}

export async function reserveStock(
  tx: Prisma.TransactionClient,
  input: { organizationId: string; warehouseId: string; itemId: string; quantity: number },
) {
  const stock = await tx.inventoryStock.findUnique({
    where: {
      organizationId_warehouseId_itemId: {
        organizationId: input.organizationId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
      },
    },
  });
  if (!stock || stock.quantityOnHand - stock.quantityReserved < input.quantity) {
    throw procurementError(409, 'insufficient_stock', 'Available stock is insufficient');
  }
  const updated = await tx.inventoryStock.updateMany({
    where: {
      id: stock.id,
      quantityOnHand: stock.quantityOnHand,
      quantityReserved: stock.quantityReserved,
    },
    data: { quantityReserved: { increment: input.quantity } },
  });
  if (updated.count !== 1) {
    throw procurementError(409, 'concurrent_stock_change', 'Stock changed; reload and try again');
  }
}

export async function releaseReservation(
  tx: Prisma.TransactionClient,
  input: { organizationId: string; warehouseId: string; itemId: string; quantity: number },
) {
  await tx.inventoryStock.updateMany({
    where: {
      organizationId: input.organizationId,
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      quantityReserved: { gte: input.quantity },
    },
    data: { quantityReserved: { decrement: input.quantity } },
  });
}

export { getCurrencyMetadata, getOrganization, PROCUREMENT_PERMISSIONS };
