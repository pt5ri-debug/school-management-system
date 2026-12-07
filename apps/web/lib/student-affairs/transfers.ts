import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { transferEnrollmentInTransaction } from '../admissions/enrollments';
import {
  STUDENT_TRANSFER_TRANSITIONS,
  type StudentTransferStatus,
  type StudentTransferType,
} from './constants';
import {
  accessibleBranchIds,
  assertContextBranch,
  badRequest,
  conflict,
  handleWriteError,
  loadStudent,
  normalizePage,
  notFound,
  recordAffairsAudit,
  requirePermissionForService,
  toPage,
  type AffairsListQuery,
  type Page,
  type TransactionClient,
} from './shared';

export interface TransferView {
  id: string;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  transferType: string;
  status: string;
  fromEnrollmentId: string;
  fromGradeNameEn: string;
  fromSectionNameEn: string;
  toBranchId: string | null;
  toBranchNameEn: string | null;
  toGradeId: string | null;
  toGradeNameEn: string | null;
  toSectionId: string | null;
  toSectionNameEn: string | null;
  destinationSchool: string | null;
  effectiveDate: string;
  reason: string;
  rejectionReason: string | null;
  requestedBy: string;
  reviewedBy: string | null;
  approvedBy: string | null;
  completedAt: string | null;
  enrollmentTransferId: string | null;
  createdAt: string;
}

export interface TransferDetail extends TransferView {
  documents: Array<{
    id: string;
    attachmentId: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
}

function transferInclude() {
  return {
    branch: true,
    student: { include: { personProfile: true } },
    fromEnrollment: { include: { grade: true, section: true } },
    toBranch: true,
    toGrade: true,
    toSection: true,
  } satisfies Prisma.StudentTransferInclude;
}

type TransferRecord = Prisma.StudentTransferGetPayload<{
  include: ReturnType<typeof transferInclude>;
}>;

function transferView(record: TransferRecord): TransferView {
  return {
    id: record.id,
    branchId: record.branchId,
    branchNameEn: record.branch.nameEn,
    branchNameAr: record.branch.nameAr,
    studentId: record.studentId,
    studentNumber: record.student.studentNumber,
    studentNameEn: record.student.personProfile.nameEn,
    studentNameAr: record.student.personProfile.nameAr,
    transferType: record.transferType,
    status: record.status,
    fromEnrollmentId: record.fromEnrollmentId,
    fromGradeNameEn: record.fromEnrollment.grade.nameEn,
    fromSectionNameEn: record.fromEnrollment.section.nameEn,
    toBranchId: record.toBranchId,
    toBranchNameEn: record.toBranch?.nameEn ?? null,
    toGradeId: record.toGradeId,
    toGradeNameEn: record.toGrade?.nameEn ?? null,
    toSectionId: record.toSectionId,
    toSectionNameEn: record.toSection?.nameEn ?? null,
    destinationSchool: record.destinationSchool,
    effectiveDate: record.effectiveDate.toISOString(),
    reason: record.reason,
    rejectionReason: record.rejectionReason,
    requestedBy: record.requestedBy,
    reviewedBy: record.reviewedBy,
    approvedBy: record.approvedBy,
    completedAt: record.completedAt?.toISOString() ?? null,
    enrollmentTransferId: record.enrollmentTransferId,
    createdAt: record.createdAt.toISOString(),
  };
}

export async function listTransfers(
  context: AuthContext,
  query: AffairsListQuery = {},
): Promise<Page<TransferView>> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.StudentTransferWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { branchId: query.branchId }
      : branchIds
        ? { branchId: { in: branchIds } }
        : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { student: { studentNumber: { contains: query.search } } },
            { student: { personProfile: { nameEn: { contains: query.search } } } },
            { student: { personProfile: { nameAr: { contains: query.search } } } },
          ],
        }
      : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.studentTransfer.count({ where }),
      prisma.studentTransfer.findMany({
        where,
        include: transferInclude(),
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(transferView), total, page, pageSize);
}

export async function getTransfer(
  context: AuthContext,
  transferId: string,
): Promise<TransferDetail> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const record = await withSqliteRetry(() =>
    prisma.studentTransfer.findFirst({
      where: { id: transferId, organizationId: context.user.organizationId },
      include: {
        ...transferInclude(),
        documents: { include: { attachment: true }, orderBy: { createdAt: 'asc' } },
      },
    }),
  );
  if (!record) throw notFound('Transfer was not found');
  assertContextBranch(context, record.branchId);
  return {
    ...transferView(record),
    documents: record.documents.map((document) => ({
      id: document.id,
      attachmentId: document.attachmentId,
      originalName: document.attachment.originalName,
      mimeType: document.attachment.mimeType,
      sizeBytes: document.attachment.sizeBytes,
    })),
  };
}

export async function createTransfer(
  context: AuthContext,
  input: {
    studentId: string;
    fromEnrollmentId?: string;
    transferType: StudentTransferType;
    toSectionId?: string;
    destinationSchool?: string;
    effectiveDate: Date;
    reason: string;
    requestId?: string;
    attachmentIds?: string[];
  },
): Promise<TransferView> {
  requirePermissionForService(context, 'student-affairs.transfer.manage');
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await loadStudent(context, input.studentId);
        const source = await tx.studentEnrollment.findFirst({
          where: {
            organizationId: context.user.organizationId,
            studentId: student.id,
            status: 'ACTIVE',
            ...(input.fromEnrollmentId ? { id: input.fromEnrollmentId } : {}),
          },
          include: { section: true, grade: true },
          orderBy: { enrollmentDate: 'desc' },
        });
        if (!source) throw conflict('The student has no active enrollment to transfer');
        if (input.requestId) {
          const request = await tx.studentAffairsRequest.findFirst({
            where: {
              id: input.requestId,
              organizationId: context.user.organizationId,
              studentId: student.id,
              branchId: source.branchId,
            },
          });
          if (!request) throw notFound('Linked request was not found');
        }

        let toBranchId: string | null = null;
        let toGradeId: string | null = null;
        let toSectionId: string | null = null;
        if (input.transferType === 'EXTERNAL') {
          if (!input.destinationSchool?.trim()) {
            throw badRequest('A destination school is required for an external transfer');
          }
          if (input.toSectionId)
            throw badRequest('External transfers cannot target an internal section');
        } else {
          if (!input.toSectionId) throw badRequest('A target section is required');
          const target = await tx.section.findFirst({
            where: { id: input.toSectionId, organizationId: context.user.organizationId },
            include: { grade: true, academicYear: true, branch: true },
          });
          if (!target) throw notFound('Target section was not found');
          if (!context.allBranches && !context.branchIds.has(target.branchId)) {
            throw notFound('Target section was not found');
          }
          if (
            target.status !== 'ACTIVE' ||
            !target.grade.isActive ||
            !target.academicYear.isActive
          ) {
            throw conflict('The target section is not open for enrollment');
          }
          if (target.enrolledCount >= target.capacity) {
            throw conflict('The target section is at full capacity', 'section_capacity_reached');
          }
          const actualType =
            target.branchId !== source.branchId
              ? 'BRANCH'
              : target.gradeId !== source.gradeId
                ? 'GRADE'
                : 'SECTION';
          if (actualType !== input.transferType) {
            throw badRequest(`The selected target is a ${actualType.toLowerCase()} transfer`);
          }
          toBranchId = target.branchId;
          toGradeId = target.gradeId;
          toSectionId = target.id;
        }

        const created = await tx.studentTransfer.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: source.branchId,
            studentId: student.id,
            requestId: input.requestId ?? null,
            transferType: input.transferType,
            status: 'DRAFT',
            fromEnrollmentId: source.id,
            toBranchId,
            toGradeId,
            toSectionId,
            destinationSchool: input.destinationSchool?.trim() || null,
            effectiveDate: input.effectiveDate,
            reason: input.reason.trim(),
            requestedBy: context.user.id,
            createdBy: context.user.id,
          },
          include: transferInclude(),
        });
        if (input.attachmentIds?.length) {
          await linkTransferDocuments(
            tx,
            context,
            created.id,
            source.branchId,
            input.attachmentIds,
          );
        }
        await recordAffairsAudit(tx, context, {
          branchId: source.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsTransferCreated,
          entityType: 'StudentTransfer',
          entityId: created.id,
          details: { studentId: student.id, transferType: input.transferType },
        });
        return transferView(created);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The transfer could not be created');
  }
}

export async function actOnTransfer(
  context: AuthContext,
  transferId: string,
  action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'COMPLETE' | 'CANCEL',
  comment?: string,
): Promise<TransferDetail> {
  requirePermissionForService(context, 'student-affairs.transfer.manage');
  const record = await withSqliteRetry(() =>
    prisma.studentTransfer.findFirst({
      where: { id: transferId, organizationId: context.user.organizationId },
      include: { fromEnrollment: true, student: true },
    }),
  );
  if (!record) throw notFound('Transfer was not found');
  assertContextBranch(context, record.branchId);

  const target: StudentTransferStatus =
    action === 'SUBMIT'
      ? 'SUBMITTED'
      : action === 'APPROVE'
        ? 'APPROVED'
        : action === 'REJECT'
          ? 'REJECTED'
          : action === 'COMPLETE'
            ? 'COMPLETED'
            : 'CANCELLED';
  const allowed = STUDENT_TRANSFER_TRANSITIONS[record.status as StudentTransferStatus] ?? [];
  if (!allowed.includes(target)) {
    throw conflict(
      `Transfer cannot transition from ${record.status} to ${target}`,
      'invalid_transition',
    );
  }
  if (target === 'REJECTED' && !comment?.trim()) {
    throw badRequest('A rejection reason is required');
  }

  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        if (target === 'COMPLETED') {
          if (record.transferType === 'EXTERNAL') {
            await completeExternalTransfer(tx, context, record);
          } else {
            await completeInternalTransfer(tx, context, record);
          }
        }
        const updated = await tx.studentTransfer.updateMany({
          where: { id: record.id, status: record.status },
          data: {
            status: target,
            rejectionReason:
              target === 'REJECTED' ? comment?.trim() || null : record.rejectionReason,
            reviewedBy:
              target === 'APPROVED' || target === 'REJECTED' ? context.user.id : record.reviewedBy,
            approvedBy:
              target === 'APPROVED' || target === 'COMPLETED' ? context.user.id : record.approvedBy,
            completedAt: target === 'COMPLETED' ? new Date() : record.completedAt,
            updatedBy: context.user.id,
          },
        });
        if (updated.count !== 1) {
          throw conflict('The transfer changed concurrently; retry the action');
        }
        await recordAffairsAudit(tx, context, {
          branchId: record.branchId,
          action:
            target === 'COMPLETED'
              ? SECURITY_AUDIT_ACTIONS.studentAffairsTransferCompleted
              : SECURITY_AUDIT_ACTIONS.studentAffairsTransferStatusChanged,
          entityType: 'StudentTransfer',
          entityId: record.id,
          details: {
            fromStatus: record.status,
            toStatus: target,
            comment: comment?.trim() || null,
          },
        });
      }),
    );
    return getTransfer(context, transferId);
  } catch (error) {
    handleWriteError(error, 'The transfer action could not be completed');
  }
}

async function completeInternalTransfer(
  tx: TransactionClient,
  context: AuthContext,
  record: Prisma.StudentTransferGetPayload<{ include: { fromEnrollment: true; student: true } }>,
): Promise<void> {
  if (!record.toSectionId) throw conflict('The transfer has no target section');
  const created = await transferEnrollmentInTransaction(tx, context, record.fromEnrollmentId, {
    targetSectionId: record.toSectionId,
    effectiveDate: record.effectiveDate,
    reason: record.reason,
  });
  const enrollmentTransfer = await tx.enrollmentTransfer.findFirst({
    where: {
      organizationId: context.user.organizationId,
      toEnrollmentId: created.id,
    },
    select: { id: true },
  });
  if (!enrollmentTransfer) throw conflict('The enrollment transfer record was not created');
  await tx.studentTransfer.update({
    where: { id: record.id },
    data: { enrollmentTransferId: enrollmentTransfer.id },
  });
}

async function completeExternalTransfer(
  tx: TransactionClient,
  context: AuthContext,
  record: Prisma.StudentTransferGetPayload<{ include: { fromEnrollment: true; student: true } }>,
): Promise<void> {
  if (!record.destinationSchool?.trim()) {
    throw conflict('The external transfer destination is missing');
  }
  const source = await tx.studentEnrollment.findFirst({
    where: { id: record.fromEnrollmentId, organizationId: context.user.organizationId },
    include: { student: true },
  });
  if (!source) throw notFound('Source enrollment was not found');
  if (source.status !== 'ACTIVE') throw conflict('Only an active enrollment can be transferred');
  const moved = await tx.studentEnrollment.updateMany({
    where: { id: source.id, status: 'ACTIVE' },
    data: { status: 'TRANSFERRED' },
  });
  if (moved.count !== 1) throw conflict('The enrollment changed concurrently; retry the transfer');
  await tx.$executeRaw`
    UPDATE "sections"
    SET "enrolled_count" = CASE WHEN "enrolled_count" > 0 THEN "enrolled_count" - 1 ELSE 0 END,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "organization_id" = ${context.user.organizationId}
      AND "id" = ${source.sectionId}
  `;
  await tx.student.update({
    where: { id: source.studentId },
    data: { status: 'TRANSFERRED' },
  });
  await tx.studentStatusHistory.create({
    data: {
      organizationId: context.user.organizationId,
      studentId: source.studentId,
      fromStatus: source.student.status,
      toStatus: 'TRANSFERRED',
      reason: `External transfer to ${record.destinationSchool.trim()}`,
      effectiveDate: record.effectiveDate,
      changedBy: context.user.id,
    },
  });
}

async function linkTransferDocuments(
  tx: TransactionClient,
  context: AuthContext,
  transferId: string,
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
    await tx.studentTransferDocument.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        transferId,
        attachmentId,
        uploadedBy: context.user.id,
      },
    });
  }
}
