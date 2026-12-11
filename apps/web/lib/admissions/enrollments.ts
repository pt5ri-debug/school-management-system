import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { EnrollmentType } from './constants';
import {
  accessibleBranchIds,
  conflict,
  forbidden,
  handleWriteError,
  normalizePage,
  notFound,
  recordAdmissionAudit,
  requirePermissionForService,
  toPage,
  type AdmissionListQuery,
  type Page,
  type TransactionClient,
} from './shared';

export interface EnrollmentView {
  id: string;
  organizationId: string;
  branchId: string;
  branchCode: string;
  branchNameEn: string;
  branchNameAr: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  academicYearId: string;
  academicYearName: string;
  stageId: string;
  stageNameEn: string;
  stageNameAr: string;
  gradeId: string;
  gradeNameEn: string;
  gradeNameAr: string;
  sectionId: string;
  sectionCode: string;
  sectionNameEn: string;
  sectionNameAr: string;
  enrollmentDate: string;
  enrollmentType: string;
  status: string;
  notes: string | null;
  applicationId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransferView {
  id: string;
  transferType: string;
  effectiveDate: string;
  reason: string | null;
  fromBranchId: string;
  fromBranchNameEn: string;
  fromGradeId: string;
  fromGradeNameEn: string;
  fromSectionId: string;
  fromSectionNameEn: string;
  toBranchId: string;
  toBranchNameEn: string;
  toGradeId: string;
  toGradeNameEn: string;
  toSectionId: string;
  toSectionNameEn: string;
  transferredBy: string;
  createdAt: string;
}

export interface EnrollmentDetail extends EnrollmentView {
  transfers: TransferView[];
}

function enrollmentInclude() {
  return {
    branch: true,
    student: { include: { personProfile: true } },
    academicYear: true,
    stage: true,
    grade: true,
    section: true,
  } satisfies Prisma.StudentEnrollmentInclude;
}

type EnrollmentRecord = Prisma.StudentEnrollmentGetPayload<{
  include: ReturnType<typeof enrollmentInclude>;
}>;

function enrollmentView(enrollment: EnrollmentRecord): EnrollmentView {
  return {
    id: enrollment.id,
    organizationId: enrollment.organizationId,
    branchId: enrollment.branchId,
    branchCode: enrollment.branch.code,
    branchNameEn: enrollment.branch.nameEn,
    branchNameAr: enrollment.branch.nameAr,
    studentId: enrollment.studentId,
    studentNumber: enrollment.student.studentNumber,
    studentNameEn: enrollment.student.personProfile.nameEn,
    studentNameAr: enrollment.student.personProfile.nameAr,
    academicYearId: enrollment.academicYearId,
    academicYearName: enrollment.academicYear.name,
    stageId: enrollment.stageId,
    stageNameEn: enrollment.stage.nameEn,
    stageNameAr: enrollment.stage.nameAr,
    gradeId: enrollment.gradeId,
    gradeNameEn: enrollment.grade.nameEn,
    gradeNameAr: enrollment.grade.nameAr,
    sectionId: enrollment.sectionId,
    sectionCode: enrollment.section.code,
    sectionNameEn: enrollment.section.nameEn,
    sectionNameAr: enrollment.section.nameAr,
    enrollmentDate: enrollment.enrollmentDate.toISOString(),
    enrollmentType: enrollment.enrollmentType,
    status: enrollment.status,
    notes: enrollment.notes,
    applicationId: enrollment.applicationId,
    createdBy: enrollment.createdBy,
    createdAt: enrollment.createdAt.toISOString(),
    updatedAt: enrollment.updatedAt.toISOString(),
  };
}

export interface CreateEnrollmentInput {
  studentId: string;
  sectionId: string;
  enrollmentDate: Date;
  enrollmentType: EnrollmentType;
  notes?: string | null;
  enrollmentRegistrationType?: string | null;
  enrollmentNote?: string | null;
  foreignLanguage?: string | null;
  secondLanguage?: string | null;
  exemptions?: string | null;
  specialization?: string | null;
}

interface InternalEnrollmentOptions {
  skipPermission?: boolean;
  applicationId?: string;
}

export async function createEnrollment(
  context: AuthContext,
  input: CreateEnrollmentInput,
): Promise<EnrollmentView> {
  requirePermissionForService(
    context,
    input.enrollmentType === 'RE_ADMISSION' ? 'enrollment.readmit' : 'enrollment.create',
  );
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const enrollment = await createEnrollmentInTransaction(tx, context, input, {});
        return enrollmentView(enrollment);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The enrollment could not be created');
  }
}

export async function createEnrollmentInTransaction(
  tx: TransactionClient,
  context: AuthContext,
  input: CreateEnrollmentInput,
  options: InternalEnrollmentOptions,
): Promise<EnrollmentRecord> {
  if (!options.skipPermission) {
    requirePermissionForService(
      context,
      input.enrollmentType === 'RE_ADMISSION' ? 'enrollment.readmit' : 'enrollment.create',
    );
  }

  const student = await tx.student.findFirst({
    where: { id: input.studentId, organizationId: context.user.organizationId },
    include: { personProfile: true, branch: true },
  });
  if (!student) throw notFound('Student was not found');
  if (!context.allBranches && !context.branchIds.has(student.branchId)) {
    throw notFound('Student was not found');
  }

  const section = await loadEnrollableSection(tx, context, input.sectionId);
  if (!context.allBranches && !context.branchIds.has(section.branchId)) {
    throw forbidden('You do not have access to the target branch');
  }

  const isReAdmission = input.enrollmentType === 'RE_ADMISSION';
  if (student.status === 'WITHDRAWN' && !isReAdmission) {
    throw conflict('A withdrawn student must use the re-admission workflow');
  }
  if (student.status !== 'ACTIVE' && !(isReAdmission && student.status !== 'ARCHIVED')) {
    throw conflict('The student is not eligible for enrollment in the current status');
  }

  const activeEnrollment = await tx.studentEnrollment.findFirst({
    where: {
      organizationId: context.user.organizationId,
      studentId: student.id,
      status: 'ACTIVE',
    },
    include: { section: true, academicYear: true },
  });

  if (activeEnrollment) {
    if (activeEnrollment.academicYearId === section.academicYearId) {
      throw conflict('The student already has an active enrollment in this academic year');
    }
    if (!['RETURNING', 'GRADE_PROGRESSION'].includes(input.enrollmentType)) {
      throw conflict('The student already has an active enrollment');
    }
    const closed = await tx.studentEnrollment.updateMany({
      where: { id: activeEnrollment.id, status: 'ACTIVE' },
      data: { status: 'COMPLETED' },
    });
    if (closed.count !== 1) {
      throw conflict('The previous enrollment changed concurrently; retry the operation');
    }
    await tx.$executeRaw`
      UPDATE "sections"
      SET "enrolled_count" = CASE WHEN "enrolled_count" > 0 THEN "enrolled_count" - 1 ELSE 0 END,
          "updated_at" = CURRENT_TIMESTAMP
      WHERE "organization_id" = ${context.user.organizationId}
        AND "id" = ${activeEnrollment.sectionId}
    `;
    await recordAdmissionAudit(tx, context, {
      branchId: activeEnrollment.branchId,
      action: 'enrollment.completed_for_new_year',
      entityType: 'StudentEnrollment',
      entityId: activeEnrollment.id,
      details: { newAcademicYearId: section.academicYearId },
    });
  }

  const enrollment = await tx.studentEnrollment.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: section.branchId,
      studentId: student.id,
      applicationId: options.applicationId ?? null,
      academicYearId: section.academicYearId,
      stageId: section.grade.stageId,
      gradeId: section.gradeId,
      sectionId: section.id,
      enrollmentDate: input.enrollmentDate,
      enrollmentType: input.enrollmentType,
      enrollmentRegistrationType: input.enrollmentRegistrationType?.trim() || null,
      enrollmentNote: input.enrollmentNote?.trim() || null,
      foreignLanguage: input.foreignLanguage?.trim() || null,
      secondLanguage: input.secondLanguage?.trim() || null,
      exemptions: input.exemptions?.trim() || null,
      specialization: input.specialization?.trim() || null,
      status: 'ACTIVE',
      notes: input.notes?.trim() || null,
      createdBy: context.user.id,
    },
    include: enrollmentInclude(),
  });

  const seats = await tx.$executeRaw`
    UPDATE "sections"
    SET "enrolled_count" = "enrolled_count" + 1,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "organization_id" = ${context.user.organizationId}
      AND "id" = ${section.id}
      AND "status" = 'ACTIVE'
      AND "enrolled_count" < "capacity"
  `;
  if (seats !== 1) {
    const current = await tx.section.findUnique({
      where: { id: section.id },
      select: { capacity: true, enrolledCount: true, status: true },
    });
    if (current && current.enrolledCount >= current.capacity) {
      throw conflict('The section is at full capacity', 'section_capacity_reached');
    }
    throw conflict('The section is not open for enrollment', 'section_not_open');
  }

  if (student.branchId !== section.branchId || student.status !== 'ACTIVE') {
    await tx.student.update({
      where: { id: student.id },
      data: { branchId: section.branchId, status: 'ACTIVE' },
    });
    if (student.status !== 'ACTIVE') {
      await tx.studentStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          studentId: student.id,
          fromStatus: student.status,
          toStatus: 'ACTIVE',
          reason: isReAdmission ? 'Re-admission enrollment' : 'Enrollment',
          changedBy: context.user.id,
        },
      });
    }
  }

  await recordAdmissionAudit(tx, context, {
    branchId: section.branchId,
    action: isReAdmission
      ? SECURITY_AUDIT_ACTIONS.enrollmentReadmitted
      : SECURITY_AUDIT_ACTIONS.enrollmentCreated,
    entityType: 'StudentEnrollment',
    entityId: enrollment.id,
    details: {
      studentId: student.id,
      sectionId: section.id,
      academicYearId: section.academicYearId,
      enrollmentType: input.enrollmentType,
    },
  });

  if (!options.applicationId) {
    const pending = await tx.admissionApplication.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId: student.id,
        status: 'APPROVED',
        enrollmentPending: true,
      },
      select: { id: true, branchId: true, status: true },
    });
    if (pending) {
      const completed = await tx.admissionApplication.updateMany({
        where: { id: pending.id, status: 'APPROVED', enrollmentPending: true },
        data: { status: 'ENROLLED', enrollmentPending: false, updatedBy: context.user.id },
      });
      if (completed.count === 1) {
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: pending.id,
            eventType: 'STATUS_CHANGED',
            fromStatus: pending.status,
            toStatus: 'ENROLLED',
            comment: 'Student enrolled from the enrollment workflow',
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: pending.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionApplicationStatusChanged,
          entityType: 'AdmissionApplication',
          entityId: pending.id,
          details: { toStatus: 'ENROLLED', enrollmentId: enrollment.id },
        });
      }
    }
  }

  return enrollment;
}

async function loadEnrollableSection(
  tx: TransactionClient,
  context: AuthContext,
  sectionId: string,
) {
  const section = await tx.section.findFirst({
    where: { id: sectionId, organizationId: context.user.organizationId },
    include: { branch: true, academicYear: true, grade: { include: { stage: true } } },
  });
  if (!section) throw notFound('Section was not found');
  if (!section.branch.isActive) throw conflict('The branch is not active');
  if (!section.academicYear.isActive)
    throw conflict('The academic year is not open for enrollment');
  if (!section.grade.isActive || !section.grade.stage.isActive) {
    throw conflict('The selected grade or stage is not active');
  }
  if (section.status !== 'ACTIVE') throw conflict('The section is not open for enrollment');
  if (section.enrolledCount >= section.capacity) {
    throw conflict('The section is at full capacity', 'section_capacity_reached');
  }
  return section;
}

export async function listEnrollments(
  context: AuthContext,
  query: AdmissionListQuery = {},
): Promise<Page<EnrollmentView>> {
  requirePermissionForService(context, 'enrollment.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.StudentEnrollmentWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { branchId: query.branchId }
      : branchIds
        ? { branchId: { in: branchIds } }
        : {}),
    ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
    ...(query.gradeId ? { gradeId: query.gradeId } : {}),
    ...(query.sectionId ? { sectionId: query.sectionId } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          student: {
            OR: [
              { studentNumber: { contains: query.search } },
              { personProfile: { nameEn: { contains: query.search } } },
              { personProfile: { nameAr: { contains: query.search } } },
            ],
          },
        }
      : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.studentEnrollment.count({ where }),
      prisma.studentEnrollment.findMany({
        where,
        include: enrollmentInclude(),
        orderBy: [{ enrollmentDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(enrollmentView), total, page, pageSize);
}

export async function getEnrollment(
  context: AuthContext,
  enrollmentId: string,
): Promise<EnrollmentDetail> {
  requirePermissionForService(context, 'enrollment.view');
  const record = await withSqliteRetry(() =>
    prisma.studentEnrollment.findFirst({
      where: { id: enrollmentId, organizationId: context.user.organizationId },
      include: {
        ...enrollmentInclude(),
        transfersFrom: {
          include: {
            fromBranch: true,
            toBranch: true,
            fromGrade: true,
            toGrade: true,
            fromSection: true,
            toSection: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        transfersTo: {
          include: {
            fromBranch: true,
            toBranch: true,
            fromGrade: true,
            toGrade: true,
            fromSection: true,
            toSection: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    }),
  );
  if (!record) throw notFound('Enrollment was not found');
  if (!context.allBranches && !context.branchIds.has(record.branchId)) {
    throw notFound('Enrollment was not found');
  }
  const transfers = [...record.transfersFrom, ...record.transfersTo].map((transfer) => ({
    id: transfer.id,
    transferType: transfer.transferType,
    effectiveDate: transfer.effectiveDate.toISOString(),
    reason: transfer.reason,
    fromBranchId: transfer.fromBranchId,
    fromBranchNameEn: transfer.fromBranch.nameEn,
    fromGradeId: transfer.fromGradeId,
    fromGradeNameEn: transfer.fromGrade.nameEn,
    fromSectionId: transfer.fromSectionId,
    fromSectionNameEn: transfer.fromSection.nameEn,
    toBranchId: transfer.toBranchId,
    toBranchNameEn: transfer.toBranch.nameEn,
    toGradeId: transfer.toGradeId,
    toGradeNameEn: transfer.toGrade.nameEn,
    toSectionId: transfer.toSectionId,
    toSectionNameEn: transfer.toSection.nameEn,
    transferredBy: transfer.transferredBy,
    createdAt: transfer.createdAt.toISOString(),
  }));
  return { ...enrollmentView(record), transfers };
}

export async function withdrawEnrollment(
  context: AuthContext,
  enrollmentId: string,
  reason?: string,
): Promise<void> {
  requirePermissionForService(context, 'enrollment.withdraw');
  try {
    await withSqliteRetry(() =>
      prisma.$transaction((tx) =>
        withdrawEnrollmentInTransaction(tx, context, enrollmentId, reason),
      ),
    );
  } catch (error) {
    handleWriteError(error, 'The enrollment could not be withdrawn');
  }
}

export async function withdrawEnrollmentInTransaction(
  tx: TransactionClient,
  context: AuthContext,
  enrollmentId: string,
  reason?: string,
): Promise<void> {
  const enrollment = await tx.studentEnrollment.findFirst({
    where: { id: enrollmentId, organizationId: context.user.organizationId },
    include: { student: true },
  });
  if (!enrollment) throw notFound('Enrollment was not found');
  if (!context.allBranches && !context.branchIds.has(enrollment.branchId)) {
    throw notFound('Enrollment was not found');
  }
  const changed = await tx.studentEnrollment.updateMany({
    where: { id: enrollment.id, status: 'ACTIVE' },
    data: { status: 'WITHDRAWN' },
  });
  if (changed.count !== 1) throw conflict('Only an active enrollment can be withdrawn');
  await tx.$executeRaw`
    UPDATE "sections"
    SET "enrolled_count" = CASE WHEN "enrolled_count" > 0 THEN "enrolled_count" - 1 ELSE 0 END,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "organization_id" = ${context.user.organizationId}
      AND "id" = ${enrollment.sectionId}
  `;
  if (enrollment.student.status !== 'WITHDRAWN') {
    await tx.student.update({
      where: { id: enrollment.studentId },
      data: { status: 'WITHDRAWN' },
    });
    await tx.studentStatusHistory.create({
      data: {
        organizationId: context.user.organizationId,
        studentId: enrollment.studentId,
        fromStatus: enrollment.student.status,
        toStatus: 'WITHDRAWN',
        reason: reason?.trim() || 'Enrollment withdrawn',
        changedBy: context.user.id,
      },
    });
  }
  await recordAdmissionAudit(tx, context, {
    branchId: enrollment.branchId,
    action: SECURITY_AUDIT_ACTIONS.enrollmentWithdrawn,
    entityType: 'StudentEnrollment',
    entityId: enrollment.id,
    details: { reason: reason?.trim() || null },
  });
}

export async function transferEnrollment(
  context: AuthContext,
  enrollmentId: string,
  input: { targetSectionId: string; effectiveDate: Date; reason?: string },
): Promise<EnrollmentView> {
  requirePermissionForService(context, 'enrollment.transfer');
  try {
    const created = await withSqliteRetry(() =>
      prisma.$transaction((tx) =>
        transferEnrollmentInTransaction(tx, context, enrollmentId, input),
      ),
    );
    return enrollmentView(created);
  } catch (error) {
    handleWriteError(error, 'The transfer could not be completed');
  }
}

export async function transferEnrollmentInTransaction(
  tx: TransactionClient,
  context: AuthContext,
  enrollmentId: string,
  input: { targetSectionId: string; effectiveDate: Date; reason?: string },
): Promise<EnrollmentRecord> {
  const source = await tx.studentEnrollment.findFirst({
    where: { id: enrollmentId, organizationId: context.user.organizationId },
    include: { student: true, section: true },
  });
  if (!source) throw notFound('Enrollment was not found');
  if (!context.allBranches && !context.branchIds.has(source.branchId)) {
    throw notFound('Enrollment was not found');
  }
  if (source.status !== 'ACTIVE') throw conflict('Only an active enrollment can be transferred');
  if (source.sectionId === input.targetSectionId) {
    throw conflict('The target section is the same as the current section');
  }
  const target = await loadEnrollableSection(tx, context, input.targetSectionId);
  if (!context.allBranches && !context.branchIds.has(target.branchId)) {
    throw forbidden('You do not have access to the target branch');
  }
  const transferType =
    source.branchId !== target.branchId
      ? 'BRANCH'
      : source.gradeId !== target.gradeId
        ? 'GRADE'
        : 'SECTION';
  const moved = await tx.studentEnrollment.updateMany({
    where: { id: source.id, status: 'ACTIVE' },
    data: { status: 'TRANSFERRED' },
  });
  if (moved.count !== 1) {
    throw conflict('The enrollment changed concurrently; retry the transfer');
  }
  await tx.$executeRaw`
    UPDATE "sections"
    SET "enrolled_count" = CASE WHEN "enrolled_count" > 0 THEN "enrolled_count" - 1 ELSE 0 END,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "organization_id" = ${context.user.organizationId}
      AND "id" = ${source.sectionId}
  `;
  const created = await tx.studentEnrollment.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: target.branchId,
      studentId: source.studentId,
      academicYearId: target.academicYearId,
      stageId: target.grade.stageId,
      gradeId: target.gradeId,
      sectionId: target.id,
      enrollmentDate: input.effectiveDate,
      enrollmentType: 'TRANSFER',
      status: 'ACTIVE',
      notes: input.reason?.trim() || null,
      createdBy: context.user.id,
    },
    include: enrollmentInclude(),
  });
  const seats = await tx.$executeRaw`
    UPDATE "sections"
    SET "enrolled_count" = "enrolled_count" + 1,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "organization_id" = ${context.user.organizationId}
      AND "id" = ${target.id}
      AND "status" = 'ACTIVE'
      AND "enrolled_count" < "capacity"
  `;
  if (seats !== 1) {
    throw conflict('The target section is at full capacity', 'section_capacity_reached');
  }
  await tx.student.update({
    where: { id: source.studentId },
    data: { branchId: target.branchId, status: 'ACTIVE' },
  });
  await tx.enrollmentTransfer.create({
    data: {
      organizationId: context.user.organizationId,
      fromEnrollmentId: source.id,
      toEnrollmentId: created.id,
      transferType,
      fromBranchId: source.branchId,
      toBranchId: target.branchId,
      fromGradeId: source.gradeId,
      toGradeId: target.gradeId,
      fromSectionId: source.sectionId,
      toSectionId: target.id,
      effectiveDate: input.effectiveDate,
      reason: input.reason?.trim() || null,
      transferredBy: context.user.id,
    },
  });
  await recordAdmissionAudit(tx, context, {
    branchId: target.branchId,
    action: SECURITY_AUDIT_ACTIONS.enrollmentTransferred,
    entityType: 'StudentEnrollment',
    entityId: created.id,
    details: {
      fromEnrollmentId: source.id,
      transferType,
      fromSectionId: source.sectionId,
      toSectionId: target.id,
    },
  });
  return created;
}

export async function listTransfers(
  context: AuthContext,
  query: AdmissionListQuery = {},
): Promise<Page<TransferView>> {
  requirePermissionForService(context, 'enrollment.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  const where: Prisma.EnrollmentTransferWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { OR: [{ fromBranchId: query.branchId }, { toBranchId: query.branchId }] }
      : branchIds
        ? {
            OR: [{ fromBranchId: { in: branchIds } }, { toBranchId: { in: branchIds } }],
          }
        : {}),
    ...(query.studentId ? { fromEnrollment: { studentId: query.studentId } } : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.enrollmentTransfer.count({ where }),
      prisma.enrollmentTransfer.findMany({
        where,
        include: {
          fromBranch: true,
          toBranch: true,
          fromGrade: true,
          toGrade: true,
          fromSection: true,
          toSection: true,
        },
        orderBy: { effectiveDate: 'desc' },
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(
    records.map((transfer) => ({
      id: transfer.id,
      transferType: transfer.transferType,
      effectiveDate: transfer.effectiveDate.toISOString(),
      reason: transfer.reason,
      fromBranchId: transfer.fromBranchId,
      fromBranchNameEn: transfer.fromBranch.nameEn,
      fromGradeId: transfer.fromGradeId,
      fromGradeNameEn: transfer.fromGrade.nameEn,
      fromSectionId: transfer.fromSectionId,
      fromSectionNameEn: transfer.fromSection.nameEn,
      toBranchId: transfer.toBranchId,
      toBranchNameEn: transfer.toBranch.nameEn,
      toGradeId: transfer.toGradeId,
      toGradeNameEn: transfer.toGrade.nameEn,
      toSectionId: transfer.toSectionId,
      toSectionNameEn: transfer.toSection.nameEn,
      transferredBy: transfer.transferredBy,
      createdAt: transfer.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  );
}
