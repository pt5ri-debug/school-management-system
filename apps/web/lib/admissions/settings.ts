import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import {
  badRequest,
  ensureAdmissionSettings,
  ensureDocumentCategories,
  handleWriteError,
  notFound,
  recordAdmissionAudit,
  requirePermissionForService,
} from './shared';

export interface AdmissionSettingsView {
  id: string;
  organizationId: string;
  applicationPrefix: string;
  studentPrefix: string;
  guardianPrefix: string;
  requireDocumentsForApproval: boolean;
  duplicateNameDobWarning: boolean;
}

export interface DocumentCategoryView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isRequired: boolean;
  isActive: boolean;
  displayOrder: number;
}

export async function getAdmissionSettings(
  context: AuthContext,
): Promise<{ settings: AdmissionSettingsView; categories: DocumentCategoryView[] }> {
  requirePermissionForService(context, 'admission.settings.manage');
  await ensureDocumentCategories(prisma, context.user.organizationId);
  const settings = await ensureAdmissionSettings(prisma, context.user.organizationId);
  const categories = await withSqliteRetry(() =>
    prisma.admissionDocumentCategory.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ displayOrder: 'asc' }, { nameEn: 'asc' }],
    }),
  );
  return {
    settings: {
      id: settings.id,
      organizationId: settings.organizationId,
      applicationPrefix: settings.applicationPrefix,
      studentPrefix: settings.studentPrefix,
      guardianPrefix: settings.guardianPrefix,
      requireDocumentsForApproval: settings.requireDocumentsForApproval,
      duplicateNameDobWarning: settings.duplicateNameDobWarning,
    },
    categories: categories.map((category) => ({
      id: category.id,
      code: category.code,
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      isRequired: category.isRequired,
      isActive: category.isActive,
      displayOrder: category.displayOrder,
    })),
  };
}

export async function updateAdmissionSettings(
  context: AuthContext,
  input: {
    applicationPrefix?: string;
    studentPrefix?: string;
    guardianPrefix?: string;
    requireDocumentsForApproval?: boolean;
    duplicateNameDobWarning?: boolean;
  },
): Promise<AdmissionSettingsView> {
  requirePermissionForService(context, 'admission.settings.manage');
  try {
    const settings = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.admissionSetting.upsert({
          where: { organizationId: context.user.organizationId },
          create: { organizationId: context.user.organizationId, ...input },
          update: input,
        });
        await recordAdmissionAudit(tx, context, {
          branchId: null,
          action: SECURITY_AUDIT_ACTIONS.admissionSettingsUpdated,
          entityType: 'AdmissionSetting',
          entityId: saved.id,
          details: { fields: Object.keys(input).sort() },
        });
        return saved;
      }),
    );
    return {
      id: settings.id,
      organizationId: settings.organizationId,
      applicationPrefix: settings.applicationPrefix,
      studentPrefix: settings.studentPrefix,
      guardianPrefix: settings.guardianPrefix,
      requireDocumentsForApproval: settings.requireDocumentsForApproval,
      duplicateNameDobWarning: settings.duplicateNameDobWarning,
    };
  } catch (error) {
    handleWriteError(error, 'Admission settings could not be saved');
  }
}

export async function createDocumentCategory(
  context: AuthContext,
  input: {
    code: string;
    nameEn: string;
    nameAr: string;
    isRequired?: boolean;
    isActive?: boolean;
    displayOrder?: number;
  },
): Promise<DocumentCategoryView> {
  requirePermissionForService(context, 'admission.settings.manage');
  try {
    const category = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.admissionDocumentCategory.create({
          data: {
            organizationId: context.user.organizationId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            isRequired: input.isRequired ?? false,
            isActive: input.isActive ?? true,
            displayOrder: input.displayOrder ?? 100,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: null,
          action: SECURITY_AUDIT_ACTIONS.admissionDocumentCategorySaved,
          entityType: 'AdmissionDocumentCategory',
          entityId: created.id,
          details: { code: created.code, isRequired: created.isRequired },
        });
        return created;
      }),
    );
    return {
      id: category.id,
      code: category.code,
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      isRequired: category.isRequired,
      isActive: category.isActive,
      displayOrder: category.displayOrder,
    };
  } catch (error) {
    handleWriteError(error, 'The document category could not be created');
  }
}

export async function updateDocumentCategory(
  context: AuthContext,
  categoryId: string,
  input: {
    nameEn?: string;
    nameAr?: string;
    isRequired?: boolean;
    isActive?: boolean;
    displayOrder?: number;
  },
): Promise<DocumentCategoryView> {
  requirePermissionForService(context, 'admission.settings.manage');
  const existing = await withSqliteRetry(() =>
    prisma.admissionDocumentCategory.findFirst({
      where: { id: categoryId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw notFound('Document category was not found');
  if (input.isActive === false && existing.isRequired) {
    const remainingRequired = await withSqliteRetry(() =>
      prisma.admissionDocumentCategory.count({
        where: {
          organizationId: context.user.organizationId,
          isActive: true,
          isRequired: true,
          id: { not: existing.id },
        },
      }),
    );
    if (remainingRequired === 0) {
      throw badRequest('At least one required document category must remain active');
    }
  }
  try {
    const category = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.admissionDocumentCategory.update({
          where: { id: existing.id },
          data: {
            ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
            ...(input.nameAr !== undefined ? { nameAr: input.nameAr } : {}),
            ...(input.isRequired !== undefined ? { isRequired: input.isRequired } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: null,
          action: SECURITY_AUDIT_ACTIONS.admissionDocumentCategorySaved,
          entityType: 'AdmissionDocumentCategory',
          entityId: saved.id,
          details: { fields: Object.keys(input).sort() },
        });
        return saved;
      }),
    );
    return {
      id: category.id,
      code: category.code,
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      isRequired: category.isRequired,
      isActive: category.isActive,
      displayOrder: category.displayOrder,
    };
  } catch (error) {
    handleWriteError(error, 'The document category could not be updated');
  }
}
