import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { getAttachment } from '../attachments';
import { recordAuditEvent } from '../audit';
import type { AuthContext } from '../security/session';
import { PROCUREMENT_AUDIT_ACTIONS, PROCUREMENT_PERMISSIONS } from './constants';
import {
  assertPermission,
  procurementError,
  recordProcurementEvent,
  requireBranch,
} from './shared';

const ENTITY_PERMISSIONS: Record<string, string> = {
  supplier: PROCUREMENT_PERMISSIONS.supplierView,
  requisition: PROCUREMENT_PERMISSIONS.requisitionView,
  quotation: PROCUREMENT_PERMISSIONS.quotationView,
  purchase_order: PROCUREMENT_PERMISSIONS.purchaseOrderView,
  receipt: PROCUREMENT_PERMISSIONS.receiptView,
  asset: PROCUREMENT_PERMISSIONS.assetsView,
};

async function entityBranch(
  context: AuthContext,
  entityType: string,
  entityId: string,
): Promise<string> {
  const organizationId = context.user.organizationId;
  if (entityType === 'supplier') {
    const row = await withSqliteRetry(() =>
      prisma.supplier.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw procurementError(404, 'not_found', 'Supplier was not found');
    return row.branchId;
  }
  if (entityType === 'requisition') {
    const row = await withSqliteRetry(() =>
      prisma.purchaseRequisition.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw procurementError(404, 'not_found', 'Requisition was not found');
    return row.branchId;
  }
  if (entityType === 'quotation') {
    const row = await withSqliteRetry(() =>
      prisma.supplierQuotation.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw procurementError(404, 'not_found', 'Quotation was not found');
    return row.branchId;
  }
  if (entityType === 'purchase_order') {
    const row = await withSqliteRetry(() =>
      prisma.purchaseOrder.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw procurementError(404, 'not_found', 'Purchase order was not found');
    return row.branchId;
  }
  if (entityType === 'receipt') {
    const row = await withSqliteRetry(() =>
      prisma.goodsReceipt.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw procurementError(404, 'not_found', 'Goods receipt was not found');
    return row.branchId;
  }
  if (entityType === 'asset') {
    const row = await withSqliteRetry(() =>
      prisma.fixedAsset.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw procurementError(404, 'not_found', 'Fixed asset was not found');
    return row.branchId;
  }
  throw procurementError(400, 'invalid_entity', 'Unsupported document entity');
}

export async function linkProcurementDocument(
  context: AuthContext,
  input: {
    entityType: string;
    entityId: string;
    attachmentId: string;
    documentType: string;
    notes?: string | null;
  },
) {
  const permission = ENTITY_PERMISSIONS[input.entityType];
  if (!permission) throw procurementError(400, 'invalid_entity', 'Unsupported document entity');
  assertPermission(context, permission);
  const branchId = await entityBranch(context, input.entityType, input.entityId);
  await requireBranch(context, branchId);
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: { id: input.attachmentId, organizationId: context.user.organizationId },
    }),
  );
  if (!attachment) throw procurementError(404, 'attachment_not_found', 'Attachment was not found');
  if (attachment.branchId && attachment.branchId !== branchId) {
    throw procurementError(404, 'attachment_not_found', 'Attachment was not found');
  }
  const document = await withSqliteRetry(() =>
    prisma.procurementDocument.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        entityType: input.entityType,
        entityId: input.entityId,
        attachmentId: input.attachmentId,
        documentType: input.documentType,
        notes: input.notes ?? null,
        uploadedBy: context.user.id,
      },
    }),
  );
  await recordProcurementEvent(prisma, {
    context,
    branchId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: PROCUREMENT_AUDIT_ACTIONS.documentLinked,
    details: { documentId: document.id, documentType: input.documentType },
  });
  return document;
}

export async function listProcurementDocuments(
  context: AuthContext,
  entityType: string,
  entityId: string,
) {
  const permission = ENTITY_PERMISSIONS[entityType];
  if (!permission) throw procurementError(400, 'invalid_entity', 'Unsupported document entity');
  assertPermission(context, permission);
  const branchId = await entityBranch(context, entityType, entityId);
  await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.procurementDocument.findMany({
      where: {
        organizationId: context.user.organizationId,
        entityType,
        entityId,
      },
      include: {
        attachment: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  );
}

export async function getProcurementDocumentFile(context: AuthContext, documentId: string) {
  const document = await withSqliteRetry(() =>
    prisma.procurementDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
    }),
  );
  if (!document) throw procurementError(404, 'document_not_found', 'Document was not found');
  const permission = ENTITY_PERMISSIONS[document.entityType];
  if (!permission) throw procurementError(400, 'invalid_entity', 'Unsupported document entity');
  assertPermission(context, permission);
  await requireBranch(context, document.branchId);
  const file = await getAttachment(document.attachmentId, {
    organizationId: context.user.organizationId,
    branchId: document.branchId,
  });
  await recordAuditEvent(prisma, {
    organizationId: context.user.organizationId,
    branchId: document.branchId,
    actorType: 'user',
    actorId: context.user.id,
    action: 'procurement.document.accessed',
    entityType: 'procurement_document',
    entityId: document.id,
    details: { attachmentId: document.attachmentId, entityType: document.entityType },
  });
  return file;
}
