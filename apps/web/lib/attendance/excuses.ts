import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { enrollmentWindows } from './calendar';
import { ACTIVE_EXCUSE_STATUSES, type AttendanceExcuseStatus } from './constants';
import { dateKey, dateOnly, isSameOrAfter, isSameOrBefore } from './dates';
import { notifyExcuseDecision, notifyExcuseSubmitted } from './notifications';
import type { CreateExcuseInput, ExcuseActionInput } from './schemas';
import {
  assertAcademicYear,
  assertBranch,
  badRequest,
  conflict,
  handleWriteError,
  normalizePage,
  notFound,
  recordAttendanceAudit,
  requireAnyPermissionForService,
  requirePermissionForService,
  toPage,
  type Page,
} from './shared';

export interface ExcuseView {
  id: string;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  attendanceRecordId: string | null;
  dateFrom: string;
  dateTo: string;
  category: string;
  source: string;
  reason: string;
  status: AttendanceExcuseStatus;
  submittedBy: string;
  submittedAt: string;
  reviewerId: string | null;
  reviewedAt: string | null;
  decisionAt: string | null;
  reviewComments: string | null;
  rejectionReason: string | null;
  version: number;
  documents: Array<{
    id: string;
    attachmentId: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    comment: string | null;
    actorId: string;
    createdAt: string;
  }>;
}

export interface ExcuseListQuery {
  branchId?: string;
  studentId?: string;
  status?: AttendanceExcuseStatus;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

const excuseInclude = {
  branch: true,
  student: { include: { personProfile: true } },
  documents: { include: { attachment: true }, orderBy: { createdAt: 'asc' as const } },
  statusHistory: { orderBy: { createdAt: 'asc' as const } },
};

type ExcuseWithRelations = Prisma.AttendanceExcuseGetPayload<{
  include: typeof excuseInclude;
}>;

function excuseView(excuse: ExcuseWithRelations): ExcuseView {
  return {
    id: excuse.id,
    branchId: excuse.branchId,
    branchNameEn: excuse.branch.nameEn,
    branchNameAr: excuse.branch.nameAr,
    studentId: excuse.studentId,
    studentNumber: excuse.student.studentNumber,
    studentNameEn: excuse.student.personProfile.nameEn,
    studentNameAr: excuse.student.personProfile.nameAr,
    attendanceRecordId: excuse.attendanceRecordId,
    dateFrom: dateKey(excuse.dateFrom),
    dateTo: dateKey(excuse.dateTo),
    category: excuse.category,
    source: excuse.source,
    reason: excuse.reason,
    status: excuse.status as AttendanceExcuseStatus,
    submittedBy: excuse.submittedBy,
    submittedAt: excuse.submittedAt.toISOString(),
    reviewerId: excuse.reviewerId,
    reviewedAt: excuse.reviewedAt?.toISOString() ?? null,
    decisionAt: excuse.decisionAt?.toISOString() ?? null,
    reviewComments: excuse.reviewComments,
    rejectionReason: excuse.rejectionReason,
    version: excuse.version,
    documents: excuse.documents.map((document) => ({
      id: document.id,
      attachmentId: document.attachmentId,
      originalName: document.attachment.originalName,
      mimeType: document.attachment.mimeType,
      sizeBytes: document.attachment.sizeBytes,
    })),
    history: excuse.statusHistory.map((item) => ({
      id: item.id,
      fromStatus: item.fromStatus,
      toStatus: item.toStatus,
      comment: item.comment,
      actorId: item.actorId,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

async function loadExcuse(context: AuthContext, excuseId: string) {
  const excuse = await withSqliteRetry(() =>
    prisma.attendanceExcuse.findFirst({
      where: { id: excuseId, organizationId: context.user.organizationId },
      include: excuseInclude,
    }),
  );
  if (!excuse) throw notFound('Attendance excuse was not found');
  if (!context.allBranches && !context.branchIds.has(excuse.branchId)) {
    throw notFound('Attendance excuse was not found');
  }
  return excuse;
}

export async function getExcuse(context: AuthContext, excuseId: string): Promise<ExcuseView> {
  requireAnyPermissionForService(context, [
    'attendance.excuse.submit',
    'attendance.excuse.review',
    'attendance.excuse.approve',
    'attendance.excuse.reject',
  ]);
  return excuseView(await loadExcuse(context, excuseId));
}

export async function listExcuses(
  context: AuthContext,
  query: ExcuseListQuery,
): Promise<Page<ExcuseView>> {
  requireAnyPermissionForService(context, [
    'attendance.excuse.submit',
    'attendance.excuse.review',
    'attendance.excuse.approve',
    'attendance.excuse.reject',
  ]);
  if (query.branchId) await assertBranch(context, query.branchId);
  const { page, pageSize, skip } = normalizePage(query);
  const where: Prisma.AttendanceExcuseWhereInput = {
    organizationId: context.user.organizationId,
    ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
    ...(query.branchId ? { branchId: query.branchId } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from || query.to
      ? {
          dateFrom: query.from ? { gte: dateOnly(query.from) } : undefined,
          dateTo: query.to ? { lte: dateOnly(query.to) } : undefined,
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.attendanceExcuse.findMany({
        where,
        include: excuseInclude,
        orderBy: { submittedAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.attendanceExcuse.count({ where })),
  ]);
  return toPage(items.map(excuseView), total, page, pageSize);
}

async function validateEnrollmentRange(
  context: AuthContext,
  studentId: string,
  branchId: string,
  academicYearId: string | undefined,
  dateFrom: Date,
  dateTo: Date,
  attendanceRecordId?: string,
): Promise<{ enrollmentId: string; academicYearId: string }> {
  if (attendanceRecordId) {
    const record = await withSqliteRetry(() =>
      prisma.attendanceRecord.findFirst({
        where: {
          id: attendanceRecordId,
          organizationId: context.user.organizationId,
          studentId,
          branchId,
        },
        include: { register: true },
      }),
    );
    if (!record) throw notFound('Attendance record was not found');
    if (record.status !== 'ABSENT') {
      throw badRequest('An excuse can only be linked to an absent attendance record');
    }
    const recordDate = dateOnly(record.attendanceDate);
    if (!isSameOrAfter(recordDate, dateFrom) || !isSameOrBefore(recordDate, dateTo)) {
      throw badRequest('The excuse date range must include the linked absence date');
    }
    return { enrollmentId: record.enrollmentId, academicYearId: record.academicYearId };
  }
  const enrollment = await withSqliteRetry(() =>
    prisma.studentEnrollment.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId,
        branchId,
        ...(academicYearId ? { academicYearId } : {}),
        enrollmentDate: { lte: dateTo },
        status: { in: ['ACTIVE', 'COMPLETED', 'TRANSFERRED', 'WITHDRAWN'] },
      },
      orderBy: { enrollmentDate: 'desc' },
    }),
  );
  if (!enrollment) throw badRequest('No applicable enrollment was found for the excuse dates');
  const windows = await enrollmentWindows(prisma, {
    organizationId: context.user.organizationId,
    branchId,
    academicYearId: enrollment.academicYearId,
    studentId,
    from: dateFrom,
    to: dateTo,
  });
  const valid = windows.some(
    (window) => isSameOrAfter(dateFrom, window.start) && isSameOrBefore(dateTo, window.end),
  );
  if (!valid) throw badRequest('The excuse dates are outside the applicable enrollment period');
  return { enrollmentId: enrollment.id, academicYearId: enrollment.academicYearId };
}

export async function createExcuse(
  context: AuthContext,
  input: CreateExcuseInput,
): Promise<ExcuseView> {
  requirePermissionForService(context, 'attendance.excuse.submit');
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: input.studentId, organizationId: context.user.organizationId },
      include: { personProfile: true },
    }),
  );
  if (!student) throw notFound('Student was not found');
  await assertBranch(context, student.branchId);
  if (input.academicYearId) await assertAcademicYear(context, input.academicYearId);
  const dateFrom = dateOnly(input.dateFrom);
  const dateTo = dateOnly(input.dateTo);
  if (dateFrom.getTime() > dateTo.getTime()) {
    throw badRequest('Excuse start date must not be after the end date');
  }
  const enrollment = await validateEnrollmentRange(
    context,
    input.studentId,
    student.branchId,
    input.academicYearId,
    dateFrom,
    dateTo,
    input.attendanceRecordId,
  );
  const duplicate = await withSqliteRetry(() =>
    prisma.attendanceExcuse.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId: input.studentId,
        status: { in: [...ACTIVE_EXCUSE_STATUSES] },
        ...(input.attendanceRecordId
          ? { attendanceRecordId: input.attendanceRecordId }
          : {
              dateFrom: { lte: dateTo },
              dateTo: { gte: dateFrom },
            }),
      },
      select: { id: true },
    }),
  );
  if (duplicate) {
    throw conflict(
      'An active excuse already exists for the same absence or overlapping date range',
      'duplicate_excuse',
    );
  }
  const attachments = input.attachmentIds?.length
    ? await withSqliteRetry(() =>
        prisma.attachment.findMany({
          where: {
            organizationId: context.user.organizationId,
            id: { in: input.attachmentIds },
            OR: [{ branchId: student.branchId }, { branchId: null }],
          },
          select: { id: true },
        }),
      )
    : [];
  if (attachments.length !== (input.attachmentIds?.length ?? 0)) {
    throw badRequest('One or more excuse attachments were not found in the permitted branch');
  }
  try {
    const excuseId = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const excuse = await tx.attendanceExcuse.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: student.branchId,
            studentId: input.studentId,
            enrollmentId: enrollment.enrollmentId,
            attendanceRecordId: input.attendanceRecordId ?? null,
            dateFrom,
            dateTo,
            category: input.category,
            source: input.source,
            reason: input.reason.trim(),
            status: 'SUBMITTED',
            submittedBy: context.user.id,
            submittedAt: new Date(),
            createdBy: context.user.id,
            updatedBy: context.user.id,
          },
        });
        if (attachments.length > 0) {
          await tx.attendanceExcuseDocument.createMany({
            data: attachments.map((attachment) => ({
              organizationId: context.user.organizationId,
              excuseId: excuse.id,
              attachmentId: attachment.id,
              uploadedBy: context.user.id,
            })),
          });
        }
        await tx.attendanceExcuseStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            excuseId: excuse.id,
            fromStatus: null,
            toStatus: 'SUBMITTED',
            comment: null,
            actorId: context.user.id,
          },
        });
        await recordAttendanceAudit(tx, context, {
          branchId: student.branchId,
          action: SECURITY_AUDIT_ACTIONS.attendanceExcuseSubmitted,
          entityType: 'AttendanceExcuse',
          entityId: excuse.id,
          details: {
            dateFrom: dateKey(dateFrom),
            dateTo: dateKey(dateTo),
            category: input.category,
          },
        });
        await notifyExcuseSubmitted(tx, {
          organizationId: context.user.organizationId,
          branchId: student.branchId,
          excuseId: excuse.id,
          studentId: student.id,
          studentNameEn: student.personProfile.nameEn,
          studentNameAr: student.personProfile.nameAr,
          submittedBy: context.user.id,
        });
        return excuse.id;
      }),
    );
    return getExcuse(context, excuseId);
  } catch (error) {
    handleWriteError(error, 'The attendance excuse could not be submitted');
  }
}

export async function transitionExcuse(
  context: AuthContext,
  excuseId: string,
  input: ExcuseActionInput,
): Promise<ExcuseView> {
  const excuse = await loadExcuse(context, excuseId);
  const permission =
    input.action === 'APPROVE'
      ? 'attendance.excuse.approve'
      : input.action === 'REJECT'
        ? 'attendance.excuse.reject'
        : input.action === 'RESUBMIT'
          ? 'attendance.excuse.submit'
          : 'attendance.excuse.review';
  requirePermissionForService(context, permission);
  const nextStatus =
    input.action === 'START_REVIEW'
      ? 'UNDER_REVIEW'
      : input.action === 'APPROVE'
        ? 'APPROVED'
        : input.action === 'REJECT'
          ? 'REJECTED'
          : input.action === 'RETURN_FOR_CORRECTION'
            ? 'RETURNED_FOR_CORRECTION'
            : 'SUBMITTED';
  const allowed: Record<string, string[]> = {
    START_REVIEW: ['SUBMITTED', 'RETURNED_FOR_CORRECTION'],
    APPROVE: ['SUBMITTED', 'UNDER_REVIEW'],
    REJECT: ['SUBMITTED', 'UNDER_REVIEW'],
    RETURN_FOR_CORRECTION: ['SUBMITTED', 'UNDER_REVIEW'],
    RESUBMIT: ['RETURNED_FOR_CORRECTION'],
  };
  if (!allowed[input.action]?.includes(excuse.status)) {
    throw conflict(`The excuse cannot transition from ${excuse.status} using ${input.action}`);
  }
  if (input.action === 'REJECT' && !input.rejectionReason) {
    throw badRequest('A rejection reason is required');
  }
  if (input.action === 'RETURN_FOR_CORRECTION' && !input.comment) {
    throw badRequest('A correction comment is required');
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const now = new Date();
        const changed = await tx.attendanceExcuse.updateMany({
          where: {
            id: excuse.id,
            organizationId: context.user.organizationId,
            status: excuse.status,
            version: excuse.version,
          },
          data: {
            status: nextStatus,
            reviewerId: input.action === 'RESUBMIT' ? excuse.reviewerId : context.user.id,
            reviewedAt: input.action === 'RESUBMIT' ? excuse.reviewedAt : now,
            decisionAt: input.action === 'APPROVE' || input.action === 'REJECT' ? now : null,
            reviewComments: input.comment ?? excuse.reviewComments,
            rejectionReason:
              input.action === 'REJECT'
                ? input.rejectionReason?.trim()
                : input.action === 'RESUBMIT'
                  ? null
                  : excuse.rejectionReason,
            submittedAt: input.action === 'RESUBMIT' ? now : excuse.submittedAt,
            updatedBy: context.user.id,
            version: { increment: 1 },
          },
        });
        if (changed.count !== 1) {
          throw conflict('The excuse changed concurrently; retry the action');
        }
        await tx.attendanceExcuseStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            excuseId: excuse.id,
            fromStatus: excuse.status,
            toStatus: nextStatus,
            comment: input.comment ?? input.rejectionReason ?? null,
            actorId: context.user.id,
          },
        });
        await recordAttendanceAudit(tx, context, {
          branchId: excuse.branchId,
          action:
            input.action === 'APPROVE'
              ? SECURITY_AUDIT_ACTIONS.attendanceExcuseApproved
              : input.action === 'REJECT'
                ? SECURITY_AUDIT_ACTIONS.attendanceExcuseRejected
                : input.action === 'RETURN_FOR_CORRECTION'
                  ? SECURITY_AUDIT_ACTIONS.attendanceExcuseReturned
                  : SECURITY_AUDIT_ACTIONS.attendanceExcuseReviewed,
          entityType: 'AttendanceExcuse',
          entityId: excuse.id,
          details: {
            fromStatus: excuse.status,
            toStatus: nextStatus,
            comment: input.comment ?? null,
          },
        });
        if (input.action === 'APPROVE' || input.action === 'REJECT') {
          await notifyExcuseDecision(tx, {
            organizationId: context.user.organizationId,
            branchId: excuse.branchId,
            excuseId: excuse.id,
            studentId: excuse.studentId,
            studentNameEn: excuse.student.personProfile.nameEn,
            studentNameAr: excuse.student.personProfile.nameAr,
            recipientUserId: excuse.submittedBy,
            status: nextStatus,
          });
        }
      }),
    );
    return getExcuse(context, excuseId);
  } catch (error) {
    handleWriteError(error, 'The attendance excuse action could not be completed');
  }
}
