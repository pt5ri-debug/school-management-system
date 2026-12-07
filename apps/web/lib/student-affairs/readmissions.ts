import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { createEnrollmentInTransaction } from '../admissions/enrollments';
import { STUDENT_RE_ADMISSION_TRANSITIONS, type StudentReAdmissionStatus } from './constants';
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
} from './shared';

export interface ReAdmissionView {
  id: string;
  branchId: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  withdrawalId: string;
  sectionId: string | null;
  sectionNameEn: string | null;
  sectionNameAr: string | null;
  newEnrollmentId: string | null;
  status: string;
  reason: string;
  effectiveDate: string;
  rejectionReason: string | null;
  requestedBy: string;
  approvedBy: string | null;
  completedAt: string | null;
  createdAt: string;
}

function reAdmissionInclude() {
  return {
    student: { include: { personProfile: true } },
    section: true,
  } satisfies Prisma.StudentReAdmissionInclude;
}

type ReAdmissionRecord = Prisma.StudentReAdmissionGetPayload<{
  include: ReturnType<typeof reAdmissionInclude>;
}>;

function reAdmissionView(record: ReAdmissionRecord): ReAdmissionView {
  return {
    id: record.id,
    branchId: record.branchId,
    studentId: record.studentId,
    studentNumber: record.student.studentNumber,
    studentNameEn: record.student.personProfile.nameEn,
    studentNameAr: record.student.personProfile.nameAr,
    withdrawalId: record.withdrawalId,
    sectionId: record.sectionId,
    sectionNameEn: record.section?.nameEn ?? null,
    sectionNameAr: record.section?.nameAr ?? null,
    newEnrollmentId: record.newEnrollmentId,
    status: record.status,
    reason: record.reason,
    effectiveDate: record.effectiveDate.toISOString(),
    rejectionReason: record.rejectionReason,
    requestedBy: record.requestedBy,
    approvedBy: record.approvedBy,
    completedAt: record.completedAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
  };
}

export async function listReAdmissions(
  context: AuthContext,
  query: AffairsListQuery = {},
): Promise<Page<ReAdmissionView>> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.StudentReAdmissionWhereInput = {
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
      prisma.studentReAdmission.count({ where }),
      prisma.studentReAdmission.findMany({
        where,
        include: reAdmissionInclude(),
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(reAdmissionView), total, page, pageSize);
}

export async function getReAdmission(
  context: AuthContext,
  reAdmissionId: string,
): Promise<ReAdmissionView> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const record = await withSqliteRetry(() =>
    prisma.studentReAdmission.findFirst({
      where: { id: reAdmissionId, organizationId: context.user.organizationId },
      include: reAdmissionInclude(),
    }),
  );
  if (!record) throw notFound('Re-admission was not found');
  assertContextBranch(context, record.branchId);
  return reAdmissionView(record);
}

export async function createReAdmission(
  context: AuthContext,
  input: {
    studentId: string;
    withdrawalId: string;
    sectionId: string;
    effectiveDate: Date;
    reason: string;
    requestId?: string;
  },
): Promise<ReAdmissionView> {
  requirePermissionForService(context, 'student-affairs.readmission.approve');
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await loadStudent(context, input.studentId);
        if (student.status !== 'WITHDRAWN') {
          throw conflict('Only a withdrawn student can be re-admitted');
        }
        const withdrawal = await tx.studentWithdrawal.findFirst({
          where: {
            id: input.withdrawalId,
            organizationId: context.user.organizationId,
            studentId: student.id,
            status: 'COMPLETED',
          },
        });
        if (!withdrawal) throw notFound('Completed withdrawal was not found');
        const openReAdmission = await tx.studentReAdmission.findFirst({
          where: {
            organizationId: context.user.organizationId,
            withdrawalId: withdrawal.id,
            status: { in: ['DRAFT', 'SUBMITTED', 'APPROVED', 'COMPLETED'] },
          },
          select: { id: true },
        });
        if (openReAdmission) {
          throw conflict('A re-admission already exists for this withdrawal');
        }
        const section = await tx.section.findFirst({
          where: { id: input.sectionId, organizationId: context.user.organizationId },
          include: { grade: true, academicYear: true },
        });
        if (!section) throw notFound('Target section was not found');
        if (!context.allBranches && !context.branchIds.has(section.branchId)) {
          throw notFound('Target section was not found');
        }
        if (
          section.status !== 'ACTIVE' ||
          !section.grade.isActive ||
          !section.academicYear.isActive
        ) {
          throw conflict('The target section is not open for enrollment');
        }
        if (section.enrolledCount >= section.capacity) {
          throw conflict('The target section is at full capacity', 'section_capacity_reached');
        }
        if (input.requestId) {
          const request = await tx.studentAffairsRequest.findFirst({
            where: {
              id: input.requestId,
              organizationId: context.user.organizationId,
              studentId: student.id,
              branchId: withdrawal.branchId,
            },
          });
          if (!request) throw notFound('Linked request was not found');
        }
        const created = await tx.studentReAdmission.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: withdrawal.branchId,
            studentId: student.id,
            withdrawalId: withdrawal.id,
            requestId: input.requestId ?? null,
            sectionId: section.id,
            status: 'DRAFT',
            reason: input.reason.trim(),
            effectiveDate: input.effectiveDate,
            requestedBy: context.user.id,
            createdBy: context.user.id,
          },
          include: reAdmissionInclude(),
        });
        await recordAffairsAudit(tx, context, {
          branchId: withdrawal.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsReAdmissionCreated,
          entityType: 'StudentReAdmission',
          entityId: created.id,
          details: { studentId: student.id, withdrawalId: withdrawal.id },
        });
        return reAdmissionView(created);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The re-admission could not be created');
  }
}

export async function actOnReAdmission(
  context: AuthContext,
  reAdmissionId: string,
  action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'COMPLETE' | 'CANCEL',
  comment?: string,
): Promise<ReAdmissionView> {
  requirePermissionForService(context, 'student-affairs.readmission.approve');
  const record = await withSqliteRetry(() =>
    prisma.studentReAdmission.findFirst({
      where: { id: reAdmissionId, organizationId: context.user.organizationId },
      include: { student: true, withdrawal: true },
    }),
  );
  if (!record) throw notFound('Re-admission was not found');
  assertContextBranch(context, record.branchId);
  const target: StudentReAdmissionStatus =
    action === 'SUBMIT'
      ? 'SUBMITTED'
      : action === 'APPROVE'
        ? 'APPROVED'
        : action === 'REJECT'
          ? 'REJECTED'
          : action === 'COMPLETE'
            ? 'COMPLETED'
            : 'CANCELLED';
  const allowed = STUDENT_RE_ADMISSION_TRANSITIONS[record.status as StudentReAdmissionStatus] ?? [];
  if (!allowed.includes(target)) {
    throw conflict(
      `Re-admission cannot transition from ${record.status} to ${target}`,
      'invalid_transition',
    );
  }
  if (target === 'REJECTED' && !comment?.trim()) {
    throw badRequest('A rejection reason is required');
  }
  if (target === 'COMPLETED' && !record.sectionId) {
    throw conflict('A target section is required before re-admission completion');
  }

  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        let newEnrollmentId: string | null = record.newEnrollmentId;
        if (target === 'COMPLETED') {
          const enrollment = await createEnrollmentInTransaction(
            tx,
            context,
            {
              studentId: record.studentId,
              sectionId: record.sectionId as string,
              enrollmentDate: record.effectiveDate,
              enrollmentType: 'RE_ADMISSION',
              notes: record.reason,
            },
            { skipPermission: true },
          );
          newEnrollmentId = enrollment.id;
        }
        const updated = await tx.studentReAdmission.updateMany({
          where: { id: record.id, status: record.status },
          data: {
            status: target,
            rejectionReason:
              target === 'REJECTED' ? comment?.trim() || null : record.rejectionReason,
            approvedBy:
              target === 'APPROVED' || target === 'COMPLETED' ? context.user.id : record.approvedBy,
            newEnrollmentId,
            completedAt: target === 'COMPLETED' ? new Date() : record.completedAt,
            updatedBy: context.user.id,
          },
        });
        if (updated.count !== 1) {
          throw conflict('The re-admission changed concurrently; retry the action');
        }
        await recordAffairsAudit(tx, context, {
          branchId: record.branchId,
          action:
            target === 'COMPLETED'
              ? SECURITY_AUDIT_ACTIONS.studentAffairsReAdmissionCompleted
              : SECURITY_AUDIT_ACTIONS.studentAffairsReAdmissionStatusChanged,
          entityType: 'StudentReAdmission',
          entityId: record.id,
          details: {
            fromStatus: record.status,
            toStatus: target,
            newEnrollmentId,
            comment: comment?.trim() || null,
          },
        });
      }),
    );
    return getReAdmission(context, reAdmissionId);
  } catch (error) {
    handleWriteError(error, 'The re-admission action could not be completed');
  }
}
