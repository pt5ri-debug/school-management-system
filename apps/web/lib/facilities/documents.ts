import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { getAttachment } from '../attachments';
import type { AuthContext } from '../security/session';
import { FACILITIES_PERMISSIONS, MAINTENANCE_PERMISSIONS } from './constants';
import {
  assertPermission,
  maintenanceError,
  recordMaintenanceEvent,
  requireBranch,
} from './shared';

const ENTITY_PERMISSIONS: Record<string, string> = {
  facility: FACILITIES_PERMISSIONS.view,
  facility_component: FACILITIES_PERMISSIONS.view,
  maintenance_request: MAINTENANCE_PERMISSIONS.requestView,
  work_order: MAINTENANCE_PERMISSIONS.workOrderView,
  maintenance_inspection: MAINTENANCE_PERMISSIONS.inspectionView,
  maintenance_contract: MAINTENANCE_PERMISSIONS.contractManage,
  contractor_service: MAINTENANCE_PERMISSIONS.contractorManage,
  preventive_plan: MAINTENANCE_PERMISSIONS.workOrderView,
};

async function entityBranch(
  context: AuthContext,
  entityType: string,
  entityId: string,
): Promise<{ branchId: string; workOrderId: string | null; inspectionId: string | null }> {
  const organizationId = context.user.organizationId;
  if (entityType === 'facility') {
    const row = await withSqliteRetry(() =>
      prisma.facility.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Facility was not found');
    return { branchId: row.branchId, workOrderId: null, inspectionId: null };
  }
  if (entityType === 'facility_component') {
    const row = await withSqliteRetry(() =>
      prisma.facilityComponent.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Component was not found');
    return { branchId: row.branchId, workOrderId: null, inspectionId: null };
  }
  if (entityType === 'maintenance_request') {
    const row = await withSqliteRetry(() =>
      prisma.maintenanceRequest.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Maintenance request was not found');
    return { branchId: row.branchId, workOrderId: null, inspectionId: null };
  }
  if (entityType === 'work_order') {
    const row = await withSqliteRetry(() =>
      prisma.workOrder.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Work order was not found');
    return { branchId: row.branchId, workOrderId: row.id, inspectionId: null };
  }
  if (entityType === 'maintenance_inspection') {
    const row = await withSqliteRetry(() =>
      prisma.maintenanceInspection.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Inspection was not found');
    return { branchId: row.branchId, workOrderId: row.workOrderId, inspectionId: row.id };
  }
  if (entityType === 'maintenance_contract') {
    const row = await withSqliteRetry(() =>
      prisma.maintenanceContract.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Maintenance contract was not found');
    return { branchId: row.branchId, workOrderId: null, inspectionId: null };
  }
  if (entityType === 'contractor_service') {
    const row = await withSqliteRetry(() =>
      prisma.contractorService.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Contractor service was not found');
    return { branchId: row.branchId, workOrderId: row.workOrderId, inspectionId: null };
  }
  if (entityType === 'preventive_plan') {
    const row = await withSqliteRetry(() =>
      prisma.preventivePlan.findFirst({ where: { id: entityId, organizationId } }),
    );
    if (!row) throw maintenanceError(404, 'not_found', 'Preventive plan was not found');
    return { branchId: row.branchId, workOrderId: null, inspectionId: null };
  }
  throw maintenanceError(400, 'invalid_entity', 'Unsupported document entity');
}

export async function linkMaintenanceDocument(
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
  if (!permission) throw maintenanceError(400, 'invalid_entity', 'Unsupported document entity');
  assertPermission(context, permission);
  const { branchId, workOrderId, inspectionId } = await entityBranch(
    context,
    input.entityType,
    input.entityId,
  );
  await requireBranch(context, branchId);
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: { id: input.attachmentId, organizationId: context.user.organizationId },
    }),
  );
  if (!attachment) throw maintenanceError(404, 'attachment_not_found', 'Attachment was not found');
  if (attachment.branchId && attachment.branchId !== branchId) {
    throw maintenanceError(404, 'attachment_not_found', 'Attachment was not found');
  }
  const document = await withSqliteRetry(() =>
    prisma.maintenanceDocument.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        entityType: input.entityType,
        entityId: input.entityId,
        attachmentId: input.attachmentId,
        documentType: input.documentType,
        notes: input.notes ?? null,
        uploadedBy: context.user.id,
        workOrderId,
        inspectionId,
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: 'maintenance.document.linked',
    details: { documentId: document.id, documentType: input.documentType },
  });
  return document;
}

export async function listMaintenanceDocuments(
  context: AuthContext,
  entityType: string,
  entityId: string,
) {
  const permission = ENTITY_PERMISSIONS[entityType];
  if (!permission) throw maintenanceError(400, 'invalid_entity', 'Unsupported document entity');
  assertPermission(context, permission);
  const { branchId } = await entityBranch(context, entityType, entityId);
  await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.maintenanceDocument.findMany({
      where: { organizationId: context.user.organizationId, entityType, entityId },
      include: { attachment: true },
      orderBy: { createdAt: 'desc' },
    }),
  );
}

export async function getMaintenanceDocumentFile(context: AuthContext, documentId: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.attachmentView);
  const document = await withSqliteRetry(() =>
    prisma.maintenanceDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      include: { attachment: true },
    }),
  );
  if (!document) throw maintenanceError(404, 'document_not_found', 'Document was not found');
  await requireBranch(context, document.branchId);
  const { view, bytes } = await getAttachment(document.attachmentId, {
    organizationId: context.user.organizationId,
    branchId: document.branchId,
  });
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: document.branchId,
    entityType: document.entityType,
    entityId: document.entityId,
    action: 'maintenance.document.accessed',
    details: { documentId: document.id, attachmentId: document.attachmentId },
  });
  return { view, bytes, document };
}
