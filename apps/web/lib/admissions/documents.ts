import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { deleteUpload, readUpload, saveUpload, StorageError } from '../storage';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import { hasPermission } from '../security/authorization';
import {
  conflict,
  handleWriteError,
  notFound,
  recordAdmissionAudit,
  requirePermissionForService,
} from './shared';

export interface DocumentView {
  id: string;
  applicationId: string;
  categoryId: string;
  categoryCode: string;
  categoryNameEn: string;
  categoryNameAr: string;
  version: number;
  isCurrent: boolean;
  reviewStatus: string;
  rejectionReason: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

function documentInclude() {
  return {
    category: true,
    attachment: {
      select: {
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        sha256: true,
      },
    },
  } satisfies Prisma.AdmissionApplicationDocumentInclude;
}

type DocumentRecord = Prisma.AdmissionApplicationDocumentGetPayload<{
  include: ReturnType<typeof documentInclude>;
}>;

function documentView(document: DocumentRecord): DocumentView {
  return {
    id: document.id,
    applicationId: document.applicationId,
    categoryId: document.categoryId,
    categoryCode: document.category.code,
    categoryNameEn: document.category.nameEn,
    categoryNameAr: document.category.nameAr,
    version: document.version,
    isCurrent: document.isCurrent,
    reviewStatus: document.reviewStatus,
    rejectionReason: document.rejectionReason,
    originalName: document.attachment.originalName,
    mimeType: document.attachment.mimeType,
    sizeBytes: document.attachment.sizeBytes,
    sha256: document.attachment.sha256,
    uploadedBy: document.uploadedBy,
    reviewedBy: document.reviewedBy,
    reviewedAt: document.reviewedAt?.toISOString() ?? null,
    createdAt: document.createdAt.toISOString(),
  };
}

async function loadApplication(context: AuthContext, applicationId: string) {
  const application = await withSqliteRetry(() =>
    prisma.admissionApplication.findFirst({
      where: { id: applicationId, organizationId: context.user.organizationId },
      include: { branch: true },
    }),
  );
  if (!application) throw notFound('Admission application was not found');
  if (!context.allBranches && !context.branchIds.has(application.branchId)) {
    throw notFound('Admission application was not found');
  }
  return application;
}

export async function uploadApplicationDocument(
  context: AuthContext,
  applicationId: string,
  input: { categoryId: string; file: File },
): Promise<DocumentView> {
  requirePermissionForService(context, 'student.document.upload');
  const application = await loadApplication(context, applicationId);
  if (['REJECTED', 'WITHDRAWN'].includes(application.status)) {
    throw conflict('Documents cannot be added to a closed application');
  }
  const category = await withSqliteRetry(() =>
    prisma.admissionDocumentCategory.findFirst({
      where: {
        id: input.categoryId,
        organizationId: context.user.organizationId,
        isActive: true,
      },
    }),
  );
  if (!category) throw notFound('Document category was not found');

  let stored: Awaited<ReturnType<typeof saveUpload>>;
  try {
    stored = await saveUpload(input.file, {
      organizationId: context.user.organizationId,
      branchId: application.branchId,
    });
  } catch (error) {
    if (error instanceof StorageError) {
      const status =
        error.code === 'too-large' ? 413 : error.code === 'unsupported-type' ? 415 : 400;
      throw new SecurityError(status, error.code, error.message);
    }
    throw error;
  }

  try {
    const document = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const latest = await tx.admissionApplicationDocument.findFirst({
          where: {
            organizationId: context.user.organizationId,
            applicationId: application.id,
            categoryId: category.id,
          },
          orderBy: { version: 'desc' },
          select: { version: true },
        });
        const version = (latest?.version ?? 0) + 1;
        const attachment = await tx.attachment.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: application.branchId,
            originalName: stored.originalName,
            storedName: stored.storedName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            storagePath: stored.storagePath,
          },
        });
        await tx.admissionApplicationDocument.updateMany({
          where: {
            organizationId: context.user.organizationId,
            applicationId: application.id,
            categoryId: category.id,
            isCurrent: true,
          },
          data: { isCurrent: false },
        });
        const created = await tx.admissionApplicationDocument.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: application.branchId,
            applicationId: application.id,
            attachmentId: attachment.id,
            categoryId: category.id,
            version,
            isCurrent: true,
            reviewStatus: 'PENDING',
            uploadedBy: context.user.id,
          },
          include: documentInclude(),
        });
        await recordAdmissionAudit(tx, context, {
          branchId: application.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionDocumentUploaded,
          entityType: 'AdmissionApplicationDocument',
          entityId: created.id,
          details: {
            applicationId: application.id,
            categoryId: category.id,
            version,
            mimeType: created.attachment.mimeType,
            sizeBytes: created.attachment.sizeBytes,
          },
        });
        return created;
      }),
    );
    return documentView(document);
  } catch (error) {
    await deleteUpload(stored.storagePath).catch(() => undefined);
    handleWriteError(error, 'The document could not be stored');
  }
}

export async function reviewApplicationDocument(
  context: AuthContext,
  applicationId: string,
  documentId: string,
  input: { reviewStatus: string; rejectionReason?: string },
): Promise<DocumentView> {
  requirePermissionForService(context, 'student.document.review');
  const application = await loadApplication(context, applicationId);
  if (['REJECTED', 'WITHDRAWN'].includes(application.status)) {
    throw conflict('Documents cannot be reviewed on a closed application');
  }
  if (
    ['REJECTED', 'REPLACEMENT_REQUIRED'].includes(input.reviewStatus) &&
    !input.rejectionReason?.trim()
  ) {
    throw conflict('A reason is required when rejecting a document');
  }
  const document = await withSqliteRetry(() =>
    prisma.admissionApplicationDocument.findFirst({
      where: {
        id: documentId,
        organizationId: context.user.organizationId,
        applicationId: application.id,
      },
      include: documentInclude(),
    }),
  );
  if (!document) throw notFound('Document was not found');
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.admissionApplicationDocument.update({
          where: { id: document.id },
          data: {
            reviewStatus: input.reviewStatus,
            rejectionReason: input.rejectionReason?.trim() || null,
            reviewedBy: context.user.id,
            reviewedAt: new Date(),
          },
          include: documentInclude(),
        });
        await recordAdmissionAudit(tx, context, {
          branchId: application.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionDocumentReviewed,
          entityType: 'AdmissionApplicationDocument',
          entityId: saved.id,
          details: { reviewStatus: saved.reviewStatus },
        });
        return saved;
      }),
    );
    return documentView(updated);
  } catch (error) {
    handleWriteError(error, 'The document review could not be saved');
  }
}

export async function downloadApplicationDocument(
  context: AuthContext,
  applicationId: string,
  documentId: string,
): Promise<{ view: DocumentView; bytes: Buffer }> {
  requirePermissionForService(context, 'student.document.view');
  const application = await loadApplication(context, applicationId);
  const document = await withSqliteRetry(() =>
    prisma.admissionApplicationDocument.findFirst({
      where: {
        id: documentId,
        organizationId: context.user.organizationId,
        applicationId: application.id,
      },
      include: { ...documentInclude(), attachment: true },
    }),
  );
  if (!document) throw notFound('Document was not found');
  const bytes = await readUpload(document.attachment.storagePath).catch(() => {
    throw notFound('Document file was not found');
  });
  return {
    view: documentView(document),
    bytes,
  };
}

export async function listDocumentCategories(context: AuthContext) {
  if (
    !hasPermission(context, 'admission.settings.manage') &&
    !hasPermission(context, 'admission.application.view') &&
    !hasPermission(context, 'student.document.upload')
  ) {
    throw new SecurityError(403, 'forbidden', 'You are not authorized to view document categories');
  }
  return withSqliteRetry(() =>
    prisma.admissionDocumentCategory.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ isActive: 'desc' }, { displayOrder: 'asc' }, { nameEn: 'asc' }],
    }),
  );
}
