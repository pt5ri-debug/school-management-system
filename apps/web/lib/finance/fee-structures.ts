import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { financeScopeKey } from './constants';
import { addDays, splitEvenly } from './money';
import type {
  FeeStructureInput,
  FeeStructureUpdateInput,
  StudentFeeAssignmentInput,
  StudentFinanceProfileInput,
} from './schemas';
import {
  accessibleBranchIds,
  assertStudentInBranch,
  financeError,
  getCurrencyMetadata,
  recordFinanceEvent,
  requireBranch,
} from './shared';

function assertManage(context: AuthContext, permission = 'finance.fee_structure.manage'): void {
  if (!hasPermission(context, permission)) {
    throw financeError(403, 'forbidden', 'You cannot manage fee structures');
  }
}

function conflict(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
    throw financeError(
      409,
      'duplicate_fee_structure',
      'A fee structure already exists for this scope and fee item',
    );
  }
  throw error;
}

async function validateScope(
  context: AuthContext,
  input: {
    branchId: string;
    academicYearId: string;
    stageId?: string | null;
    gradeId?: string | null;
    sectionId?: string | null;
    feeItemId: string;
    currencyCode: string;
  },
) {
  await requireBranch(context, input.branchId);
  const [year, feeItem] = await Promise.all([
    withSqliteRetry(() =>
      prisma.academicYear.findFirst({
        where: { id: input.academicYearId, organizationId: context.user.organizationId },
      }),
    ),
    withSqliteRetry(() =>
      prisma.feeItem.findFirst({
        where: { id: input.feeItemId, organizationId: context.user.organizationId, isActive: true },
      }),
    ),
  ]);
  if (!year) throw financeError(404, 'academic_year_not_found', 'Academic year was not found');
  if (!feeItem) throw financeError(404, 'fee_item_not_found', 'Fee item was not found');
  await getCurrencyMetadata(prisma, context.user.organizationId, input.currencyCode);

  let stageId = input.stageId ?? null;
  let gradeId = input.gradeId ?? null;
  const sectionId = input.sectionId ?? null;

  if (sectionId) {
    const section = await withSqliteRetry(() =>
      prisma.section.findFirst({
        where: {
          id: sectionId,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId,
        },
      }),
    );
    if (!section) {
      throw financeError(
        404,
        'section_not_found',
        'Section does not belong to this branch and year',
      );
    }
    if (gradeId && section.gradeId !== gradeId) {
      throw financeError(400, 'scope_mismatch', 'Section does not belong to the selected grade');
    }
    gradeId = section.gradeId;
  }

  if (gradeId) {
    const grade = await withSqliteRetry(() =>
      prisma.grade.findFirst({
        where: { id: gradeId, organizationId: context.user.organizationId },
      }),
    );
    if (!grade) throw financeError(404, 'grade_not_found', 'Grade was not found');
    if (stageId && grade.stageId !== stageId) {
      throw financeError(400, 'scope_mismatch', 'Grade does not belong to the selected stage');
    }
    stageId = grade.stageId;
  }

  if (stageId) {
    const stage = await withSqliteRetry(() =>
      prisma.educationalStage.findFirst({
        where: { id: stageId, organizationId: context.user.organizationId, isActive: true },
      }),
    );
    if (!stage) throw financeError(404, 'stage_not_found', 'Educational stage was not found');
  }

  return { stageId, gradeId, sectionId, feeItem };
}

function installmentRows(input: {
  amountMinor: number;
  count: number;
  firstDueDate: Date;
  intervalDays: number;
}) {
  const amounts = splitEvenly(input.amountMinor, input.count);
  return amounts.map((amountMinor, index) => ({
    sequence: index + 1,
    dueDate: addDays(input.firstDueDate, index * input.intervalDays),
    amountMinor,
  }));
}

export async function listFeeStructures(
  context: AuthContext,
  filters: {
    branchId?: string;
    academicYearId?: string;
    isActive?: boolean;
    page?: number;
    pageSize?: number;
  } = {},
) {
  if (
    !hasPermission(context, 'finance.fee_structure.manage') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view fee structures');
  }
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 50;
  const where: Prisma.FeeStructureWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.academicYearId ? { academicYearId: filters.academicYearId } : {}),
    ...(filters.isActive === undefined ? {} : { isActive: filters.isActive }),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.feeStructure.findMany({
        where,
        include: {
          feeItem: { include: { category: true } },
          academicYear: true,
          branch: true,
          stage: true,
          grade: true,
          section: true,
          installments: { orderBy: { sequence: 'asc' } },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.feeStructure.count({ where })),
  ]);
  return {
    items: items.map((item) => ({
      id: item.id,
      branchId: item.branchId,
      branchNameEn: item.branch.nameEn,
      branchNameAr: item.branch.nameAr,
      academicYearId: item.academicYearId,
      academicYearName: item.academicYear.name,
      feeItemId: item.feeItemId,
      feeItemNameEn: item.feeItem.nameEn,
      feeItemNameAr: item.feeItem.nameAr,
      categoryNameEn: item.feeItem.category.nameEn,
      categoryNameAr: item.feeItem.category.nameAr,
      stageId: item.stageId,
      stageNameEn: item.stage?.nameEn ?? null,
      stageNameAr: item.stage?.nameAr ?? null,
      gradeId: item.gradeId,
      gradeNameEn: item.grade?.nameEn ?? null,
      gradeNameAr: item.grade?.nameAr ?? null,
      sectionId: item.sectionId,
      sectionNameEn: item.section?.nameEn ?? null,
      sectionNameAr: item.section?.nameAr ?? null,
      studentCategory: item.studentCategory,
      currencyCode: item.currencyCode,
      amountMinor: item.amountMinor,
      firstDueDate: item.firstDueDate,
      installmentCount: item.installmentCount,
      installmentIntervalDays: item.installmentIntervalDays,
      notes: item.notes,
      isActive: item.isActive,
      installments: item.installments.map((installment) => ({
        sequence: installment.sequence,
        dueDate: installment.dueDate,
        amountMinor: installment.amountMinor,
      })),
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function createFeeStructure(context: AuthContext, input: FeeStructureInput) {
  assertManage(context);
  const scope = await validateScope(context, input);
  const scopeKey = financeScopeKey({
    stageId: scope.stageId,
    gradeId: scope.gradeId,
    sectionId: scope.sectionId,
    studentCategory: input.studentCategory,
  });
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const structure = await tx.feeStructure.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            academicYearId: input.academicYearId,
            stageId: scope.stageId,
            gradeId: scope.gradeId,
            sectionId: scope.sectionId,
            studentCategory: input.studentCategory?.trim() || null,
            scopeKey,
            feeItemId: input.feeItemId,
            currencyCode: input.currencyCode,
            amountMinor: input.amountMinor,
            firstDueDate: input.firstDueDate,
            installmentCount: input.installmentCount,
            installmentIntervalDays: input.installmentIntervalDays,
            notes: input.notes ?? null,
            isActive: input.isActive ?? true,
            createdBy: context.user.id,
          },
        });
        const rows = installmentRows({
          amountMinor: input.amountMinor,
          count: input.installmentCount,
          firstDueDate: input.firstDueDate,
          intervalDays: input.installmentIntervalDays,
        });
        await tx.feeStructureInstallment.createMany({
          data: rows.map((row) => ({
            organizationId: context.user.organizationId,
            feeStructureId: structure.id,
            ...row,
          })),
        });
        await recordFinanceEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          entityType: 'FeeStructure',
          entityId: structure.id,
          action: SECURITY_AUDIT_ACTIONS.financeFeeStructureCreated,
          actorId: context.user.id,
        });
        return structure;
      }),
    );
  } catch (error) {
    return conflict(error);
  }
}

export async function updateFeeStructure(context: AuthContext, input: FeeStructureUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.feeStructure.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw financeError(404, 'not_found', 'Fee structure was not found');
  const merged = {
    branchId: input.branchId ?? existing.branchId,
    academicYearId: input.academicYearId ?? existing.academicYearId,
    stageId: input.stageId === undefined ? existing.stageId : input.stageId,
    gradeId: input.gradeId === undefined ? existing.gradeId : input.gradeId,
    sectionId: input.sectionId === undefined ? existing.sectionId : input.sectionId,
    feeItemId: input.feeItemId ?? existing.feeItemId,
    currencyCode: input.currencyCode ?? existing.currencyCode,
  };
  const scope = await validateScope(context, merged);
  const scopeKey = financeScopeKey({
    stageId: scope.stageId,
    gradeId: scope.gradeId,
    sectionId: scope.sectionId,
    studentCategory:
      input.studentCategory === undefined ? existing.studentCategory : input.studentCategory,
  });
  const amountMinor = input.amountMinor ?? existing.amountMinor;
  const installmentCount = input.installmentCount ?? existing.installmentCount;
  const firstDueDate = input.firstDueDate ?? existing.firstDueDate;
  const intervalDays = input.installmentIntervalDays ?? existing.installmentIntervalDays;

  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const structure = await tx.feeStructure.update({
          where: { id: existing.id },
          data: {
            branchId: merged.branchId,
            academicYearId: merged.academicYearId,
            stageId: scope.stageId,
            gradeId: scope.gradeId,
            sectionId: scope.sectionId,
            studentCategory:
              input.studentCategory === undefined
                ? existing.studentCategory
                : input.studentCategory?.trim() || null,
            scopeKey,
            feeItemId: merged.feeItemId,
            currencyCode: merged.currencyCode,
            amountMinor,
            firstDueDate,
            installmentCount,
            installmentIntervalDays: intervalDays,
            ...(input.notes === undefined ? {} : { notes: input.notes }),
            ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
            updatedBy: context.user.id,
          },
        });
        await tx.feeStructureInstallment.deleteMany({
          where: { feeStructureId: structure.id },
        });
        const rows = installmentRows({
          amountMinor,
          count: installmentCount,
          firstDueDate,
          intervalDays,
        });
        await tx.feeStructureInstallment.createMany({
          data: rows.map((row) => ({
            organizationId: context.user.organizationId,
            feeStructureId: structure.id,
            ...row,
          })),
        });
        await recordFinanceEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: structure.branchId,
          entityType: 'FeeStructure',
          entityId: structure.id,
          action: SECURITY_AUDIT_ACTIONS.financeFeeStructureUpdated,
          actorId: context.user.id,
        });
        return structure;
      }),
    );
  } catch (error) {
    return conflict(error);
  }
}

export async function upsertStudentFinanceProfile(
  context: AuthContext,
  input: StudentFinanceProfileInput,
) {
  assertManage(context, 'finance.student_assignment.manage');
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: input.studentId, organizationId: context.user.organizationId },
    }),
  );
  if (!student) throw financeError(404, 'student_not_found', 'Student was not found');
  await requireBranch(context, student.branchId);
  return withSqliteRetry(() =>
    prisma.studentFinanceProfile.upsert({
      where: { studentId: input.studentId },
      create: {
        organizationId: context.user.organizationId,
        branchId: student.branchId,
        studentId: input.studentId,
        category: input.category?.trim() || null,
        notes: input.notes ?? null,
        updatedBy: context.user.id,
      },
      update: {
        category: input.category?.trim() || null,
        notes: input.notes ?? null,
        updatedBy: context.user.id,
      },
    }),
  );
}

export async function requestStudentFeeAssignment(
  context: AuthContext,
  input: StudentFeeAssignmentInput,
) {
  assertManage(context, 'finance.student_assignment.manage');
  const structure = await withSqliteRetry(() =>
    prisma.feeStructure.findFirst({
      where: { id: input.feeStructureId, organizationId: context.user.organizationId },
    }),
  );
  if (!structure) throw financeError(404, 'fee_structure_not_found', 'Fee structure was not found');
  await requireBranch(context, structure.branchId);
  await assertStudentInBranch(prisma, {
    organizationId: context.user.organizationId,
    branchId: structure.branchId,
    studentId: input.studentId,
  });
  try {
    return await withSqliteRetry(() =>
      prisma.studentFeeAssignment.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: structure.branchId,
          studentId: input.studentId,
          feeStructureId: input.feeStructureId,
          customAmountMinor: input.customAmountMinor,
          reason: input.reason,
          requestedBy: context.user.id,
          effectiveFrom: input.effectiveFrom,
          effectiveTo: input.effectiveTo ?? null,
        },
      }),
    );
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      throw financeError(409, 'duplicate_assignment', 'A fee assignment already exists');
    }
    throw error;
  }
}

export async function actOnStudentFeeAssignment(
  context: AuthContext,
  id: string,
  action: 'APPROVE' | 'REJECT' | 'CANCEL',
  reason?: string,
) {
  assertManage(context, 'finance.student_assignment.manage');
  const assignment = await withSqliteRetry(() =>
    prisma.studentFeeAssignment.findFirst({
      where: { id, organizationId: context.user.organizationId },
    }),
  );
  if (!assignment) throw financeError(404, 'not_found', 'Fee assignment was not found');
  await requireBranch(context, assignment.branchId);
  if (assignment.status !== 'REQUESTED') {
    throw financeError(409, 'invalid_state', 'Only requested assignments can be changed');
  }
  const status = action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : 'CANCELLED';
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.studentFeeAssignment.update({
        where: { id: assignment.id },
        data: {
          status,
          approvedBy: action === 'APPROVE' ? context.user.id : null,
          approvedAt: action === 'APPROVE' ? new Date() : null,
          rejectionReason: action === 'REJECT' ? (reason ?? 'Rejected') : null,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: assignment.branchId,
        entityType: 'StudentFeeAssignment',
        entityId: assignment.id,
        action: SECURITY_AUDIT_ACTIONS.financeStudentAssignmentChanged,
        fromStatus: assignment.status,
        toStatus: status,
        reason: reason ?? null,
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}

export async function listStudentFeeAssignments(
  context: AuthContext,
  filters: { branchId?: string; studentId?: string; page?: number; pageSize?: number } = {},
) {
  if (!hasPermission(context, 'finance.student_assignment.manage')) {
    throw financeError(403, 'forbidden', 'You cannot view student fee assignments');
  }
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 50;
  const where: Prisma.StudentFeeAssignmentWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.studentFeeAssignment.findMany({
        where,
        include: {
          student: { include: { personProfile: true } },
          feeStructure: { include: { feeItem: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.studentFeeAssignment.count({ where })),
  ]);
  return {
    items: items.map((item) => ({
      id: item.id,
      studentId: item.studentId,
      studentNameEn: item.student.personProfile.nameEn,
      studentNameAr: item.student.personProfile.nameAr,
      feeStructureId: item.feeStructureId,
      feeItemNameEn: item.feeStructure.feeItem.nameEn,
      feeItemNameAr: item.feeStructure.feeItem.nameAr,
      customAmountMinor: item.customAmountMinor,
      status: item.status,
      reason: item.reason,
      effectiveFrom: item.effectiveFrom,
      effectiveTo: item.effectiveTo,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}
