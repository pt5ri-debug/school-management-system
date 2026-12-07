import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { withdrawEnrollmentInTransaction } from '../admissions/enrollments';
import { STUDENT_WITHDRAWAL_TRANSITIONS, type StudentWithdrawalStatus } from './constants';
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

export interface ClearanceItemView {
  id: string;
  requirementId: string;
  nameEn: string;
  nameAr: string;
  isRequired: boolean;
  source: string;
  status: string;
  notes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface WithdrawalView {
  id: string;
  branchId: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  enrollmentId: string;
  status: string;
  reason: string;
  requestedEffectiveDate: string;
  finalWithdrawalDate: string | null;
  rejectionReason: string | null;
  requestedBy: string;
  reviewedBy: string | null;
  approvedBy: string | null;
  completedAt: string | null;
  clearance: {
    id: string;
    status: string;
    completedAt: string | null;
    items: ClearanceItemView[];
  } | null;
  createdAt: string;
}

function withdrawalInclude() {
  return {
    student: { include: { personProfile: true } },
    clearance: { include: { items: { orderBy: { createdAt: 'asc' as const } } } },
  } satisfies Prisma.StudentWithdrawalInclude;
}

type WithdrawalRecord = Prisma.StudentWithdrawalGetPayload<{
  include: ReturnType<typeof withdrawalInclude>;
}>;

function withdrawalView(record: WithdrawalRecord): WithdrawalView {
  return {
    id: record.id,
    branchId: record.branchId,
    studentId: record.studentId,
    studentNumber: record.student.studentNumber,
    studentNameEn: record.student.personProfile.nameEn,
    studentNameAr: record.student.personProfile.nameAr,
    enrollmentId: record.enrollmentId,
    status: record.status,
    reason: record.reason,
    requestedEffectiveDate: record.requestedEffectiveDate.toISOString(),
    finalWithdrawalDate: record.finalWithdrawalDate?.toISOString() ?? null,
    rejectionReason: record.rejectionReason,
    requestedBy: record.requestedBy,
    reviewedBy: record.reviewedBy,
    approvedBy: record.approvedBy,
    completedAt: record.completedAt?.toISOString() ?? null,
    clearance: record.clearance
      ? {
          id: record.clearance.id,
          status: record.clearance.status,
          completedAt: record.clearance.completedAt?.toISOString() ?? null,
          items: record.clearance.items.map((item) => ({
            id: item.id,
            requirementId: item.requirementId,
            nameEn: item.nameEn,
            nameAr: item.nameAr,
            isRequired: item.isRequired,
            source: item.source,
            status: item.status,
            notes: item.notes,
            reviewedBy: item.reviewedBy,
            reviewedAt: item.reviewedAt?.toISOString() ?? null,
          })),
        }
      : null,
    createdAt: record.createdAt.toISOString(),
  };
}

export async function listWithdrawals(
  context: AuthContext,
  query: AffairsListQuery = {},
): Promise<Page<WithdrawalView>> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.StudentWithdrawalWhereInput = {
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
      prisma.studentWithdrawal.count({ where }),
      prisma.studentWithdrawal.findMany({
        where,
        include: withdrawalInclude(),
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(withdrawalView), total, page, pageSize);
}

export async function getWithdrawal(
  context: AuthContext,
  withdrawalId: string,
): Promise<WithdrawalView> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const record = await withSqliteRetry(() =>
    prisma.studentWithdrawal.findFirst({
      where: { id: withdrawalId, organizationId: context.user.organizationId },
      include: withdrawalInclude(),
    }),
  );
  if (!record) throw notFound('Withdrawal was not found');
  assertContextBranch(context, record.branchId);
  return withdrawalView(record);
}

export async function createWithdrawal(
  context: AuthContext,
  input: {
    studentId: string;
    enrollmentId?: string;
    reason: string;
    requestedEffectiveDate: Date;
    requestId?: string;
  },
): Promise<WithdrawalView> {
  requirePermissionForService(context, 'student-affairs.withdrawal.manage');
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await loadStudent(context, input.studentId);
        const enrollment = await tx.studentEnrollment.findFirst({
          where: {
            organizationId: context.user.organizationId,
            studentId: student.id,
            status: 'ACTIVE',
            ...(input.enrollmentId ? { id: input.enrollmentId } : {}),
          },
          orderBy: { enrollmentDate: 'desc' },
        });
        if (!enrollment) throw conflict('The student has no active enrollment to withdraw');
        const openWithdrawal = await tx.studentWithdrawal.findFirst({
          where: {
            organizationId: context.user.organizationId,
            enrollmentId: enrollment.id,
            status: { in: ['DRAFT', 'SUBMITTED', 'APPROVED'] },
          },
          select: { id: true },
        });
        if (openWithdrawal) {
          throw conflict('An open withdrawal already exists for this enrollment');
        }
        if (input.requestId) {
          const request = await tx.studentAffairsRequest.findFirst({
            where: {
              id: input.requestId,
              organizationId: context.user.organizationId,
              studentId: student.id,
              branchId: enrollment.branchId,
            },
          });
          if (!request) throw notFound('Linked request was not found');
        }
        const created = await tx.studentWithdrawal.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: enrollment.branchId,
            studentId: student.id,
            enrollmentId: enrollment.id,
            requestId: input.requestId ?? null,
            status: 'DRAFT',
            reason: input.reason.trim(),
            requestedEffectiveDate: input.requestedEffectiveDate,
            requestedBy: context.user.id,
            createdBy: context.user.id,
          },
        });
        await createClearanceSnapshot(tx, context, created.id, student.id);
        const full = await tx.studentWithdrawal.findUniqueOrThrow({
          where: { id: created.id },
          include: withdrawalInclude(),
        });
        await recordAffairsAudit(tx, context, {
          branchId: enrollment.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsWithdrawalCreated,
          entityType: 'StudentWithdrawal',
          entityId: created.id,
          details: { studentId: student.id, enrollmentId: enrollment.id },
        });
        return withdrawalView(full);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The withdrawal could not be created');
  }
}

async function createClearanceSnapshot(
  tx: TransactionClient,
  context: AuthContext,
  withdrawalId: string,
  studentId: string,
): Promise<void> {
  const requirements = await tx.clearanceRequirement.findMany({
    where: { organizationId: context.user.organizationId, isActive: true },
    orderBy: [{ displayOrder: 'asc' }, { nameEn: 'asc' }],
  });
  const clearance = await tx.studentClearance.create({
    data: {
      organizationId: context.user.organizationId,
      withdrawalId,
      studentId,
      status: requirements.length === 0 ? 'APPROVED' : 'PENDING',
      completedAt: requirements.length === 0 ? new Date() : null,
      completedBy: requirements.length === 0 ? context.user.id : null,
    },
  });
  for (const requirement of requirements) {
    await tx.studentClearanceItem.create({
      data: {
        organizationId: context.user.organizationId,
        clearanceId: clearance.id,
        requirementId: requirement.id,
        nameEn: requirement.nameEn,
        nameAr: requirement.nameAr,
        isRequired: requirement.isRequired,
        source: requirement.source,
        status: 'PENDING',
        notes:
          requirement.source === 'FINANCE' || requirement.source === 'LIBRARY'
            ? 'External module not integrated; manual confirmation is required.'
            : null,
      },
    });
  }
}

export async function updateClearanceItem(
  context: AuthContext,
  withdrawalId: string,
  input: { itemId: string; status: string; notes?: string | null },
): Promise<WithdrawalView> {
  requirePermissionForService(context, 'student-affairs.withdrawal.manage');
  const withdrawal = await getWithdrawal(context, withdrawalId);
  if (!withdrawal.clearance) throw notFound('Clearance was not found');
  if (!['DRAFT', 'SUBMITTED', 'APPROVED'].includes(withdrawal.status)) {
    throw conflict('Clearance cannot be changed after the withdrawal is closed');
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const item = await tx.studentClearanceItem.findFirst({
          where: {
            id: input.itemId,
            organizationId: context.user.organizationId,
            clearanceId: withdrawal.clearance?.id,
          },
        });
        if (!item) throw notFound('Clearance item was not found');
        await tx.studentClearanceItem.update({
          where: { id: item.id },
          data: {
            status: input.status,
            notes: input.notes?.trim() || item.notes,
            reviewedBy: context.user.id,
            reviewedAt: new Date(),
          },
        });
        const items = await tx.studentClearanceItem.findMany({
          where: { clearanceId: item.clearanceId },
        });
        const blocked = items.some(
          (entry) =>
            entry.isRequired && !['APPROVED', 'WAIVED', 'NOT_APPLICABLE'].includes(entry.status),
        );
        await tx.studentClearance.update({
          where: { id: item.clearanceId },
          data: {
            status: blocked ? 'PENDING' : 'APPROVED',
            completedAt: blocked ? null : new Date(),
            completedBy: blocked ? null : context.user.id,
          },
        });
        await recordAffairsAudit(tx, context, {
          branchId: withdrawal.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsClearanceUpdated,
          entityType: 'StudentClearanceItem',
          entityId: item.id,
          details: { status: input.status },
        });
      }),
    );
    return getWithdrawal(context, withdrawalId);
  } catch (error) {
    handleWriteError(error, 'The clearance item could not be updated');
  }
}

export async function actOnWithdrawal(
  context: AuthContext,
  withdrawalId: string,
  action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'COMPLETE' | 'CANCEL',
  comment?: string,
): Promise<WithdrawalView> {
  requirePermissionForService(context, 'student-affairs.withdrawal.manage');
  const record = await withSqliteRetry(() =>
    prisma.studentWithdrawal.findFirst({
      where: { id: withdrawalId, organizationId: context.user.organizationId },
      include: withdrawalInclude(),
    }),
  );
  if (!record) throw notFound('Withdrawal was not found');
  assertContextBranch(context, record.branchId);

  const target: StudentWithdrawalStatus =
    action === 'SUBMIT'
      ? 'SUBMITTED'
      : action === 'APPROVE'
        ? 'APPROVED'
        : action === 'REJECT'
          ? 'REJECTED'
          : action === 'COMPLETE'
            ? 'COMPLETED'
            : 'CANCELLED';
  const allowed = STUDENT_WITHDRAWAL_TRANSITIONS[record.status as StudentWithdrawalStatus] ?? [];
  if (!allowed.includes(target)) {
    throw conflict(
      `Withdrawal cannot transition from ${record.status} to ${target}`,
      'invalid_transition',
    );
  }
  if (target === 'REJECTED' && !comment?.trim()) {
    throw badRequest('A rejection reason is required');
  }
  if (target === 'COMPLETED') {
    if (!record.clearance || record.clearance.status !== 'APPROVED') {
      throw conflict('All required clearance items must be approved before withdrawal completion');
    }
  }

  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        if (target === 'COMPLETED') {
          await withdrawEnrollmentInTransaction(tx, context, record.enrollmentId, record.reason);
        }
        const updated = await tx.studentWithdrawal.updateMany({
          where: { id: record.id, status: record.status },
          data: {
            status: target,
            rejectionReason:
              target === 'REJECTED' ? comment?.trim() || null : record.rejectionReason,
            reviewedBy:
              target === 'APPROVED' || target === 'REJECTED' ? context.user.id : record.reviewedBy,
            approvedBy:
              target === 'APPROVED' || target === 'COMPLETED' ? context.user.id : record.approvedBy,
            finalWithdrawalDate:
              target === 'COMPLETED' ? record.requestedEffectiveDate : record.finalWithdrawalDate,
            completedAt: target === 'COMPLETED' ? new Date() : record.completedAt,
            updatedBy: context.user.id,
          },
        });
        if (updated.count !== 1) {
          throw conflict('The withdrawal changed concurrently; retry the action');
        }
        await recordAffairsAudit(tx, context, {
          branchId: record.branchId,
          action:
            target === 'COMPLETED'
              ? SECURITY_AUDIT_ACTIONS.studentAffairsWithdrawalCompleted
              : SECURITY_AUDIT_ACTIONS.studentAffairsWithdrawalStatusChanged,
          entityType: 'StudentWithdrawal',
          entityId: record.id,
          details: {
            fromStatus: record.status,
            toStatus: target,
            comment: comment?.trim() || null,
          },
        });
      }),
    );
    return getWithdrawal(context, withdrawalId);
  } catch (error) {
    handleWriteError(error, 'The withdrawal action could not be completed');
  }
}
