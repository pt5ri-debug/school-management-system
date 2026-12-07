import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import type {
  FeeCategoryInput,
  FeeCategoryUpdateInput,
  FeeItemInput,
  FeeItemUpdateInput,
  PaymentMethodInput,
  PaymentMethodUpdateInput,
} from './schemas';
import { ensureFinanceCatalogDefaults, financeError, recordFinanceEvent } from './shared';

function assertManage(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw financeError(403, 'forbidden', 'You cannot manage this finance catalog');
  }
}

function uniqueConflict(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
    throw financeError(409, 'duplicate_code', 'The code or name is already in use');
  }
  throw error;
}

export async function listFeeCategories(context: AuthContext) {
  await withSqliteRetry(() =>
    ensureFinanceCatalogDefaults(prisma, context.user.organizationId, context.user.id),
  );
  const categories = await withSqliteRetry(() =>
    prisma.feeCategory.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
      include: { _count: { select: { items: true } } },
    }),
  );
  return categories.map((category) => ({
    id: category.id,
    code: category.code,
    nameEn: category.nameEn,
    nameAr: category.nameAr,
    description: category.description,
    isActive: category.isActive,
    itemCount: category._count.items,
  }));
}

export async function createFeeCategory(context: AuthContext, input: FeeCategoryInput) {
  assertManage(context, 'finance.fee_category.manage');
  try {
    const category = await withSqliteRetry(() =>
      prisma.feeCategory.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      }),
    );
    await recordFinanceEvent(prisma, {
      organizationId: context.user.organizationId,
      entityType: 'FeeCategory',
      entityId: category.id,
      action: SECURITY_AUDIT_ACTIONS.financeCatalogUpdated,
      actorId: context.user.id,
    });
    return category;
  } catch (error) {
    return uniqueConflict(error);
  }
}

export async function updateFeeCategory(context: AuthContext, input: FeeCategoryUpdateInput) {
  assertManage(context, 'finance.fee_category.manage');
  const existing = await withSqliteRetry(() =>
    prisma.feeCategory.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw financeError(404, 'not_found', 'Fee category was not found');
  try {
    return await withSqliteRetry(() =>
      prisma.feeCategory.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      }),
    );
  } catch (error) {
    return uniqueConflict(error);
  }
}

export async function listFeeItems(context: AuthContext) {
  const items = await withSqliteRetry(() =>
    prisma.feeItem.findMany({
      where: { organizationId: context.user.organizationId },
      include: { category: true },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    }),
  );
  return items.map((item) => ({
    id: item.id,
    categoryId: item.categoryId,
    categoryNameEn: item.category.nameEn,
    categoryNameAr: item.category.nameAr,
    code: item.code,
    nameEn: item.nameEn,
    nameAr: item.nameAr,
    description: item.description,
    isActive: item.isActive,
  }));
}

export async function createFeeItem(context: AuthContext, input: FeeItemInput) {
  assertManage(context, 'finance.fee_item.manage');
  const category = await withSqliteRetry(() =>
    prisma.feeCategory.findFirst({
      where: { id: input.categoryId, organizationId: context.user.organizationId },
    }),
  );
  if (!category) throw financeError(404, 'not_found', 'Fee category was not found');
  try {
    const item = await withSqliteRetry(() =>
      prisma.feeItem.create({
        data: {
          organizationId: context.user.organizationId,
          categoryId: input.categoryId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      }),
    );
    await recordFinanceEvent(prisma, {
      organizationId: context.user.organizationId,
      entityType: 'FeeItem',
      entityId: item.id,
      action: SECURITY_AUDIT_ACTIONS.financeCatalogUpdated,
      actorId: context.user.id,
    });
    return item;
  } catch (error) {
    return uniqueConflict(error);
  }
}

export async function updateFeeItem(context: AuthContext, input: FeeItemUpdateInput) {
  assertManage(context, 'finance.fee_item.manage');
  const existing = await withSqliteRetry(() =>
    prisma.feeItem.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw financeError(404, 'not_found', 'Fee item was not found');
  if (input.categoryId) {
    const category = await withSqliteRetry(() =>
      prisma.feeCategory.findFirst({
        where: { id: input.categoryId, organizationId: context.user.organizationId },
      }),
    );
    if (!category) throw financeError(404, 'not_found', 'Fee category was not found');
  }
  try {
    return await withSqliteRetry(() =>
      prisma.feeItem.update({
        where: { id: existing.id },
        data: {
          ...(input.categoryId === undefined ? {} : { categoryId: input.categoryId }),
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      }),
    );
  } catch (error) {
    return uniqueConflict(error);
  }
}

export async function listPaymentMethods(context: AuthContext) {
  await withSqliteRetry(() =>
    ensureFinanceCatalogDefaults(prisma, context.user.organizationId, context.user.id),
  );
  return withSqliteRetry(() =>
    prisma.paymentMethod.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    }),
  );
}

export async function createPaymentMethod(context: AuthContext, input: PaymentMethodInput) {
  assertManage(context, 'finance.payment_method.manage');
  try {
    const method = await withSqliteRetry(() =>
      prisma.paymentMethod.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          kind: input.kind,
          isCash: input.isCash,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      }),
    );
    await recordFinanceEvent(prisma, {
      organizationId: context.user.organizationId,
      entityType: 'PaymentMethod',
      entityId: method.id,
      action: SECURITY_AUDIT_ACTIONS.financeCatalogUpdated,
      actorId: context.user.id,
    });
    return method;
  } catch (error) {
    return uniqueConflict(error);
  }
}

export async function updatePaymentMethod(context: AuthContext, input: PaymentMethodUpdateInput) {
  assertManage(context, 'finance.payment_method.manage');
  const existing = await withSqliteRetry(() =>
    prisma.paymentMethod.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw financeError(404, 'not_found', 'Payment method was not found');
  try {
    return await withSqliteRetry(() =>
      prisma.paymentMethod.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.kind === undefined ? {} : { kind: input.kind }),
          ...(input.isCash === undefined ? {} : { isCash: input.isCash }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      }),
    );
  } catch (error) {
    return uniqueConflict(error);
  }
}
