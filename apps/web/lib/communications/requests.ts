import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { resolveAudienceRecipients } from './audiences';
import {
  COMMUNICATIONS_PERMISSIONS,
  REQUEST_TRANSITIONS,
  type CommunicationRequestStatus,
} from './constants';
import { notifyWorkflow } from './notifications';
import {
  accessibleBranchIds,
  assertPermission,
  communicationError,
  nextCommunicationNumber,
  normalizeOptionalText,
  pageParams,
  recordCommunicationAudit,
  requireBranch,
} from './shared';
import { getCommunicationSetting } from './settings';

export interface RequestInput {
  branchId?: string | null;
  studentId?: string | null;
  category?: string;
  subject: string;
  description: string;
  priority?: string;
  attachmentIds?: string[];
}

async function assertStudentRequesterAccess(
  context: AuthContext,
  studentId: string | null | undefined,
  branchId: string | null,
) {
  if (!studentId) return null;
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      select: { id: true, branchId: true, personProfileId: true },
    }),
  );
  if (!student) throw communicationError(404, 'student_not_found', 'Student was not found');
  if (branchId && student.branchId !== branchId) {
    throw communicationError(
      403,
      'student_branch_mismatch',
      'Student does not belong to this branch',
    );
  }
  if (context.permissions.has(COMMUNICATIONS_PERMISSIONS.requestManage)) return student;
  if (context.user.personProfileId) {
    if (student.personProfileId === context.user.personProfileId) return student;
    const link = await withSqliteRetry(() =>
      prisma.guardianStudentLink.findFirst({
        where: {
          organizationId: context.user.organizationId,
          guardianProfileId: context.user.personProfileId ?? undefined,
          studentProfileId: student.personProfileId,
        },
        select: { guardianProfileId: true },
      }),
    );
    if (link) return student;
  }
  throw communicationError(403, 'student_access_forbidden', 'You are not linked to this student');
}

export async function createRequest(context: AuthContext, input: RequestInput) {
  const student = await assertStudentRequesterAccess(
    context,
    input.studentId,
    input.branchId ?? null,
  );
  const branchId = input.branchId ?? student?.branchId ?? context.user.defaultBranchId;
  if (!branchId) throw communicationError(400, 'branch_required', 'A branch is required');
  await requireBranch(context, branchId);
  if (!context.permissions.has(COMMUNICATIONS_PERMISSIONS.requestManage)) {
    const setting = await getCommunicationSetting(context, branchId);
    if (!setting.allowParentRequests) {
      throw communicationError(403, 'requests_disabled', 'Communication requests are disabled');
    }
  }
  if (input.attachmentIds?.length) {
    const attachments = await withSqliteRetry(() =>
      prisma.attachment.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId,
          id: { in: [...new Set(input.attachmentIds ?? [])] },
        },
        select: { id: true },
      }),
    );
    if (attachments.length !== new Set(input.attachmentIds).size) {
      throw communicationError(
        400,
        'invalid_attachment',
        'One or more attachments are not accessible',
      );
    }
  }
  const setting = await getCommunicationSetting(context, branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const requestNumber = await nextCommunicationNumber(tx, {
        organizationId: context.user.organizationId,
        branchId,
        key: 'request',
        prefix: setting.requestPrefix,
      });
      const request = await tx.communicationRequest.create({
        data: {
          organizationId: context.user.organizationId,
          branchId,
          requestNumber,
          requesterId: context.user.id,
          studentId: input.studentId ?? null,
          category: input.category ?? 'GENERAL',
          subject: input.subject.trim(),
          description: input.description.trim(),
          priority: input.priority ?? 'NORMAL',
          status: 'SUBMITTED',
          createdBy: context.user.id,
          updatedBy: context.user.id,
        },
      });
      await tx.communicationRequestMessage.create({
        data: {
          organizationId: context.user.organizationId,
          requestId: request.id,
          authorId: context.user.id,
          body: input.description.trim(),
        },
      });
      await tx.communicationRequestStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          requestId: request.id,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          actorId: context.user.id,
          reason: 'Request submitted',
        },
      });
      if (input.attachmentIds?.length) {
        await tx.communicationRequestAttachment.createMany({
          data: input.attachmentIds.map((attachmentId) => ({
            organizationId: context.user.organizationId,
            requestId: request.id,
            attachmentId,
          })),
        });
      }
      await recordCommunicationAudit(tx, {
        context,
        branchId,
        action: 'communications.request.created',
        entityType: 'CommunicationRequest',
        entityId: request.id,
        details: { requestNumber, category: request.category, studentId: input.studentId ?? null },
      });
      return request;
    }),
  );
}

export async function listRequests(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    category?: string;
    assignedUserId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
    mine?: boolean;
  } = {},
) {
  const canView = context.permissions.has(COMMUNICATIONS_PERMISSIONS.requestView);
  if (!canView && !query.mine) {
    throw communicationError(403, 'forbidden', 'You cannot view communication requests');
  }
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where: Prisma.CommunicationRequestWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.mine ? { requesterId: context.user.id } : { branchId: { in: branchIds } }),
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.assignedUserId ? { assignedUserId: query.assignedUserId } : {}),
    ...(query.search
      ? {
          OR: [
            { requestNumber: { contains: query.search } },
            { subject: { contains: query.search } },
            { description: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.communicationRequest.findMany({
        where,
        skip,
        take,
        orderBy: { submittedAt: 'desc' },
        include: {
          requester: { select: { id: true, nameEn: true, nameAr: true } },
          student: {
            select: {
              id: true,
              studentNumber: true,
              personProfile: { select: { nameEn: true, nameAr: true } },
            },
          },
          assignedUser: { select: { id: true, nameEn: true, nameAr: true } },
          assignedDepartment: { select: { id: true, nameEn: true, nameAr: true } },
          _count: { select: { messages: true, attachments: true } },
        },
      }),
    ),
    withSqliteRetry(() => prisma.communicationRequest.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

async function requestAccess(context: AuthContext, requestId: string) {
  const request = await withSqliteRetry(() =>
    prisma.communicationRequest.findFirst({
      where: { id: requestId, organizationId: context.user.organizationId },
      include: {
        requester: { select: { id: true, nameEn: true, nameAr: true } },
        student: {
          select: {
            id: true,
            studentNumber: true,
            personProfile: { select: { nameEn: true, nameAr: true } },
          },
        },
        assignedUser: { select: { id: true, nameEn: true, nameAr: true } },
        assignedDepartment: { select: { id: true, nameEn: true, nameAr: true } },
        messages: { orderBy: { createdAt: 'asc' } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        attachments: {
          include: {
            attachment: {
              select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
            },
          },
        },
      },
    }),
  );
  if (!request) throw communicationError(404, 'request_not_found', 'Request was not found');
  await requireBranch(context, request.branchId);
  const allowed =
    request.requesterId === context.user.id ||
    request.assignedUserId === context.user.id ||
    context.permissions.has(COMMUNICATIONS_PERMISSIONS.requestView) ||
    context.permissions.has(COMMUNICATIONS_PERMISSIONS.requestManage);
  if (!allowed) throw communicationError(404, 'request_not_found', 'Request was not found');
  const canViewInternal = context.permissions.has(COMMUNICATIONS_PERMISSIONS.requestRespond);
  return {
    ...request,
    messages: request.messages.filter((message) => canViewInternal || !message.isInternal),
  };
}

export async function getRequest(context: AuthContext, requestId: string) {
  return requestAccess(context, requestId);
}

async function notifyUser(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  input: {
    userId: string;
    branchId: string;
    requestId: string;
    requestNumber: string;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    dedupeSuffix: string;
  },
) {
  await notifyWorkflow(tx, {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    userId: input.userId,
    category: 'GENERAL',
    priority: 'NORMAL',
    titleEn: input.titleEn,
    titleAr: input.titleAr,
    bodyEn: input.bodyEn,
    bodyAr: input.bodyAr,
    entityType: 'CommunicationRequest',
    entityId: input.requestId,
    actionUrl: `/notifications?request=${input.requestId}`,
    sourceModule: 'communications',
    dedupeKey: `communication-request:${input.requestId}:${input.userId}:${input.dedupeSuffix}`,
  });
}

export async function actOnRequest(
  context: AuthContext,
  requestId: string,
  input: {
    action: string;
    assignedDepartmentId?: string | null;
    assignedUserId?: string | null;
    reason?: string | null;
    resolutionNotes?: string | null;
    message?: string | null;
    isInternal?: boolean;
  },
) {
  const request = await requestAccess(context, requestId);
  const isRequester = request.requesterId === context.user.id;
  const actionPermission: Record<string, string> = {
    assign: COMMUNICATIONS_PERMISSIONS.requestAssign,
    start: COMMUNICATIONS_PERMISSIONS.requestRespond,
    wait: COMMUNICATIONS_PERMISSIONS.requestRespond,
    respond: COMMUNICATIONS_PERMISSIONS.requestRespond,
    resolve: COMMUNICATIONS_PERMISSIONS.requestRespond,
    close: COMMUNICATIONS_PERMISSIONS.requestRespond,
    reopen: COMMUNICATIONS_PERMISSIONS.requestManage,
    cancel: COMMUNICATIONS_PERMISSIONS.requestManage,
  };
  if (input.action !== 'cancel' || !isRequester) {
    assertPermission(
      context,
      actionPermission[input.action] ?? COMMUNICATIONS_PERMISSIONS.requestManage,
    );
  }
  if (input.action === 'assign') {
    if (input.assignedDepartmentId) {
      const department = await withSqliteRetry(() =>
        prisma.hrDepartment.findFirst({
          where: {
            id: input.assignedDepartmentId ?? undefined,
            organizationId: context.user.organizationId,
            branchId: request.branchId,
            isActive: true,
          },
          select: { id: true },
        }),
      );
      if (!department) {
        throw communicationError(404, 'department_not_found', 'Assigned department was not found');
      }
    }
    if (input.assignedUserId) {
      const user = await withSqliteRetry(() =>
        prisma.user.findFirst({
          where: {
            id: input.assignedUserId ?? undefined,
            organizationId: context.user.organizationId,
            isActive: true,
            OR: [{ allBranches: true }, { branchAccess: { some: { branchId: request.branchId } } }],
          },
          select: { id: true },
        }),
      );
      if (!user) throw communicationError(404, 'assignee_not_found', 'Assigned user was not found');
    }
    if (!input.assignedDepartmentId && !input.assignedUserId) {
      throw communicationError(400, 'assignee_required', 'A department or user is required');
    }
  }
  const statusByAction: Record<string, CommunicationRequestStatus> = {
    assign: 'ASSIGNED',
    start: 'IN_PROGRESS',
    wait: 'WAITING_FOR_REQUESTER',
    respond: 'RESPONDED',
    resolve: 'RESOLVED',
    close: 'CLOSED',
    cancel: 'CANCELLED',
    reopen: 'IN_PROGRESS',
  };
  const targetStatus = statusByAction[input.action];
  if (!targetStatus)
    throw communicationError(400, 'invalid_action', 'Request action is not supported');
  if (input.action === 'cancel' && !normalizeOptionalText(input.reason)) {
    throw communicationError(400, 'reason_required', 'A cancellation reason is required');
  }
  if (input.action === 'resolve' && !normalizeOptionalText(input.resolutionNotes)) {
    throw communicationError(400, 'resolution_required', 'Resolution notes are required');
  }
  const allowed = REQUEST_TRANSITIONS[request.status as CommunicationRequestStatus] ?? [];
  if (!allowed.includes(targetStatus)) {
    throw communicationError(
      409,
      'invalid_transition',
      `Request cannot move from ${request.status} to ${targetStatus}`,
    );
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const changed = await tx.communicationRequest.updateMany({
        where: { id: request.id, status: request.status },
        data: {
          status: targetStatus,
          ...(input.action === 'assign'
            ? {
                assignedDepartmentId: input.assignedDepartmentId ?? request.assignedDepartmentId,
                assignedUserId: input.assignedUserId ?? request.assignedUserId,
              }
            : {}),
          ...(input.action === 'respond' ? { respondedAt: new Date() } : {}),
          ...(input.action === 'resolve'
            ? {
                resolvedAt: new Date(),
                resolutionNotes: normalizeOptionalText(input.resolutionNotes),
              }
            : {}),
          ...(input.action === 'close' ? { closedAt: new Date() } : {}),
          updatedBy: context.user.id,
        },
      });
      if (changed.count !== 1) {
        throw communicationError(
          409,
          'concurrent_update',
          'The request changed; reload and try again',
        );
      }
      const updated = await tx.communicationRequest.findUniqueOrThrow({
        where: { id: request.id },
      });
      await tx.communicationRequestStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          requestId: request.id,
          fromStatus: request.status,
          toStatus: targetStatus,
          reason: normalizeOptionalText(input.reason),
          actorId: context.user.id,
        },
      });
      const message = normalizeOptionalText(input.message);
      if (message) {
        await tx.communicationRequestMessage.create({
          data: {
            organizationId: context.user.organizationId,
            requestId: request.id,
            authorId: context.user.id,
            body: message,
            isInternal: input.isInternal ?? false,
          },
        });
      }
      if (input.action === 'assign' && input.assignedUserId) {
        await notifyUser(tx, context, {
          userId: input.assignedUserId,
          branchId: request.branchId,
          requestId: request.id,
          requestNumber: request.requestNumber,
          titleEn: 'Communication request assigned',
          titleAr: 'تم إسناد طلب تواصل',
          bodyEn: `Request ${request.requestNumber} was assigned to you.`,
          bodyAr: `تم إسناد الطلب ${request.requestNumber} إليك.`,
          dedupeSuffix: `assigned:${targetStatus}:${Date.now()}`,
        });
      }
      if (!isRequester && !input.isInternal) {
        await notifyUser(tx, context, {
          userId: request.requesterId,
          branchId: request.branchId,
          requestId: request.id,
          requestNumber: request.requestNumber,
          titleEn: 'Communication request updated',
          titleAr: 'تم تحديث طلب التواصل',
          bodyEn: `Request ${request.requestNumber} is now ${targetStatus.toLowerCase().replaceAll('_', ' ')}.`,
          bodyAr: `حالة الطلب ${request.requestNumber} أصبحت ${targetStatus}.`,
          dedupeSuffix: `status:${targetStatus}`,
        });
      }
      await recordCommunicationAudit(tx, {
        context,
        branchId: request.branchId,
        action: `communications.request.${input.action}`,
        entityType: 'CommunicationRequest',
        entityId: request.id,
        details: {
          fromStatus: request.status,
          toStatus: targetStatus,
          reason: normalizeOptionalText(input.reason),
        },
      });
      return updated;
    }),
  );
}

export async function requestCounts(context: AuthContext, branchIds: string[]) {
  const rows = await withSqliteRetry(() =>
    prisma.communicationRequest.groupBy({
      by: ['status'],
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
      _count: { _all: true },
    }),
  );
  return Object.fromEntries(rows.map((row) => [row.status, row._count._all]));
}

export async function getRequestAudienceUsers(context: AuthContext, requestId: string) {
  const request = await requestAccess(context, requestId);
  return resolveAudienceRecipients(prisma, context.user.organizationId, request.branchId, [
    { targetType: 'USER', targetId: request.requesterId },
  ]);
}
