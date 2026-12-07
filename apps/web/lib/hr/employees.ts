import 'server-only';
import type { z } from 'zod';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { HR_AUDIT_ACTIONS, HR_PERMISSIONS } from './constants';
import type {
  assignmentSchema,
  certificationSchema,
  employeeDocumentSchema,
  employeeNoteSchema,
  employeeSchema,
  employeeStatusChangeSchema,
  employeeUpdateSchema,
  qualificationSchema,
  skillSchema,
} from './schemas';
import {
  accessibleBranchIds,
  assertConfidentialAccess,
  assertDepartmentBranch,
  assertPermission,
  canViewConfidential,
  dateOnly,
  employeeInclude,
  getEmployee,
  hrError,
  nextHrNumber,
  overlapWhere,
  pageParams,
  recordHrAudit,
  requireBranch,
} from './shared';

type EmployeeInput = z.infer<typeof employeeSchema>;
type EmployeeUpdateInput = z.infer<typeof employeeUpdateSchema>;
type EmployeeStatusChangeInput = z.infer<typeof employeeStatusChangeSchema>;
type AssignmentInput = z.infer<typeof assignmentSchema>;
type QualificationInput = z.infer<typeof qualificationSchema>;
type CertificationInput = z.infer<typeof certificationSchema>;
type SkillInput = z.infer<typeof skillSchema>;
type NoteInput = z.infer<typeof employeeNoteSchema>;
type DocumentInput = z.infer<typeof employeeDocumentSchema>;

function assertCreate(context: AuthContext) {
  assertPermission(context, HR_PERMISSIONS.employeeCreate);
}

function assertUpdate(context: AuthContext) {
  assertPermission(context, HR_PERMISSIONS.employeeUpdate);
}

export interface EmployeeListQuery {
  branchId?: string;
  departmentId?: string;
  jobTitleId?: string;
  employmentTypeId?: string;
  employmentStatusId?: string;
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export async function listEmployees(context: AuthContext, query: EmployeeListQuery = {}) {
  assertPermission(context, HR_PERMISSIONS.employeeView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.jobTitleId ? { jobTitleId: query.jobTitleId } : {}),
    ...(query.employmentTypeId ? { employmentTypeId: query.employmentTypeId } : {}),
    ...(query.employmentStatusId ? { employmentStatusId: query.employmentStatusId } : {}),
    ...(query.status === 'ACTIVE'
      ? { isActive: true }
      : query.status === 'INACTIVE'
        ? { isActive: false }
        : {}),
    ...(query.search
      ? {
          OR: [
            { employeeNumber: { contains: query.search } },
            { nameEn: { contains: query.search } },
            { nameAr: { contains: query.search } },
            { workEmail: { contains: query.search } },
            { personalEmail: { contains: query.search } },
            { phone: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.hrEmployee.findMany({
      where,
      include: employeeInclude,
      orderBy: [{ branchId: 'asc' }, { employeeNumber: 'asc' }],
      skip,
      take,
    }),
    prisma.hrEmployee.count({ where }),
  ]);
  return { employees: rows, total, page, pageSize };
}

export async function getEmployeeDetail(context: AuthContext, employeeId: string) {
  assertPermission(context, HR_PERMISSIONS.employeeView);
  const employee = await getEmployee(context, employeeId);
  const confidential = canViewConfidential(context);
  const canEvaluate = hasPermission(context, HR_PERMISSIONS.evaluationView);
  const [
    statusHistory,
    assignments,
    contracts,
    documents,
    qualifications,
    certifications,
    employeeSkills,
    notes,
    leaveBalances,
    attendance,
    corrections,
    trainingAttendees,
    trainingPlans,
    requests,
    letters,
    teacherSubjects,
    teacherStages,
    teacherAssignments,
    evaluations,
  ] = await Promise.all([
    prisma.hrEmployeeStatusHistory.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { fromStatus: true, toStatus: true },
      orderBy: { effectiveDate: 'desc' },
    }),
    prisma.hrEmploymentAssignment.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { branch: true, department: true, jobTitle: true, jobGrade: true },
      orderBy: { effectiveFrom: 'desc' },
    }),
    prisma.hrContract.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: {
        contractType: true,
        jobTitle: true,
        department: true,
        branch: true,
        documents: {
          include: {
            attachment: {
              select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
            },
          },
        },
      },
      orderBy: { startDate: 'desc' },
    }),
    prisma.hrEmployeeDocument.findMany({
      where: {
        organizationId: context.user.organizationId,
        employeeId,
        ...(confidential ? {} : { isConfidential: false }),
      },
      include: {
        category: true,
        attachment: {
          select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrEmployeeQualification.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrEmployeeCertification.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrEmployeeSkill.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      orderBy: { skill: 'asc' },
    }),
    prisma.hrEmployeeNote.findMany({
      where: {
        organizationId: context.user.organizationId,
        employeeId,
        ...(confidential ? {} : { isConfidential: false }),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.hrLeaveBalance.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { leaveType: true },
      orderBy: [{ periodKey: 'desc' }, { leaveTypeId: 'asc' }],
    }),
    prisma.hrStaffAttendance.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      orderBy: { attendanceDate: 'desc' },
      take: 60,
    }),
    prisma.hrAttendanceCorrection.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { attendance: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.hrTrainingAttendee.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { course: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrTrainingPlan.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrEmployeeRequest.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { requestType: true, letters: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrHrLetter.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.hrTeacherSubject.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { subject: true },
    }),
    prisma.hrTeacherStage.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { stage: true },
    }),
    prisma.hrTeacherClassAssignment.findMany({
      where: { organizationId: context.user.organizationId, employeeId },
      include: { academicYear: true, grade: true, section: true, classroom: true, subject: true },
      orderBy: { effectiveFrom: 'desc' },
    }),
    canEvaluate
      ? prisma.hrEvaluation.findMany({
          where: { organizationId: context.user.organizationId, employeeId },
          include: { period: true, template: true, scores: { include: { criterion: true } } },
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve([]),
  ]);
  return {
    employee,
    statusHistory,
    assignments,
    contracts,
    documents,
    qualifications,
    certifications,
    employeeSkills,
    notes,
    leaveBalances,
    attendance,
    corrections,
    trainingAttendees,
    trainingPlans,
    requests,
    letters,
    teacherSubjects,
    teacherStages,
    teacherAssignments,
    evaluations,
    confidential,
  };
}

async function assertEmployeeReferences(
  context: AuthContext,
  branchId: string,
  input: {
    departmentId?: string | null;
    jobTitleId?: string | null;
    jobGradeId?: string | null;
    employmentTypeId?: string | null;
    employmentStatusId: string;
    workScheduleId?: string | null;
    reportingManagerId?: string | null;
    userId?: string | null;
  },
  client = prisma,
) {
  await assertDepartmentBranch(context, input.departmentId, branchId, client);
  const organizationId = context.user.organizationId;
  const checks: Array<[string, Promise<{ id: string } | null>, string]> = [
    [
      'jobTitleId',
      input.jobTitleId
        ? client.hrJobTitle.findFirst({
            where: { id: input.jobTitleId, organizationId },
            select: { id: true },
          })
        : Promise.resolve(null),
      'Job title was not found',
    ],
    [
      'jobGradeId',
      input.jobGradeId
        ? client.hrJobGrade.findFirst({
            where: { id: input.jobGradeId, organizationId },
            select: { id: true },
          })
        : Promise.resolve(null),
      'Job grade was not found',
    ],
    [
      'employmentTypeId',
      input.employmentTypeId
        ? client.hrEmploymentType.findFirst({
            where: { id: input.employmentTypeId, organizationId },
            select: { id: true },
          })
        : Promise.resolve(null),
      'Employment type was not found',
    ],
    [
      'employmentStatusId',
      client.hrEmploymentStatus.findFirst({
        where: { id: input.employmentStatusId, organizationId },
        select: { id: true },
      }),
      'Employment status was not found',
    ],
    [
      'workScheduleId',
      input.workScheduleId
        ? client.hrWorkSchedule.findFirst({
            where: { id: input.workScheduleId, organizationId, branchId },
            select: { id: true },
          })
        : Promise.resolve(null),
      'Work schedule was not found',
    ],
    [
      'reportingManagerId',
      input.reportingManagerId
        ? client.hrEmployee.findFirst({
            where: { id: input.reportingManagerId ?? undefined, organizationId, branchId },
            select: { id: true },
          })
        : Promise.resolve(null),
      'Reporting manager was not found',
    ],
    [
      'userId',
      input.userId
        ? client.user.findFirst({
            where: { id: input.userId, organizationId },
            select: { id: true },
          })
        : Promise.resolve(null),
      'Linked user account was not found',
    ],
  ];
  for (const [field, promise, message] of checks) {
    const value = await promise;
    const shouldExist = Boolean(input[field as keyof typeof input]);
    if (shouldExist && !value) throw hrError(400, 'invalid_reference', message);
  }
  if (input.userId) {
    const linked = await client.hrEmployee.findFirst({
      where: { organizationId, userId: input.userId },
      select: { id: true },
    });
    if (linked)
      throw hrError(409, 'user_already_linked', 'This user is already linked to an employee');
  }
}

export async function createEmployee(context: AuthContext, input: EmployeeInput) {
  assertCreate(context);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  await assertEmployeeReferences(context, input.branchId, {
    departmentId: input.departmentId,
    jobTitleId: input.jobTitleId,
    jobGradeId: input.jobGradeId,
    employmentTypeId: input.employmentTypeId,
    employmentStatusId: input.employmentStatusId,
    workScheduleId: input.workScheduleId,
    reportingManagerId: input.reportingManagerId,
    userId: input.userId,
  });
  const setting = await withSqliteRetry(() =>
    prisma.hrSetting.findFirst({ where: { organizationId, branchId: input.branchId } }),
  );
  const employeeNumber = input.employeeNumber?.trim();
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const number =
        employeeNumber ??
        (await nextHrNumber(tx, {
          organizationId,
          key: 'employee',
          prefix: setting?.employeeNumberPrefix ?? 'EMP',
          padding: setting?.employeeNumberPadding ?? 4,
        }));
      const duplicate = await tx.hrEmployee.findFirst({
        where: { organizationId, employeeNumber: number },
        select: { id: true },
      });
      if (duplicate) {
        throw hrError(409, 'employee_number_exists', 'Employee number already exists');
      }
      const status = await tx.hrEmploymentStatus.findFirst({
        where: { id: input.employmentStatusId, organizationId },
      });
      if (!status) throw hrError(400, 'invalid_reference', 'Employment status was not found');
      const created = await tx.hrEmployee.create({
        data: {
          organizationId,
          branchId: input.branchId,
          employeeNumber: number,
          userId: input.userId ?? null,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          dateOfBirth: input.dateOfBirth ? dateOnly(input.dateOfBirth) : null,
          gender: input.gender ?? null,
          personalEmail: input.personalEmail ?? null,
          workEmail: input.workEmail ?? null,
          phone: input.phone ?? null,
          addressEn: input.addressEn ?? null,
          addressAr: input.addressAr ?? null,
          emergencyContactName: input.emergencyContactName ?? null,
          emergencyContactPhone: input.emergencyContactPhone ?? null,
          emergencyContactRelation: input.emergencyContactRelation ?? null,
          departmentId: input.departmentId ?? null,
          jobTitleId: input.jobTitleId ?? null,
          jobGradeId: input.jobGradeId ?? null,
          employmentTypeId: input.employmentTypeId ?? null,
          employmentStatusId: input.employmentStatusId,
          hireDate: dateOnly(input.hireDate),
          probationEndDate: input.probationEndDate ? dateOnly(input.probationEndDate) : null,
          contractStartDate: input.contractStartDate ? dateOnly(input.contractStartDate) : null,
          contractEndDate: input.contractEndDate ? dateOnly(input.contractEndDate) : null,
          reportingManagerId: input.reportingManagerId ?? null,
          workLocation: input.workLocation ?? null,
          workScheduleId: input.workScheduleId ?? setting?.defaultWorkScheduleId ?? null,
          qualificationsSummary: input.qualificationsSummary ?? null,
          certificationsSummary: input.certificationsSummary ?? null,
          teachingSpecializations: input.teachingSpecializations ?? null,
          yearsExperience: input.yearsExperience ?? null,
          previousEmployment: input.previousEmployment ?? null,
          skills: input.skills ?? null,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await tx.hrEmployeeStatusHistory.create({
        data: {
          organizationId,
          branchId: created.branchId,
          employeeId: created.id,
          fromStatusId: null,
          toStatusId: status.id,
          effectiveDate: dateOnly(input.hireDate),
          reason: 'Initial employee registration',
          changedBy: context.user.id,
        },
      });
      await tx.hrEmploymentAssignment.create({
        data: {
          organizationId,
          branchId: created.branchId,
          employeeId: created.id,
          departmentId: created.departmentId,
          jobTitleId: created.jobTitleId,
          jobGradeId: created.jobGradeId,
          reportingManagerId: created.reportingManagerId,
          workLocation: created.workLocation,
          assignmentType: 'HIRE',
          isPrimary: true,
          effectiveFrom: dateOnly(input.hireDate),
          reason: 'Initial employee registration',
          approvedBy: context.user.id,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.employeeCreated,
        entityType: 'hr_employee',
        entityId: created.id,
        details: { employeeNumber: created.employeeNumber, nameEn: created.nameEn },
      });
      return created;
    }),
  );
}

export async function updateEmployee(context: AuthContext, input: EmployeeUpdateInput) {
  assertUpdate(context);
  const employee = await getEmployee(context, input.id);
  if (
    input.branchId !== undefined ||
    input.departmentId !== undefined ||
    input.jobTitleId !== undefined ||
    input.jobGradeId !== undefined ||
    input.reportingManagerId !== undefined ||
    input.workLocation !== undefined
  ) {
    throw hrError(
      400,
      'assignment_required',
      'Branch, department, job title, grade, manager, and work location changes require an assignment record',
    );
  }
  if (input.employmentStatusId !== undefined) {
    throw hrError(
      400,
      'status_change_required',
      'Use the status change workflow for employment status',
    );
  }
  if (
    input.employeeNumber === null ||
    input.nameEn === null ||
    input.nameAr === null ||
    input.hireDate === null
  ) {
    throw hrError(400, 'required_field', 'Required employee fields cannot be cleared');
  }
  if (input.userId !== undefined && input.userId !== employee.userId) {
    await assertEmployeeReferences(context, employee.branchId, {
      employmentStatusId: employee.employmentStatusId,
      userId: input.userId,
    });
  }
  if (input.employeeNumber && input.employeeNumber !== employee.employeeNumber) {
    const duplicate = await withSqliteRetry(() =>
      prisma.hrEmployee.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeNumber: input.employeeNumber ?? '',
          id: { not: employee.id },
        },
        select: { id: true },
      }),
    );
    if (duplicate) throw hrError(409, 'employee_number_exists', 'Employee number already exists');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrEmployee.update({
        where: { id: employee.id },
        data: {
          ...(input.employeeNumber === undefined ? {} : { employeeNumber: input.employeeNumber }),
          ...(input.userId === undefined ? {} : { userId: input.userId }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.dateOfBirth === undefined
            ? {}
            : { dateOfBirth: input.dateOfBirth ? dateOnly(input.dateOfBirth) : null }),
          ...(input.gender === undefined ? {} : { gender: input.gender }),
          ...(input.personalEmail === undefined ? {} : { personalEmail: input.personalEmail }),
          ...(input.workEmail === undefined ? {} : { workEmail: input.workEmail }),
          ...(input.phone === undefined ? {} : { phone: input.phone }),
          ...(input.addressEn === undefined ? {} : { addressEn: input.addressEn }),
          ...(input.addressAr === undefined ? {} : { addressAr: input.addressAr }),
          ...(input.emergencyContactName === undefined
            ? {}
            : { emergencyContactName: input.emergencyContactName }),
          ...(input.emergencyContactPhone === undefined
            ? {}
            : { emergencyContactPhone: input.emergencyContactPhone }),
          ...(input.emergencyContactRelation === undefined
            ? {}
            : { emergencyContactRelation: input.emergencyContactRelation }),
          ...(input.employmentTypeId === undefined
            ? {}
            : { employmentTypeId: input.employmentTypeId }),
          ...(input.hireDate === undefined ? {} : { hireDate: dateOnly(input.hireDate) }),
          ...(input.probationEndDate === undefined
            ? {}
            : {
                probationEndDate: input.probationEndDate ? dateOnly(input.probationEndDate) : null,
              }),
          ...(input.contractStartDate === undefined
            ? {}
            : {
                contractStartDate: input.contractStartDate
                  ? dateOnly(input.contractStartDate)
                  : null,
              }),
          ...(input.contractEndDate === undefined
            ? {}
            : {
                contractEndDate: input.contractEndDate ? dateOnly(input.contractEndDate) : null,
              }),
          ...(input.workScheduleId === undefined ? {} : { workScheduleId: input.workScheduleId }),
          ...(input.qualificationsSummary === undefined
            ? {}
            : { qualificationsSummary: input.qualificationsSummary }),
          ...(input.certificationsSummary === undefined
            ? {}
            : { certificationsSummary: input.certificationsSummary }),
          ...(input.teachingSpecializations === undefined
            ? {}
            : { teachingSpecializations: input.teachingSpecializations }),
          ...(input.yearsExperience === undefined
            ? {}
            : { yearsExperience: input.yearsExperience }),
          ...(input.previousEmployment === undefined
            ? {}
            : { previousEmployment: input.previousEmployment }),
          ...(input.skills === undefined ? {} : { skills: input.skills }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        } as Prisma.HrEmployeeUncheckedUpdateInput,
      });
      await recordHrAudit(tx, {
        context,
        branchId: updated.branchId,
        action: HR_AUDIT_ACTIONS.employeeUpdated,
        entityType: 'hr_employee',
        entityId: updated.id,
        details: { employeeNumber: updated.employeeNumber },
      });
      return updated;
    }),
  );
}

export async function changeEmployeeStatus(context: AuthContext, input: EmployeeStatusChangeInput) {
  assertUpdate(context);
  const employee = await getEmployee(context, input.employeeId);
  const status = await withSqliteRetry(() =>
    prisma.hrEmploymentStatus.findFirst({
      where: { id: input.employmentStatusId, organizationId: context.user.organizationId },
    }),
  );
  if (!status) throw hrError(400, 'invalid_reference', 'Employment status was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const history = await tx.hrEmployeeStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          fromStatusId: employee.employmentStatusId,
          toStatusId: status.id,
          effectiveDate: dateOnly(input.effectiveDate),
          reason: input.reason,
          changedBy: context.user.id,
        },
      });
      const updated = await tx.hrEmployee.update({
        where: { id: employee.id },
        data: {
          employmentStatusId: status.id,
          isActive: status.category !== 'SEPARATED',
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.employeeStatusChanged,
        entityType: 'hr_employee',
        entityId: employee.id,
        details: {
          fromStatusId: employee.employmentStatusId,
          toStatusId: status.id,
          category: status.category,
          reason: input.reason,
        },
      });
      return { employee: updated, history };
    }),
  );
}

export async function createAssignment(context: AuthContext, input: AssignmentInput) {
  assertPermission(context, HR_PERMISSIONS.assignmentManage);
  const employee = await getEmployee(context, input.employeeId);
  const branchId = input.branchId ?? employee.branchId;
  await requireBranch(context, branchId);
  await assertDepartmentBranch(context, input.departmentId, branchId);
  if (input.jobTitleId) {
    const jobTitle = await withSqliteRetry(() =>
      prisma.hrJobTitle.findFirst({
        where: { id: input.jobTitleId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!jobTitle) throw hrError(400, 'invalid_reference', 'Job title was not found');
  }
  if (input.jobGradeId) {
    const grade = await withSqliteRetry(() =>
      prisma.hrJobGrade.findFirst({
        where: { id: input.jobGradeId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!grade) throw hrError(400, 'invalid_reference', 'Job grade was not found');
  }
  if (input.reportingManagerId) {
    const manager = await withSqliteRetry(() =>
      prisma.hrEmployee.findFirst({
        where: {
          id: input.reportingManagerId ?? undefined,
          organizationId: context.user.organizationId,
          branchId,
        },
      }),
    );
    if (!manager) throw hrError(400, 'invalid_reference', 'Reporting manager was not found');
  }
  const effectiveFrom = dateOnly(input.effectiveFrom);
  const effectiveTo = input.effectiveTo ? dateOnly(input.effectiveTo) : null;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.isPrimary !== false) {
        const previous = await tx.hrEmploymentAssignment.findFirst({
          where: {
            organizationId: context.user.organizationId,
            employeeId: employee.id,
            isPrimary: true,
            effectiveFrom: { lt: effectiveFrom },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: effectiveFrom } }],
          },
          orderBy: { effectiveFrom: 'desc' },
        });
        if (previous) {
          await tx.hrEmploymentAssignment.update({
            where: { id: previous.id },
            data: { effectiveTo: new Date(effectiveFrom.getTime() - 86_400_000) },
          });
        }
        const overlap = await tx.hrEmploymentAssignment.findFirst({
          where: {
            ...overlapWhere({
              organizationId: context.user.organizationId,
              employeeId: employee.id,
              effectiveFrom,
              effectiveTo,
            }),
            ...(previous ? { id: { not: previous.id } } : {}),
          },
          select: { id: true },
        });
        if (overlap) {
          throw hrError(
            409,
            'overlapping_assignment',
            'An active primary assignment already covers this period',
          );
        }
      }
      const assignment = await tx.hrEmploymentAssignment.create({
        data: {
          organizationId: context.user.organizationId,
          branchId,
          employeeId: employee.id,
          departmentId: input.departmentId ?? null,
          jobTitleId: input.jobTitleId ?? null,
          jobGradeId: input.jobGradeId ?? null,
          reportingManagerId: input.reportingManagerId ?? null,
          workLocation: input.workLocation ?? null,
          assignmentType: input.assignmentType,
          isPrimary: input.isPrimary ?? true,
          effectiveFrom,
          effectiveTo,
          reason: input.reason,
          approvedBy: input.approvedBy ?? context.user.id,
          createdBy: context.user.id,
        },
      });
      if ((input.isPrimary ?? true) && effectiveFrom <= dateOnly(new Date())) {
        await tx.hrEmployee.update({
          where: { id: employee.id },
          data: {
            branchId,
            departmentId: input.departmentId ?? null,
            jobTitleId: input.jobTitleId ?? null,
            jobGradeId: input.jobGradeId ?? null,
            reportingManagerId: input.reportingManagerId ?? null,
            workLocation: input.workLocation ?? null,
            updatedBy: context.user.id,
          },
        });
      }
      await recordHrAudit(tx, {
        context,
        branchId,
        action: HR_AUDIT_ACTIONS.employeeAssignmentCreated,
        entityType: 'hr_employment_assignment',
        entityId: assignment.id,
        details: {
          employeeId: employee.id,
          assignmentType: input.assignmentType,
          effectiveFrom: effectiveFrom.toISOString(),
        },
      });
      return assignment;
    }),
  );
}

export async function addQualification(context: AuthContext, input: QualificationInput) {
  assertUpdate(context);
  const employee = await getEmployee(context, input.employeeId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEmployeeQualification.create({
        data: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          degree: input.degree,
          institution: input.institution,
          fieldOfStudy: input.fieldOfStudy ?? null,
          startYear: input.startYear ?? null,
          endYear: input.endYear ?? null,
          grade: input.grade ?? null,
          attachmentId: input.attachmentId ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.employeeUpdated,
        entityType: 'hr_employee_qualification',
        entityId: created.id,
        details: { employeeId: employee.id, degree: input.degree },
      });
      return created;
    }),
  );
}

export async function addCertification(context: AuthContext, input: CertificationInput) {
  assertUpdate(context);
  const employee = await getEmployee(context, input.employeeId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEmployeeCertification.create({
        data: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          name: input.name,
          issuer: input.issuer,
          referenceNumber: input.referenceNumber ?? null,
          issuedAt: input.issuedAt ? dateOnly(input.issuedAt) : null,
          expiresAt: input.expiresAt ? dateOnly(input.expiresAt) : null,
          attachmentId: input.attachmentId ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.employeeUpdated,
        entityType: 'hr_employee_certification',
        entityId: created.id,
        details: { employeeId: employee.id, name: input.name },
      });
      return created;
    }),
  );
}

export async function addSkill(context: AuthContext, input: SkillInput) {
  assertUpdate(context);
  const employee = await getEmployee(context, input.employeeId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEmployeeSkill.create({
        data: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          skill: input.skill,
          proficiency: input.proficiency,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.employeeUpdated,
        entityType: 'hr_employee_skill',
        entityId: created.id,
        details: { employeeId: employee.id, skill: input.skill },
      });
      return created;
    }),
  );
}

export async function addEmployeeNote(context: AuthContext, input: NoteInput) {
  assertUpdate(context);
  if (input.isConfidential) assertConfidentialAccess(context);
  const employee = await getEmployee(context, input.employeeId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEmployeeNote.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          note: input.note,
          isConfidential: input.isConfidential ?? false,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.employeeNoteAdded,
        entityType: 'hr_employee_note',
        entityId: created.id,
        details: { employeeId: employee.id, isConfidential: created.isConfidential },
      });
      return created;
    }),
  );
}

export async function addEmployeeDocument(context: AuthContext, input: DocumentInput) {
  assertPermission(context, HR_PERMISSIONS.documentManage);
  const employee = await getEmployee(context, input.employeeId);
  const category = await withSqliteRetry(() =>
    prisma.hrDocumentCategory.findFirst({
      where: { id: input.categoryId, organizationId: context.user.organizationId },
    }),
  );
  if (!category) throw hrError(400, 'invalid_reference', 'Document category was not found');
  const isConfidential = input.isConfidential ?? category.isConfidential;
  if (isConfidential) assertConfidentialAccess(context);
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: {
        id: input.attachmentId,
        organizationId: context.user.organizationId,
        branchId: employee.branchId,
      },
    }),
  );
  if (!attachment) throw hrError(400, 'invalid_attachment', 'Attachment was not found');
  if (category.requiresExpiry && !input.expiresAt) {
    throw hrError(400, 'expiry_required', 'This document category requires an expiry date');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEmployeeDocument.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          attachmentId: attachment.id,
          categoryId: category.id,
          title: input.title,
          expiresAt: input.expiresAt ? dateOnly(input.expiresAt) : null,
          isConfidential,
          uploadedBy: context.user.id,
        },
      });
      await tx.hrDocumentAccessLog.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          documentId: created.id,
          actorId: context.user.id,
          action: 'UPLOAD',
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.employeeDocumentUploaded,
        entityType: 'hr_employee_document',
        entityId: created.id,
        details: { employeeId: employee.id, category: category.code, isConfidential },
      });
      return created;
    }),
  );
}

export async function prepareEmployeeDocumentDownload(context: AuthContext, documentId: string) {
  assertPermission(context, HR_PERMISSIONS.documentView);
  const document = await withSqliteRetry(() =>
    prisma.hrEmployeeDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      include: { attachment: true, employee: true, category: true },
    }),
  );
  if (!document) throw hrError(404, 'document_not_found', 'Document was not found');
  await requireBranch(context, document.branchId);
  if (document.isConfidential) assertConfidentialAccess(context);
  return document;
}

export async function recordEmployeeDocumentAccess(
  context: AuthContext,
  documentId: string,
  action: 'VIEW' | 'DOWNLOAD',
) {
  const document = await withSqliteRetry(() =>
    prisma.hrEmployeeDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
    }),
  );
  if (!document) return;
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.hrDocumentAccessLog.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: document.branchId,
          employeeId: document.employeeId,
          documentId: document.id,
          actorId: context.user.id,
          action,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: document.branchId,
        action: HR_AUDIT_ACTIONS.employeeDocumentAccessed,
        entityType: 'hr_employee_document',
        entityId: document.id,
        details: { action },
      });
    }),
  );
}
