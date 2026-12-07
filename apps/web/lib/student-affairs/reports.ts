import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { accessibleBranchIds, notFound, requirePermissionForService } from './shared';

export interface ReportOverview {
  filters: {
    branchId: string | null;
    academicYearId: string | null;
    from: string | null;
    to: string | null;
  };
  students: {
    total: number;
    byBranch: Array<{
      branchId: string;
      branchNameEn: string;
      branchNameAr: string;
      count: number;
    }>;
    byStage: Array<{ stageId: string; stageNameEn: string; stageNameAr: string; count: number }>;
    byGrade: Array<{ gradeId: string; gradeNameEn: string; gradeNameAr: string; count: number }>;
    byStatus: Array<{ status: string; count: number }>;
  };
  requests: {
    total: number;
    byType: Array<{ requestTypeId: string; nameEn: string; nameAr: string; count: number }>;
    byStatus: Array<{ status: string; count: number }>;
    pending: number;
    overdue: number;
  };
  activity: {
    transfers: number;
    withdrawals: number;
    reAdmissions: number;
    documentsIssued: number;
    transactions: number;
  };
}

export async function getReportOverview(
  context: AuthContext,
  input: { branchId?: string; academicYearId?: string; from?: Date; to?: Date },
): Promise<ReportOverview> {
  requirePermissionForService(context, 'student-affairs.report.view');
  const branchIds = accessibleBranchIds(context);
  if (input.branchId && branchIds && !branchIds.includes(input.branchId)) {
    throw notFound('Branch was not found');
  }
  const branchFilter = input.branchId
    ? { branchId: input.branchId }
    : branchIds
      ? { branchId: { in: branchIds } }
      : {};
  const dateFilter =
    input.from || input.to
      ? {
          ...(input.from ? { gte: input.from } : {}),
          ...(input.to ? { lte: input.to } : {}),
        }
      : undefined;

  const [students, enrollments, requests, transfers, withdrawals, reAdmissions, documents] =
    await withSqliteRetry(() =>
      Promise.all([
        prisma.student.findMany({
          where: { organizationId: context.user.organizationId, ...branchFilter },
          select: { id: true, branchId: true, status: true, branch: true },
        }),
        prisma.studentEnrollment.findMany({
          where: {
            organizationId: context.user.organizationId,
            status: 'ACTIVE',
            ...branchFilter,
            ...(input.academicYearId ? { academicYearId: input.academicYearId } : {}),
            ...(dateFilter ? { enrollmentDate: dateFilter } : {}),
          },
          select: {
            studentId: true,
            stageId: true,
            gradeId: true,
            stage: true,
            grade: true,
          },
        }),
        prisma.studentAffairsRequest.findMany({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            ...(dateFilter ? { createdAt: dateFilter } : {}),
          },
          select: {
            id: true,
            status: true,
            dueDate: true,
            requestTypeId: true,
            requestType: true,
          },
        }),
        prisma.studentTransfer.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            ...(dateFilter ? { createdAt: dateFilter } : {}),
          },
        }),
        prisma.studentWithdrawal.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            ...(dateFilter ? { createdAt: dateFilter } : {}),
          },
        }),
        prisma.studentReAdmission.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            ...(dateFilter ? { createdAt: dateFilter } : {}),
          },
        }),
        prisma.officialDocument.count({
          where: {
            organizationId: context.user.organizationId,
            ...branchFilter,
            ...(dateFilter ? { issueDate: dateFilter } : {}),
          },
        }),
      ]),
    );

  const byBranch = new Map<
    string,
    { branchId: string; branchNameEn: string; branchNameAr: string; count: number }
  >();
  for (const student of students) {
    const current = byBranch.get(student.branchId);
    byBranch.set(student.branchId, {
      branchId: student.branchId,
      branchNameEn: student.branch.nameEn,
      branchNameAr: student.branch.nameAr,
      count: (current?.count ?? 0) + 1,
    });
  }

  const stageStudents = new Map<string, Set<string>>();
  const gradeStudents = new Map<string, Set<string>>();
  const stageLabels = new Map<string, { nameEn: string; nameAr: string }>();
  const gradeLabels = new Map<string, { nameEn: string; nameAr: string }>();
  for (const enrollment of enrollments) {
    if (!stageStudents.has(enrollment.stageId)) stageStudents.set(enrollment.stageId, new Set());
    stageStudents.get(enrollment.stageId)?.add(enrollment.studentId);
    stageLabels.set(enrollment.stageId, {
      nameEn: enrollment.stage.nameEn,
      nameAr: enrollment.stage.nameAr,
    });
    if (!gradeStudents.has(enrollment.gradeId)) gradeStudents.set(enrollment.gradeId, new Set());
    gradeStudents.get(enrollment.gradeId)?.add(enrollment.studentId);
    gradeLabels.set(enrollment.gradeId, {
      nameEn: enrollment.grade.nameEn,
      nameAr: enrollment.grade.nameAr,
    });
  }

  const statusCounts = new Map<string, number>();
  for (const student of students) {
    statusCounts.set(student.status, (statusCounts.get(student.status) ?? 0) + 1);
  }
  const requestTypeCounts = new Map<string, { nameEn: string; nameAr: string; count: number }>();
  const requestStatusCounts = new Map<string, number>();
  const now = new Date();
  let pending = 0;
  let overdue = 0;
  for (const request of requests) {
    requestTypeCounts.set(request.requestTypeId, {
      nameEn: request.requestType.nameEn,
      nameAr: request.requestType.nameAr,
      count: (requestTypeCounts.get(request.requestTypeId)?.count ?? 0) + 1,
    });
    requestStatusCounts.set(request.status, (requestStatusCounts.get(request.status) ?? 0) + 1);
    if (
      ['SUBMITTED', 'UNDER_REVIEW', 'RETURNED_FOR_CORRECTION', 'IN_PROGRESS'].includes(
        request.status,
      )
    ) {
      pending += 1;
      if (request.dueDate && request.dueDate < now) overdue += 1;
    }
  }

  return {
    filters: {
      branchId: input.branchId ?? null,
      academicYearId: input.academicYearId ?? null,
      from: input.from?.toISOString() ?? null,
      to: input.to?.toISOString() ?? null,
    },
    students: {
      total: students.length,
      byBranch: [...byBranch.values()].sort((a, b) => a.branchNameEn.localeCompare(b.branchNameEn)),
      byStage: [...stageStudents.entries()]
        .map(([stageId, ids]) => ({
          stageId,
          stageNameEn: stageLabels.get(stageId)?.nameEn ?? stageId,
          stageNameAr: stageLabels.get(stageId)?.nameAr ?? stageId,
          count: ids.size,
        }))
        .sort((a, b) => a.stageNameEn.localeCompare(b.stageNameEn)),
      byGrade: [...gradeStudents.entries()]
        .map(([gradeId, ids]) => ({
          gradeId,
          gradeNameEn: gradeLabels.get(gradeId)?.nameEn ?? gradeId,
          gradeNameAr: gradeLabels.get(gradeId)?.nameAr ?? gradeId,
          count: ids.size,
        }))
        .sort((a, b) => a.gradeNameEn.localeCompare(b.gradeNameEn)),
      byStatus: [...statusCounts.entries()]
        .map(([status, count]) => ({ status, count }))
        .sort((a, b) => a.status.localeCompare(b.status)),
    },
    requests: {
      total: requests.length,
      byType: [...requestTypeCounts.entries()]
        .map(([requestTypeId, value]) => ({ requestTypeId, ...value }))
        .sort((a, b) => a.nameEn.localeCompare(b.nameEn)),
      byStatus: [...requestStatusCounts.entries()]
        .map(([status, count]) => ({ status, count }))
        .sort((a, b) => a.status.localeCompare(b.status)),
      pending,
      overdue,
    },
    activity: {
      transfers,
      withdrawals,
      reAdmissions,
      documentsIssued: documents,
      transactions: requests.length + transfers + withdrawals + reAdmissions + documents,
    },
  };
}

export function reportOverviewCsv(report: ReportOverview): string {
  const rows: string[][] = [['section', 'key', 'label_en', 'label_ar', 'count']];
  rows.push([
    'students',
    'total',
    'Total students',
    'إجمالي الطلاب',
    String(report.students.total),
  ]);
  for (const entry of report.students.byBranch) {
    rows.push([
      'students.byBranch',
      entry.branchId,
      entry.branchNameEn,
      entry.branchNameAr,
      String(entry.count),
    ]);
  }
  for (const entry of report.students.byStage) {
    rows.push([
      'students.byStage',
      entry.stageId,
      entry.stageNameEn,
      entry.stageNameAr,
      String(entry.count),
    ]);
  }
  for (const entry of report.students.byGrade) {
    rows.push([
      'students.byGrade',
      entry.gradeId,
      entry.gradeNameEn,
      entry.gradeNameAr,
      String(entry.count),
    ]);
  }
  for (const entry of report.students.byStatus) {
    rows.push(['students.byStatus', entry.status, entry.status, entry.status, String(entry.count)]);
  }
  rows.push([
    'requests',
    'total',
    'Total requests',
    'إجمالي الطلبات',
    String(report.requests.total),
  ]);
  rows.push([
    'requests',
    'pending',
    'Pending requests',
    'طلبات معلقة',
    String(report.requests.pending),
  ]);
  rows.push([
    'requests',
    'overdue',
    'Overdue requests',
    'طلبات متأخرة',
    String(report.requests.overdue),
  ]);
  for (const entry of report.requests.byType) {
    rows.push([
      'requests.byType',
      entry.requestTypeId,
      entry.nameEn,
      entry.nameAr,
      String(entry.count),
    ]);
  }
  for (const entry of report.requests.byStatus) {
    rows.push(['requests.byStatus', entry.status, entry.status, entry.status, String(entry.count)]);
  }
  rows.push([
    'activity',
    'transfers',
    'Transfers',
    'عمليات النقل',
    String(report.activity.transfers),
  ]);
  rows.push([
    'activity',
    'withdrawals',
    'Withdrawals',
    'عمليات السحب',
    String(report.activity.withdrawals),
  ]);
  rows.push([
    'activity',
    'reAdmissions',
    'Re-admissions',
    'إعادة القبول',
    String(report.activity.reAdmissions),
  ]);
  rows.push([
    'activity',
    'documentsIssued',
    'Official documents issued',
    'المستندات الصادرة',
    String(report.activity.documentsIssued),
  ]);
  rows.push([
    'activity',
    'transactions',
    'Total transactions',
    'إجمالي الحركات',
    String(report.activity.transactions),
  ]);
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const safe = /^[=+\-@\t\r]/.test(cell.trimStart()) ? `'${cell}` : cell;
          return `"${safe.replace(/"/g, '""')}"`;
        })
        .join(','),
    )
    .join('\n');
}
