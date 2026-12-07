import 'server-only';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { notFound, requirePermissionForService } from './shared';

export async function listClearanceRequirements(context: AuthContext) {
  requirePermissionForService(context, 'student-affairs.settings.manage');
  const records = await withSqliteRetry(() =>
    prisma.clearanceRequirement.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ displayOrder: 'asc' }, { nameEn: 'asc' }],
    }),
  );
  return records.map((record) => ({
    id: record.id,
    code: record.code,
    nameEn: record.nameEn,
    nameAr: record.nameAr,
    description: record.description,
    isRequired: record.isRequired,
    source: record.source,
    isActive: record.isActive,
    displayOrder: record.displayOrder,
  }));
}

export async function saveClearanceRequirement(
  context: AuthContext,
  input: {
    id?: string;
    code: string;
    nameEn: string;
    nameAr: string;
    description?: string | null;
    isRequired?: boolean;
    source?: string;
    isActive?: boolean;
    displayOrder?: number;
  },
) {
  requirePermissionForService(context, 'student-affairs.settings.manage');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.id) {
        const existing = await tx.clearanceRequirement.findFirst({
          where: { id: input.id, organizationId: context.user.organizationId },
        });
        if (!existing) throw notFound('Clearance requirement was not found');
        const updated = await tx.clearanceRequirement.update({
          where: { id: existing.id },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            description: input.description ?? null,
            ...(input.isRequired === undefined ? {} : { isRequired: input.isRequired }),
            ...(input.source === undefined ? {} : { source: input.source }),
            ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
            ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
            updatedBy: context.user.id,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsSettingsUpdated,
          entityType: 'ClearanceRequirement',
          entityId: updated.id,
        });
        return updated;
      }
      const created = await tx.clearanceRequirement.upsert({
        where: {
          organizationId_code: {
            organizationId: context.user.organizationId,
            code: input.code,
          },
        },
        create: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          isRequired: input.isRequired ?? true,
          source: input.source ?? 'MANUAL',
          isActive: input.isActive ?? true,
          displayOrder: input.displayOrder ?? 0,
          createdBy: context.user.id,
        },
        update: {
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          ...(input.isRequired === undefined ? {} : { isRequired: input.isRequired }),
          ...(input.source === undefined ? {} : { source: input.source }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
          updatedBy: context.user.id,
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.studentAffairsSettingsUpdated,
        entityType: 'ClearanceRequirement',
        entityId: created.id,
      });
      return created;
    }),
  );
}

export async function saveRequestType(
  context: AuthContext,
  input: {
    id?: string;
    code: string;
    nameEn: string;
    nameAr: string;
    category: string;
    requiresApproval?: boolean;
    isActive?: boolean;
    displayOrder?: number;
  },
) {
  requirePermissionForService(context, 'student-affairs.settings.manage');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.id) {
        const existing = await tx.studentAffairsRequestType.findFirst({
          where: { id: input.id, organizationId: context.user.organizationId },
        });
        if (!existing) throw notFound('Request type was not found');
        return tx.studentAffairsRequestType.update({
          where: { id: existing.id },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            category: input.category,
            ...(input.requiresApproval === undefined
              ? {}
              : { requiresApproval: input.requiresApproval }),
            ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
            ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
            updatedBy: context.user.id,
          },
        });
      }
      return tx.studentAffairsRequestType.upsert({
        where: {
          organizationId_code: {
            organizationId: context.user.organizationId,
            code: input.code,
          },
        },
        create: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          category: input.category,
          requiresApproval: input.requiresApproval ?? true,
          isActive: input.isActive ?? true,
          displayOrder: input.displayOrder ?? 0,
          createdBy: context.user.id,
        },
        update: {
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          category: input.category,
          ...(input.requiresApproval === undefined
            ? {}
            : { requiresApproval: input.requiresApproval }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
          updatedBy: context.user.id,
        },
      });
    }),
  );
}

export async function saveDocumentTemplate(
  context: AuthContext,
  input: {
    id?: string;
    code: string;
    nameEn: string;
    nameAr: string;
    documentType: string;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    requiresApproval?: boolean;
    isActive?: boolean;
    displayOrder?: number;
  },
) {
  requirePermissionForService(context, 'student-affairs.settings.manage');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.id) {
        const existing = await tx.officialDocumentTemplate.findFirst({
          where: { id: input.id, organizationId: context.user.organizationId },
        });
        if (!existing) throw notFound('Document template was not found');
        return tx.officialDocumentTemplate.update({
          where: { id: existing.id },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            documentType: input.documentType,
            titleEn: input.titleEn,
            titleAr: input.titleAr,
            bodyEn: input.bodyEn,
            bodyAr: input.bodyAr,
            ...(input.requiresApproval === undefined
              ? {}
              : { requiresApproval: input.requiresApproval }),
            ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
            ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
            updatedBy: context.user.id,
          },
        });
      }
      return tx.officialDocumentTemplate.upsert({
        where: {
          organizationId_code: {
            organizationId: context.user.organizationId,
            code: input.code,
          },
        },
        create: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          documentType: input.documentType,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          bodyEn: input.bodyEn,
          bodyAr: input.bodyAr,
          requiresApproval: input.requiresApproval ?? true,
          isActive: input.isActive ?? true,
          displayOrder: input.displayOrder ?? 0,
          createdBy: context.user.id,
        },
        update: {
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          documentType: input.documentType,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          bodyEn: input.bodyEn,
          bodyAr: input.bodyAr,
          ...(input.requiresApproval === undefined
            ? {}
            : { requiresApproval: input.requiresApproval }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
          updatedBy: context.user.id,
        },
      });
    }),
  );
}
