import 'server-only';
import { prisma } from '../db';
import type { AuthContext } from '../security/session';
import { hasPermission } from '../security/authorization';
import { HR_PERMISSIONS } from './constants';
import { accessibleBranchIds } from './shared';

export async function getHrPageOptions(context: AuthContext) {
  const organizationId = context.user.organizationId;
  const branchIds = await accessibleBranchIds(context);
  const [
    branches,
    departments,
    jobGrades,
    jobTitles,
    employmentTypes,
    contractTypes,
    employmentStatuses,
    workSchedules,
    leaveTypes,
    leavePolicies,
    documentCategories,
    requestTypes,
    employees,
    academicYears,
    subjects,
    stages,
    sections,
    classrooms,
    users,
    evaluationCriteria,
  ] = await Promise.all([
    prisma.branch.findMany({
      where: { organizationId, id: { in: branchIds } },
      orderBy: { nameEn: 'asc' },
    }),
    prisma.hrDepartment.findMany({
      where: { organizationId, branchId: { in: branchIds } },
      orderBy: [{ branchId: 'asc' }, { sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    prisma.hrJobGrade.findMany({
      where: { organizationId },
      orderBy: { level: 'asc' },
    }),
    prisma.hrJobTitle.findMany({
      where: { organizationId },
      orderBy: { nameEn: 'asc' },
    }),
    prisma.hrEmploymentType.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    prisma.hrContractType.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    prisma.hrEmploymentStatus.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    prisma.hrWorkSchedule.findMany({
      where: { organizationId, branchId: { in: branchIds } },
      orderBy: [{ branchId: 'asc' }, { nameEn: 'asc' }],
    }),
    prisma.hrLeaveType.findMany({
      where: { organizationId, branchId: { in: branchIds } },
      orderBy: [{ branchId: 'asc' }, { sortOrder: 'asc' }],
    }),
    prisma.hrLeavePolicy.findMany({
      where: { organizationId, branchId: { in: branchIds } },
      include: { leaveType: true, employmentType: true },
      orderBy: [{ branchId: 'asc' }, { leaveTypeId: 'asc' }],
    }),
    prisma.hrDocumentCategory.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    prisma.hrRequestType.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    prisma.hrEmployee.findMany({
      where: { organizationId, branchId: { in: branchIds } },
      select: {
        id: true,
        employeeNumber: true,
        nameEn: true,
        nameAr: true,
        branchId: true,
        departmentId: true,
        jobTitleId: true,
        employmentStatusId: true,
        isActive: true,
      },
      orderBy: [{ branchId: 'asc' }, { employeeNumber: 'asc' }],
      take: 1000,
    }),
    prisma.academicYear.findMany({
      where: { organizationId },
      orderBy: { startsOn: 'desc' },
    }),
    prisma.subject.findMany({
      where: { organizationId },
      orderBy: { nameEn: 'asc' },
    }),
    prisma.educationalStage.findMany({
      where: { organizationId },
      orderBy: { displayOrder: 'asc' },
    }),
    prisma.section.findMany({
      where: { organizationId, branchId: { in: branchIds } },
      include: { grade: true, academicYear: true },
      orderBy: [{ academicYearId: 'desc' }, { nameEn: 'asc' }],
      take: 1000,
    }),
    prisma.classroom.findMany({
      where: { organizationId, branchId: { in: branchIds } },
      orderBy: { nameEn: 'asc' },
      take: 1000,
    }),
    prisma.user.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, email: true, nameEn: true, nameAr: true },
      orderBy: { nameEn: 'asc' },
      take: 1000,
    }),
    prisma.hrEvaluationCriterion.findMany({
      where: { organizationId, isActive: true },
      orderBy: [{ templateId: 'asc' }, { sortOrder: 'asc' }],
      take: 1000,
    }),
  ]);
  const canSeeEmployees =
    hasPermission(context, HR_PERMISSIONS.employeeView) ||
    hasPermission(context, HR_PERMISSIONS.employeeCreate) ||
    hasPermission(context, HR_PERMISSIONS.employeeUpdate);
  const canSeeLeave =
    hasPermission(context, HR_PERMISSIONS.leaveView) ||
    hasPermission(context, HR_PERMISSIONS.leaveManage) ||
    hasPermission(context, HR_PERMISSIONS.leaveApprove);
  const canSeeEvaluations =
    hasPermission(context, HR_PERMISSIONS.evaluationView) ||
    hasPermission(context, HR_PERMISSIONS.evaluationManage) ||
    hasPermission(context, HR_PERMISSIONS.evaluationConfidentialView);
  const canSeeTeachers = hasPermission(context, HR_PERMISSIONS.teacherManage);
  return {
    branches,
    departments,
    jobGrades,
    jobTitles,
    employmentTypes,
    contractTypes,
    employmentStatuses,
    workSchedules,
    leaveTypes,
    leavePolicies: canSeeLeave ? leavePolicies : [],
    documentCategories,
    requestTypes,
    employees: canSeeEmployees ? employees : [],
    academicYears: canSeeTeachers ? academicYears : [],
    subjects: canSeeTeachers ? subjects : [],
    stages: canSeeTeachers ? stages : [],
    sections: canSeeTeachers ? sections : [],
    classrooms: canSeeTeachers ? classrooms : [],
    users: canSeeEmployees ? users : [],
    evaluationCriteria: canSeeEvaluations ? evaluationCriteria : [],
  };
}

export type HrPageOptions = Awaited<ReturnType<typeof getHrPageOptions>>;
