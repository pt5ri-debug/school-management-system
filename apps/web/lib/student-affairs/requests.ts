import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { STUDENT_AFFAIRS_REQUEST_TRANSITIONS, type StudentAffairsRequestStatus } from './constants';
import {
  accessibleBranchIds,
  assertContextBranch,
  badRequest,
  conflict,
  ensureStudentAffairsSettings,
  formatNumber,
  handleWriteError,
  loadStudent,
  nextNumber,
  normalizePage,
  notFound,
  recordAffairsAudit,
  requirePermissionForService,
  toPage,
  type AffairsListQuery,
  type Page,
  type TransactionClient,
} from './shared';

export interface RequestTypeView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  category: string;
  requiresApproval: boolean;
  isActive: boolean;
  displayOrder: number;
}

export interface RequestView {
  id: string;
  requestNumber: string;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  requestTypeId: string;
  typeCode: string;
  typeNameEn: string;
  typeNameAr: string;
  status: string;
  priority: string;
  description: string;
  submittedById: string | null;
  assignedToId: string | null;
  reviewComments: string | null;
  decision: string | null;
  rejectionReason: string | null;
  submittedAt: string | null;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestDetail extends RequestView {
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    comment: string | null;
    actorId: string;
    createdAt: string;
  }>;
  documents: Array<{
    id: string;
    attachmentId: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: string;
  }>;
}

function requestInclude() {
  return {
    branch: true,
    student: { include: { personProfile: true } },
    requestType: true,
  } satisfies Prisma.StudentAffairsRequestInclude;
}

type RequestRecord = Prisma.StudentAffairsRequestGetPayload<{
  include: ReturnType<typeof requestInclude>;
}>;

function requestView(record: RequestRecord): RequestView {
  return {
    id: record.id,
    requestNumber: record.requestNumber,
    branchId: record.branchId,
    branchNameEn: record.branch.nameEn,
    branchNameAr: record.branch.nameAr,
    studentId: record.studentId,
    studentNumber: record.student.studentNumber,
    studentNameEn: record.student.personProfile.nameEn,
    studentNameAr: record.student.personProfile.nameAr,
    requestTypeId: record.requestTypeId,
    typeCode: record.requestType.code,
    typeNameEn: record.requestType.nameEn,
    typeNameAr: record.requestType.nameAr,
    status: record.status,
    priority: record.priority,
    description: record.description,
    submittedById: record.submittedById,
    assignedToId: record.assignedToId,
    reviewComments: record.reviewComments,
    decision: record.decision,
    rejectionReason: record.rejectionReason,
    submittedAt: record.submittedAt?.toISOString() ?? null,
    dueDate: record.dueDate?.toISOString() ?? null,
    completedAt: record.completedAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function listRequestTypes(context: AuthContext): Promise<RequestTypeView[]> {
  requirePermissionForService(context, 'student-affairs.request.view');
  await ensureStudentAffairsSettings(prisma, context.user.organizationId);
  const records = await withSqliteRetry(() =>
    prisma.studentAffairsRequestType.findMany({
      where: { organizationId: context.user.organizationId, isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { nameEn: 'asc' }],
    }),
  );
  return records.map((record) => ({
    id: record.id,
    code: record.code,
    nameEn: record.nameEn,
    nameAr: record.nameAr,
    category: record.category,
    requiresApproval: record.requiresApproval,
    isActive: record.isActive,
    displayOrder: record.displayOrder,
  }));
}

export async function listRequests(
  context: AuthContext,
  query: AffairsListQuery = {},
): Promise<Page<RequestView>> {
  requirePermissionForService(context, 'student-affairs.request.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.StudentAffairsRequestWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { branchId: query.branchId }
      : branchIds
        ? { branchId: { in: branchIds } }
        : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.requestTypeId ? { requestTypeId: query.requestTypeId } : {}),
    ...(query.search
      ? {
          OR: [
            { requestNumber: { contains: query.search } },
            { student: { studentNumber: { contains: query.search } } },
            { student: { personProfile: { nameEn: { contains: query.search } } } },
            { student: { personProfile: { nameAr: { contains: query.search } } } },
          ],
        }
      : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.studentAffairsRequest.count({ where }),
      prisma.studentAffairsRequest.findMany({
        where,
        include: requestInclude(),
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(requestView), total, page, pageSize);
}

export async function getRequest(context: AuthContext, requestId: string): Promise<RequestDetail> {
  requirePermissionForService(context, 'student-affairs.request.view');
  const record = await withSqliteRetry(() =>
    prisma.studentAffairsRequest.findFirst({
      where: { id: requestId, organizationId: context.user.organizationId },
      include: {
        ...requestInclude(),
        statusHistory: { orderBy: { createdAt: 'asc' } },
        documents: {
          include: { attachment: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
  );
  if (!record) throw notFound('Request was not found');
  assertContextBranch(context, record.branchId);
  return {
    ...requestView(record),
    history: record.statusHistory.map((entry) => ({
      id: entry.id,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      comment: entry.comment,
      actorId: entry.actorId,
      createdAt: entry.createdAt.toISOString(),
    })),
    documents: record.documents.map((document) => ({
      id: document.id,
      attachmentId: document.attachmentId,
      originalName: document.attachment.originalName,
      mimeType: document.attachment.mimeType,
      sizeBytes: document.attachment.sizeBytes,
      createdAt: document.createdAt.toISOString(),
    })),
  };
}

export async function createRequest(
  context: AuthContext,
  input: {
    studentId: string;
    requestTypeId: string;
    description: string;
    priority?: string;
    dueDate?: Date;
    assignedToId?: string;
    attachmentIds?: string[];
  },
): Promise<RequestView> {
  requirePermissionForService(context, 'student-affairs.request.create');
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await loadStudent(context, input.studentId);
        await ensureStudentAffairsSettings(tx, context.user.organizationId);
        const requestType = await tx.studentAffairsRequestType.findFirst({
          where: {
            id: input.requestTypeId,
            organizationId: context.user.organizationId,
            isActive: true,
          },
        });
        if (!requestType) throw notFound('Request type was not found');
        if (input.assignedToId) {
          await assertAssignableUser(tx, context, input.assignedToId, student.branchId);
        }
        const year = new Date().getUTCFullYear();
        const sequence = await nextNumber(tx, context.user.organizationId, 'AFFAIRS_REQUEST');
        const requestNumber = formatNumber('REQ', sequence, year);
        const created = await tx.studentAffairsRequest.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: student.branchId,
            studentId: student.id,
            requestTypeId: requestType.id,
            requestNumber,
            status: 'DRAFT',
            priority: input.priority ?? 'NORMAL',
            description: input.description.trim(),
            assignedToId: input.assignedToId ?? null,
            dueDate: input.dueDate ?? null,
            createdBy: context.user.id,
          },
          include: requestInclude(),
        });
        await tx.studentAffairsRequestStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            requestId: created.id,
            fromStatus: null,
            toStatus: 'DRAFT',
            comment: 'Request created',
            actorId: context.user.id,
          },
        });
        if (input.attachmentIds?.length) {
          await linkAttachments(tx, context, created.id, student.branchId, input.attachmentIds);
        }
        await recordAffairsAudit(tx, context, {
          branchId: student.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsRequestCreated,
          entityType: 'StudentAffairsRequest',
          entityId: created.id,
          details: { requestNumber, requestTypeId: requestType.id, studentId: student.id },
        });
        return requestView(created);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The request could not be created');
  }
}

export async function transitionRequest(
  context: AuthContext,
  requestId: string,
  input: {
    status: StudentAffairsRequestStatus;
    comment?: string;
    rejectionReason?: string;
    assignedToId?: string | null;
    decision?: string;
  },
): Promise<RequestDetail> {
  const record = await withSqliteRetry(() =>
    prisma.studentAffairsRequest.findFirst({
      where: { id: requestId, organizationId: context.user.organizationId },
      include: requestInclude(),
    }),
  );
  if (!record) throw notFound('Request was not found');
  assertContextBranch(context, record.branchId);

  const from = record.status as StudentAffairsRequestStatus;
  const allowed = STUDENT_AFFAIRS_REQUEST_TRANSITIONS[from] ?? [];
  if (!allowed.includes(input.status)) {
    throw conflict(
      `Request cannot transition from ${from} to ${input.status}`,
      'invalid_transition',
    );
  }
  assertTransitionPermission(context, input.status);
  if (input.status === 'REJECTED' && !input.rejectionReason?.trim()) {
    throw badRequest('A rejection reason is required');
  }
  if (input.status === 'RETURNED_FOR_CORRECTION' && !input.comment?.trim()) {
    throw badRequest('Correction notes are required when returning a request');
  }
  if (input.status === 'SUBMITTED' && !input.comment?.trim()) {
    input.comment = 'Request submitted';
  }
  if (input.assignedToId) {
    await withSqliteRetry(() =>
      assertAssignableUser(prisma, context, input.assignedToId as string, record.branchId),
    );
  }

  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.studentAffairsRequest.updateMany({
          where: { id: record.id, status: from },
          data: {
            status: input.status,
            assignedToId:
              input.assignedToId === undefined ? record.assignedToId : input.assignedToId,
            reviewComments: input.comment?.trim() || record.reviewComments,
            rejectionReason: input.rejectionReason?.trim() || null,
            decision: input.decision?.trim() || null,
            submittedById: input.status === 'SUBMITTED' ? context.user.id : record.submittedById,
            submittedAt: input.status === 'SUBMITTED' ? new Date() : record.submittedAt,
            completedAt: input.status === 'COMPLETED' ? new Date() : record.completedAt,
            updatedBy: context.user.id,
          },
        });
        if (updated.count !== 1) {
          throw conflict('The request changed concurrently; retry the transition');
        }
        await tx.studentAffairsRequestStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            requestId: record.id,
            fromStatus: from,
            toStatus: input.status,
            comment: input.comment?.trim() || input.rejectionReason?.trim() || null,
            actorId: context.user.id,
          },
        });
        await recordAffairsAudit(tx, context, {
          branchId: record.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsRequestStatusChanged,
          entityType: 'StudentAffairsRequest',
          entityId: record.id,
          details: { fromStatus: from, toStatus: input.status },
        });
      }),
    );
    return getRequest(context, requestId);
  } catch (error) {
    handleWriteError(error, 'The request status could not be changed');
  }
}

function assertTransitionPermission(
  context: AuthContext,
  status: StudentAffairsRequestStatus,
): void {
  if (status === 'SUBMITTED') {
    requirePermissionForService(context, 'student-affairs.request.create');
    return;
  }
  if (status === 'REJECTED') {
    requirePermissionForService(context, 'student-affairs.request.reject');
    return;
  }
  if (status === 'APPROVED' || status === 'COMPLETED') {
    requirePermissionForService(context, 'student-affairs.request.approve');
    return;
  }
  requirePermissionForService(context, 'student-affairs.request.review');
}

async function assertAssignableUser(
  client: Pick<typeof prisma, 'user'> | TransactionClient,
  context: AuthContext,
  userId: string,
  branchId: string,
): Promise<void> {
  const user = await client.user.findFirst({
    where: { id: userId, organizationId: context.user.organizationId, isActive: true },
    include: { branchAccess: true },
  });
  if (!user) throw notFound('Assigned user was not found');
  if (!user.allBranches && !user.branchAccess.some((access) => access.branchId === branchId)) {
    throw badRequest('The assigned user does not have access to this branch');
  }
}

async function linkAttachments(
  tx: TransactionClient,
  context: AuthContext,
  requestId: string,
  branchId: string,
  attachmentIds: string[],
): Promise<void> {
  for (const attachmentId of attachmentIds) {
    const attachment = await tx.attachment.findFirst({
      where: { id: attachmentId, organizationId: context.user.organizationId },
    });
    if (!attachment) throw notFound('Attachment was not found');
    if (attachment.branchId && attachment.branchId !== branchId) {
      throw badRequest('Attachment belongs to another branch');
    }
    await tx.studentAffairsRequestDocument.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        requestId,
        attachmentId,
        uploadedBy: context.user.id,
      },
    });
  }
}
