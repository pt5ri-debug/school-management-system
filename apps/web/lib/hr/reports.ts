import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { HR_AUDIT_ACTIONS, HR_PERMISSIONS } from './constants';
import type { hrReportQuerySchema } from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  dateRangeFilter,
  recordHrAudit,
  requireBranch,
} from './shared';

type ReportQuery = z.infer<typeof hrReportQuerySchema>;

export interface HrReportResult {
  report: string;
  generatedAt: string;
  columns: string[];
  rows: Array<Record<string, string | number | null>>;
}

function employeeWhere(context: AuthContext, query: ReportQuery, branchIds: string[]) {
  return {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.jobTitleId ? { jobTitleId: query.jobTitleId } : {}),
    ...(query.employmentTypeId ? { employmentTypeId: query.employmentTypeId } : {}),
    ...(query.employmentStatusId ? { employmentStatusId: query.employmentStatusId } : {}),
  };
}

export async function generateHrReport(
  context: AuthContext,
  query: ReportQuery,
): Promise<HrReportResult> {
  assertPermission(context, HR_PERMISSIONS.reportView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const where = employeeWhere(context, query, branchIds);
  const generatedAt = new Date().toISOString();

  switch (query.report) {
    case 'EMPLOYEE_DIRECTORY': {
      const rows = await prisma.hrEmployee.findMany({
        where,
        include: {
          branch: true,
          department: true,
          jobTitle: true,
          employmentType: true,
          employmentStatus: true,
        },
        orderBy: [{ branchId: 'asc' }, { employeeNumber: 'asc' }],
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'nameEn',
          'nameAr',
          'branch',
          'department',
          'jobTitle',
          'employmentType',
          'status',
          'hireDate',
          'workEmail',
          'phone',
        ],
        rows: rows.map((row) => ({
          employeeNumber: row.employeeNumber,
          nameEn: row.nameEn,
          nameAr: row.nameAr,
          branch: row.branch.nameEn,
          department: row.department?.nameEn ?? null,
          jobTitle: row.jobTitle?.nameEn ?? null,
          employmentType: row.employmentType?.nameEn ?? null,
          status: row.employmentStatusId,
          hireDate: row.hireDate.toISOString().slice(0, 10),
          workEmail: row.workEmail,
          phone: row.phone,
        })),
      };
    }
    case 'HEADCOUNT_BY_BRANCH': {
      const groups = await prisma.hrEmployee.groupBy({
        by: ['branchId'],
        where,
        _count: { _all: true },
      });
      const branches = await prisma.branch.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: groups.map((g) => g.branchId) },
        },
      });
      const names = new Map(branches.map((branch) => [branch.id, branch.nameEn]));
      return {
        report: query.report,
        generatedAt,
        columns: ['branchId', 'branch', 'employees'],
        rows: groups.map((group) => ({
          branchId: group.branchId,
          branch: names.get(group.branchId) ?? group.branchId,
          employees: group._count._all,
        })),
      };
    }
    case 'EMPLOYEES_BY_DEPARTMENT': {
      const groups = await prisma.hrEmployee.groupBy({
        by: ['departmentId'],
        where,
        _count: { _all: true },
      });
      const departments = await prisma.hrDepartment.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: {
            in: groups.map((group) => group.departmentId).filter((id): id is string => Boolean(id)),
          },
        },
      });
      const names = new Map(departments.map((department) => [department.id, department.nameEn]));
      return {
        report: query.report,
        generatedAt,
        columns: ['departmentId', 'department', 'employees'],
        rows: groups.map((group) => ({
          departmentId: group.departmentId,
          department: group.departmentId
            ? (names.get(group.departmentId) ?? group.departmentId)
            : 'Unassigned',
          employees: group._count._all,
        })),
      };
    }
    case 'EMPLOYEES_BY_JOB_TITLE': {
      const groups = await prisma.hrEmployee.groupBy({
        by: ['jobTitleId'],
        where,
        _count: { _all: true },
      });
      const titles = await prisma.hrJobTitle.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: {
            in: groups.map((group) => group.jobTitleId).filter((id): id is string => Boolean(id)),
          },
        },
      });
      const names = new Map(titles.map((title) => [title.id, title.nameEn]));
      return {
        report: query.report,
        generatedAt,
        columns: ['jobTitleId', 'jobTitle', 'employees'],
        rows: groups.map((group) => ({
          jobTitleId: group.jobTitleId,
          jobTitle: group.jobTitleId
            ? (names.get(group.jobTitleId) ?? group.jobTitleId)
            : 'Unassigned',
          employees: group._count._all,
        })),
      };
    }
    case 'EMPLOYMENT_STATUS': {
      const groups = await prisma.hrEmployee.groupBy({
        by: ['employmentStatusId'],
        where,
        _count: { _all: true },
      });
      const statuses = await prisma.hrEmploymentStatus.findMany({
        where: { organizationId: context.user.organizationId },
      });
      const byId = new Map(statuses.map((status) => [status.id, status]));
      return {
        report: query.report,
        generatedAt,
        columns: ['statusCode', 'statusEn', 'category', 'employees'],
        rows: groups.map((group) => ({
          statusCode: byId.get(group.employmentStatusId)?.code ?? group.employmentStatusId,
          statusEn: byId.get(group.employmentStatusId)?.nameEn ?? null,
          category: byId.get(group.employmentStatusId)?.category ?? null,
          employees: group._count._all,
        })),
      };
    }
    case 'CONTRACT_EXPIRY': {
      const rows = await prisma.hrContract.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: { in: ['ACTIVE', 'APPROVED'] },
          endDate: {
            not: null,
            ...(dateRangeFilter(query.from, query.to)
              ? dateRangeFilter(query.from, query.to)
              : { lte: new Date(Date.now() + 90 * 86_400_000) }),
          },
        },
        include: { employee: true, branch: true, contractType: true },
        orderBy: { endDate: 'asc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'contractNumber',
          'employeeNumber',
          'employee',
          'branch',
          'contractType',
          'startDate',
          'endDate',
          'status',
        ],
        rows: rows.map((row) => ({
          contractNumber: row.contractNumber,
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          branch: row.branch.nameEn,
          contractType: row.contractType.nameEn,
          startDate: row.startDate.toISOString().slice(0, 10),
          endDate: row.endDate?.toISOString().slice(0, 10) ?? null,
          status: row.status,
        })),
      };
    }
    case 'TRANSFERS': {
      const rows = await prisma.hrEmploymentAssignment.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          assignmentType: {
            in: ['TRANSFER', 'DEPARTMENT_CHANGE', 'JOB_TITLE_CHANGE', 'PROMOTION'],
          },
          ...(dateRangeFilter(query.from, query.to)
            ? { effectiveFrom: dateRangeFilter(query.from, query.to) }
            : {}),
        },
        include: { employee: true, branch: true, department: true, jobTitle: true },
        orderBy: { effectiveFrom: 'desc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'type',
          'branch',
          'department',
          'jobTitle',
          'effectiveFrom',
          'effectiveTo',
          'reason',
        ],
        rows: rows.map((row) => ({
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          type: row.assignmentType,
          branch: row.branch.nameEn,
          department: row.department?.nameEn ?? null,
          jobTitle: row.jobTitle?.nameEn ?? null,
          effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
          effectiveTo: row.effectiveTo?.toISOString().slice(0, 10) ?? null,
          reason: row.reason,
        })),
      };
    }
    case 'ATTENDANCE_SUMMARY': {
      const rows = await prisma.hrStaffAttendance.groupBy({
        by: ['employeeId', 'status'],
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          ...(dateRangeFilter(query.from, query.to)
            ? { attendanceDate: dateRangeFilter(query.from, query.to) }
            : {}),
        },
        _count: { _all: true },
        _sum: { lateMinutes: true, earlyDepartureMinutes: true, overtimeMinutes: true },
      });
      const employees = await prisma.hrEmployee.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: rows.map((row) => row.employeeId) },
        },
      });
      const byId = new Map(employees.map((employee) => [employee.id, employee]));
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'status',
          'records',
          'lateMinutes',
          'earlyDepartureMinutes',
          'overtimeMinutes',
        ],
        rows: rows.map((row) => ({
          employeeNumber: byId.get(row.employeeId)?.employeeNumber ?? row.employeeId,
          employee: byId.get(row.employeeId)?.nameEn ?? null,
          status: row.status,
          records: row._count._all,
          lateMinutes: row._sum.lateMinutes ?? 0,
          earlyDepartureMinutes: row._sum.earlyDepartureMinutes ?? 0,
          overtimeMinutes: row._sum.overtimeMinutes ?? 0,
        })),
      };
    }
    case 'LATE_AND_ABSENCE': {
      const rows = await prisma.hrStaffAttendance.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: { in: ['LATE', 'ABSENT', 'PARTIAL'] },
          ...(dateRangeFilter(query.from, query.to)
            ? { attendanceDate: dateRangeFilter(query.from, query.to) }
            : {}),
        },
        include: { employee: true, branch: true },
        orderBy: { attendanceDate: 'desc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'branch',
          'date',
          'status',
          'lateMinutes',
          'earlyDepartureMinutes',
          'notes',
        ],
        rows: rows.map((row) => ({
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          branch: row.branch.nameEn,
          date: row.attendanceDate.toISOString().slice(0, 10),
          status: row.status,
          lateMinutes: row.lateMinutes,
          earlyDepartureMinutes: row.earlyDepartureMinutes,
          notes: row.notes,
        })),
      };
    }
    case 'LEAVE_BALANCES': {
      const rows = await prisma.hrLeaveBalance.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: { employee: true, branch: true, leaveType: true },
        orderBy: [{ periodKey: 'desc' }, { employeeId: 'asc' }],
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'branch',
          'leaveType',
          'periodKey',
          'entitled',
          'accrued',
          'carriedOver',
          'adjustment',
          'used',
          'pending',
          'available',
        ],
        rows: rows.map((row) => ({
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          branch: row.branch.nameEn,
          leaveType: row.leaveType.nameEn,
          periodKey: row.periodKey,
          entitled: row.entitledDays,
          accrued: row.accruedDays,
          carriedOver: row.carriedOverDays,
          adjustment: row.adjustmentDays,
          used: row.usedDays,
          pending: row.pendingDays,
          available:
            row.entitledDays +
            row.accruedDays +
            row.carriedOverDays +
            row.adjustmentDays -
            row.usedDays -
            row.pendingDays,
        })),
      };
    }
    case 'LEAVE_REQUESTS': {
      const rows = await prisma.hrLeaveRequest.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          ...(dateRangeFilter(query.from, query.to)
            ? { startDate: dateRangeFilter(query.from, query.to) }
            : {}),
        },
        include: { employee: true, branch: true, leaveType: true },
        orderBy: { startDate: 'desc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'branch',
          'leaveType',
          'startDate',
          'endDate',
          'days',
          'status',
          'reason',
        ],
        rows: rows.map((row) => ({
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          branch: row.branch.nameEn,
          leaveType: row.leaveType.nameEn,
          startDate: row.startDate.toISOString().slice(0, 10),
          endDate: row.endDate.toISOString().slice(0, 10),
          days: row.days,
          status: row.status,
          reason: row.reason,
        })),
      };
    }
    case 'OVERTIME': {
      const rows = await prisma.hrStaffAttendance.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          overtimeMinutes: { gt: 0 },
          ...(dateRangeFilter(query.from, query.to)
            ? { attendanceDate: dateRangeFilter(query.from, query.to) }
            : {}),
        },
        include: { employee: true, branch: true },
        orderBy: { attendanceDate: 'desc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: ['employeeNumber', 'employee', 'branch', 'date', 'overtimeMinutes', 'status'],
        rows: rows.map((row) => ({
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          branch: row.branch.nameEn,
          date: row.attendanceDate.toISOString().slice(0, 10),
          overtimeMinutes: row.overtimeMinutes,
          status: row.status,
        })),
      };
    }
    case 'TRAINING_PARTICIPATION': {
      const rows = await prisma.hrTrainingAttendee.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: { employee: true, branch: true, course: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'branch',
          'course',
          'provider',
          'startDate',
          'completionStatus',
          'score',
        ],
        rows: rows.map((row) => ({
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          branch: row.branch.nameEn,
          course: row.course.titleEn,
          provider: row.course.provider,
          startDate: row.course.startDate.toISOString().slice(0, 10),
          completionStatus: row.completionStatus,
          score: row.score,
        })),
      };
    }
    case 'EVALUATION_STATUS': {
      const confidential = hasPermission(context, HR_PERMISSIONS.evaluationConfidentialView);
      const rows = await prisma.hrEvaluation.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: { employee: true, branch: true, period: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'branch',
          'period',
          'status',
          'overallScore',
          'approvedAt',
        ],
        rows: rows.map((row) => ({
          employeeNumber: row.employee.employeeNumber,
          employee: row.employee.nameEn,
          branch: row.branch.nameEn,
          period: row.period.nameEn,
          status: row.status,
          overallScore: confidential ? row.overallScore : null,
          approvedAt: row.approvedAt?.toISOString().slice(0, 10) ?? null,
        })),
      };
    }
    case 'DOCUMENT_COMPLETENESS': {
      const employees = await prisma.hrEmployee.findMany({
        where,
        include: {
          branch: true,
          documents: { include: { category: true } },
        },
        orderBy: { employeeNumber: 'asc' },
        take: 5000,
      });
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'branch',
          'documents',
          'confidentialDocuments',
          'expiringDocuments',
          'hasContractDocument',
        ],
        rows: employees.map((employee) => ({
          employeeNumber: employee.employeeNumber,
          employee: employee.nameEn,
          branch: employee.branch.nameEn,
          documents: employee.documents.length,
          confidentialDocuments: employee.documents.filter((document) => document.isConfidential)
            .length,
          expiringDocuments: employee.documents.filter(
            (document) =>
              document.expiresAt && document.expiresAt <= new Date(Date.now() + 60 * 86_400_000),
          ).length,
          hasContractDocument: employee.documents.some(
            (document) => document.category.code === 'CONTRACT',
          )
            ? 'YES'
            : 'NO',
        })),
      };
    }
    default:
      return { report: query.report, generatedAt, columns: [], rows: [] };
  }
}

export async function recordReportExport(context: AuthContext, report: string, format: string) {
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.reportExported,
        entityType: 'hr_report',
        entityId: report,
        details: { report, format, generatedAt: new Date().toISOString() },
      });
    }),
  );
}

export function reportToCsv(result: HrReportResult): string {
  const escape = (value: string | number | null): string => {
    const text = value === null ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [
    result.columns.join(','),
    ...result.rows.map((row) =>
      result.columns.map((column) => escape(row[column] ?? null)).join(','),
    ),
  ].join('\n');
}

export function reportDateRange(query: ReportQuery): { from?: Date; to?: Date } {
  return {
    ...(query.from ? { from: dateOnly(query.from) } : {}),
    ...(query.to ? { to: dateOnly(query.to) } : {}),
  };
}
