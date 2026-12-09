import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import { assertBranchAccess } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { SETTINGS_AUDIT_ACTIONS, SETTINGS_PERMISSIONS } from './constants';
import { referenceCategorySchema, referenceValueSchema } from './schemas';
import {
  branchScopeKey,
  mapUniqueError,
  recordConfigurationChange,
  requireAllBranches,
  requirePermission,
  settingsError,
} from './shared';

export async function listReferenceData(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.referenceView);
  const categories = await withSqliteRetry(() =>
    prisma.referenceDataCategory.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches
          ? {}
          : { OR: [{ branchId: null }, { branchId: { in: [...context.branchIds] } }] }),
      },
      include: { values: { orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }] } },
      orderBy: [{ branchId: 'asc' }, { displayOrder: 'asc' }, { code: 'asc' }],
    }),
  );
  return categories.map((category) => ({
    id: category.id,
    branchId: category.branchId,
    scope: category.branchId ? 'BRANCH' : 'ORGANIZATION',
    code: category.code,
    nameEn: category.nameEn,
    nameAr: category.nameAr,
    descriptionEn: category.descriptionEn,
    descriptionAr: category.descriptionAr,
    displayOrder: category.displayOrder,
    isSystem: category.isSystem,
    isActive: category.isActive,
    values: category.values.map((value) => ({
      id: value.id,
      code: value.code,
      labelEn: value.labelEn,
      labelAr: value.labelAr,
      descriptionEn: value.descriptionEn,
      descriptionAr: value.descriptionAr,
      displayOrder: value.displayOrder,
      isSystem: value.isSystem,
      isActive: value.isActive,
      effectiveFrom: value.effectiveFrom?.toISOString().slice(0, 10) ?? null,
      effectiveTo: value.effectiveTo?.toISOString().slice(0, 10) ?? null,
    })),
  }));
}

export async function createReferenceCategory(context: AuthContext, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.referenceManage);
  const parsed = referenceCategorySchema.parse(input);
  const branchId = parsed.scope === 'BRANCH' ? (parsed.branchId ?? null) : null;
  if (branchId) await assertBranchAccess(context, branchId);
  else requireAllBranches(context);
  try {
    const created = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const category = await tx.referenceDataCategory.create({
          data: {
            organizationId: context.user.organizationId,
            branchId,
            scopeKey: branchScopeKey(branchId),
            code: parsed.code,
            nameEn: parsed.nameEn,
            nameAr: parsed.nameAr,
            descriptionEn: parsed.descriptionEn ?? null,
            descriptionAr: parsed.descriptionAr ?? null,
            displayOrder: parsed.displayOrder ?? 0,
            isActive: parsed.isActive ?? true,
            createdBy: context.user.id,
          },
        });
        await recordConfigurationChange(tx, context, {
          scope: branchId ? 'BRANCH' : 'ORGANIZATION',
          scopeId: branchId ?? context.user.organizationId,
          branchId,
          key: `reference.category.${category.code}`,
          valueType: 'json',
          previousValue: null,
          newValue: { code: category.code, nameEn: category.nameEn, nameAr: category.nameAr },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SETTINGS_AUDIT_ACTIONS.referenceCategoryChanged,
          entityType: 'ReferenceDataCategory',
          entityId: category.id,
          details: { code: category.code },
        });
        return category;
      }),
    );
    return { id: created.id, code: created.code };
  } catch (error) {
    mapUniqueError(error, 'A reference data category with this code already exists in this scope');
  }
}

export async function updateReferenceCategory(
  context: AuthContext,
  categoryId: string,
  input: unknown,
) {
  requirePermission(context, SETTINGS_PERMISSIONS.referenceManage);
  const parsed = referenceCategorySchema.parse(input);
  const existing = await prisma.referenceDataCategory.findFirst({
    where: { id: categoryId, organizationId: context.user.organizationId },
  });
  if (!existing) throw settingsError(404, 'not_found', 'Reference category was not found');
  if (existing.branchId) await assertBranchAccess(context, existing.branchId);
  else requireAllBranches(context);
  if (parsed.code !== existing.code) {
    throw settingsError(409, 'code_immutable', 'Reference category codes cannot be changed');
  }
  if (existing.isSystem && parsed.isActive === false) {
    throw settingsError(409, 'system_category', 'System categories cannot be deactivated');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const category = await tx.referenceDataCategory.update({
        where: { id: existing.id },
        data: {
          nameEn: parsed.nameEn,
          nameAr: parsed.nameAr,
          descriptionEn: parsed.descriptionEn ?? null,
          descriptionAr: parsed.descriptionAr ?? null,
          displayOrder: parsed.displayOrder ?? existing.displayOrder,
          isActive: parsed.isActive ?? existing.isActive,
          updatedBy: context.user.id,
        },
      });
      await recordConfigurationChange(tx, context, {
        scope: existing.branchId ? 'BRANCH' : 'ORGANIZATION',
        scopeId: existing.branchId ?? context.user.organizationId,
        branchId: existing.branchId,
        key: `reference.category.${existing.code}`,
        valueType: 'json',
        previousValue: {
          nameEn: existing.nameEn,
          nameAr: existing.nameAr,
          isActive: existing.isActive,
        },
        newValue: { nameEn: category.nameEn, nameAr: category.nameAr, isActive: category.isActive },
      });
      return category;
    }),
  );
  return { id: updated.id, code: updated.code };
}

export async function createReferenceValue(context: AuthContext, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.referenceManage);
  const parsed = referenceValueSchema.parse(input);
  const category = await prisma.referenceDataCategory.findFirst({
    where: { id: parsed.categoryId, organizationId: context.user.organizationId },
  });
  if (!category) throw settingsError(404, 'not_found', 'Reference category was not found');
  if (category.branchId) await assertBranchAccess(context, category.branchId);
  else requireAllBranches(context);
  try {
    const created = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const value = await tx.referenceDataValue.create({
          data: {
            organizationId: context.user.organizationId,
            categoryId: category.id,
            code: parsed.code,
            labelEn: parsed.labelEn,
            labelAr: parsed.labelAr,
            descriptionEn: parsed.descriptionEn ?? null,
            descriptionAr: parsed.descriptionAr ?? null,
            displayOrder: parsed.displayOrder ?? 0,
            isActive: parsed.isActive ?? true,
            effectiveFrom: parsed.effectiveFrom
              ? new Date(`${parsed.effectiveFrom}T00:00:00.000Z`)
              : null,
            effectiveTo: parsed.effectiveTo
              ? new Date(`${parsed.effectiveTo}T00:00:00.000Z`)
              : null,
            createdBy: context.user.id,
          },
        });
        await recordConfigurationChange(tx, context, {
          scope: category.branchId ? 'BRANCH' : 'ORGANIZATION',
          scopeId: category.branchId ?? context.user.organizationId,
          branchId: category.branchId,
          key: `reference.value.${category.code}.${value.code}`,
          valueType: 'json',
          previousValue: null,
          newValue: { labelEn: value.labelEn, labelAr: value.labelAr },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: category.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SETTINGS_AUDIT_ACTIONS.referenceValueChanged,
          entityType: 'ReferenceDataValue',
          entityId: value.id,
          details: { category: category.code, code: value.code },
        });
        return value;
      }),
    );
    return { id: created.id, code: created.code };
  } catch (error) {
    mapUniqueError(error, 'A value with this code already exists in the category');
  }
}

export async function updateReferenceValue(context: AuthContext, valueId: string, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.referenceManage);
  const parsed = referenceValueSchema.parse(input);
  const existing = await prisma.referenceDataValue.findFirst({
    where: { id: valueId, organizationId: context.user.organizationId },
    include: { category: true },
  });
  if (!existing) throw settingsError(404, 'not_found', 'Reference value was not found');
  if (existing.category.branchId) await assertBranchAccess(context, existing.category.branchId);
  else requireAllBranches(context);
  if (parsed.categoryId !== existing.categoryId) {
    throw settingsError(
      409,
      'category_immutable',
      'Reference values cannot move between categories',
    );
  }
  if (parsed.code !== existing.code) {
    throw settingsError(409, 'code_immutable', 'Reference value codes cannot be changed');
  }
  if (existing.isSystem && parsed.isActive === false) {
    throw settingsError(409, 'system_value', 'System values cannot be deactivated');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const value = await tx.referenceDataValue.update({
        where: { id: existing.id },
        data: {
          labelEn: parsed.labelEn,
          labelAr: parsed.labelAr,
          descriptionEn: parsed.descriptionEn ?? null,
          descriptionAr: parsed.descriptionAr ?? null,
          displayOrder: parsed.displayOrder ?? existing.displayOrder,
          isActive: parsed.isActive ?? existing.isActive,
          effectiveFrom: parsed.effectiveFrom
            ? new Date(`${parsed.effectiveFrom}T00:00:00.000Z`)
            : null,
          effectiveTo: parsed.effectiveTo ? new Date(`${parsed.effectiveTo}T00:00:00.000Z`) : null,
          updatedBy: context.user.id,
        },
      });
      await recordConfigurationChange(tx, context, {
        scope: existing.category.branchId ? 'BRANCH' : 'ORGANIZATION',
        scopeId: existing.category.branchId ?? context.user.organizationId,
        branchId: existing.category.branchId,
        key: `reference.value.${existing.category.code}.${existing.code}`,
        valueType: 'json',
        previousValue: {
          labelEn: existing.labelEn,
          labelAr: existing.labelAr,
          isActive: existing.isActive,
        },
        newValue: { labelEn: value.labelEn, labelAr: value.labelAr, isActive: value.isActive },
      });
      return value;
    }),
  );
  return { id: updated.id, code: updated.code };
}
