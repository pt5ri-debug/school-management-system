import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { PROCUREMENT_AUDIT_ACTIONS, PROCUREMENT_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  pageParams,
  procurementError,
  recordProcurementEvent,
  requireBranch,
} from './shared';

export async function listSuppliers(
  context: AuthContext,
  query: { branchId?: string; search?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.supplierView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.SupplierWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.search
      ? {
          OR: [
            { code: { contains: query.search } },
            { nameEn: { contains: query.search } },
            { nameAr: { contains: query.search } },
            { contactPerson: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [suppliers, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.supplier.findMany({
        where,
        include: { branch: { select: { id: true, code: true, nameEn: true, nameAr: true } } },
        orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.supplier.count({ where })),
  ]);
  return { suppliers, total };
}

export async function getSupplier(context: AuthContext, supplierId: string) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.supplierView);
  const supplier = await withSqliteRetry(() =>
    prisma.supplier.findFirst({
      where: { id: supplierId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        purchaseOrders: {
          orderBy: { orderDate: 'desc' },
          take: 50,
          select: {
            id: true,
            poNumber: true,
            orderDate: true,
            expectedDate: true,
            totalMinor: true,
            currencyCode: true,
            status: true,
            receipts: {
              select: { id: true, receiptNumber: true, receivedDate: true, status: true },
            },
          },
        },
        quotations: {
          orderBy: { quotationDate: 'desc' },
          take: 50,
          select: {
            id: true,
            quotationReference: true,
            quotationDate: true,
            validUntil: true,
            totalMinor: true,
            currencyCode: true,
            status: true,
          },
        },
      },
    }),
  );
  if (!supplier) throw procurementError(404, 'supplier_not_found', 'Supplier was not found');
  await requireBranch(context, supplier.branchId);
  return supplier;
}

export async function createSupplier(
  context: AuthContext,
  input: {
    branchId: string;
    code: string;
    nameEn: string;
    nameAr: string;
    contactPerson?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    taxNumber?: string | null;
    registrationNumber?: string | null;
    category?: string | null;
    paymentTerms?: string | null;
    notes?: string | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.supplierManage);
  await requireBranch(context, input.branchId);
  const supplier = await withSqliteRetry(() =>
    prisma.supplier.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        contactPerson: input.contactPerson ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        address: input.address ?? null,
        taxNumber: input.taxNumber ?? null,
        registrationNumber: input.registrationNumber ?? null,
        category: input.category ?? null,
        paymentTerms: input.paymentTerms ?? null,
        notes: input.notes ?? null,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: supplier.branchId,
    entityType: 'supplier',
    entityId: supplier.id,
    action: PROCUREMENT_AUDIT_ACTIONS.supplierCreated,
  });
  return supplier;
}

export async function updateSupplier(
  context: AuthContext,
  input: {
    id: string;
    code?: string;
    nameEn?: string;
    nameAr?: string;
    contactPerson?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    taxNumber?: string | null;
    registrationNumber?: string | null;
    category?: string | null;
    paymentTerms?: string | null;
    notes?: string | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, PROCUREMENT_PERMISSIONS.supplierManage);
  const existing = await withSqliteRetry(() =>
    prisma.supplier.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw procurementError(404, 'supplier_not_found', 'Supplier was not found');
  await requireBranch(context, existing.branchId);
  const supplier = await withSqliteRetry(() =>
    prisma.supplier.update({
      where: { id: existing.id },
      data: {
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        contactPerson: input.contactPerson,
        phone: input.phone,
        email: input.email,
        address: input.address,
        taxNumber: input.taxNumber,
        registrationNumber: input.registrationNumber,
        category: input.category,
        paymentTerms: input.paymentTerms,
        notes: input.notes,
        isActive: input.isActive,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId: supplier.branchId,
    entityType: 'supplier',
    entityId: supplier.id,
    action: PROCUREMENT_AUDIT_ACTIONS.supplierUpdated,
  });
  return supplier;
}
