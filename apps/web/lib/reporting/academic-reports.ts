import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { ReportingScope } from './shared';
import type { ReportColumn, ReportResult } from './types';

type Row = Record<string, string | number | boolean | null>;

function cols(entries: Array<[string, string, string, ReportColumn['type']?]>): ReportColumn[] {
  return entries.map(([key, labelEn, labelAr, type]) => ({
    key,
    labelEn,
    labelAr,
    type: type ?? 'text',
  }));
}

function base(
  key: string,
  titleEn: string,
  titleAr: string,
  scope: ReportingScope,
  columns: ReportColumn[],
  rows: Row[],
  totals: Record<string, string | number> = {},
): ReportResult {
  return {
    reportKey: key,
    titleEn,
    titleAr,
    category: 'ACADEMIC',
    generatedAt: new Date().toISOString(),
    scope: { ...scope, from: scope.fromKey, to: scope.toKey },
    filters: {},
    columns,
    rows,
    totals,
    notes: [
      'Student counts use enrollment status ACTIVE unless the report explicitly reports all statuses.',
      'Enrollment dates and branch scope are applied before grouping.',
    ],
    page: 1,
    pageSize: rows.length,
    total: rows.length,
  };
}

async function names(context: AuthContext, scope: ReportingScope) {
  const [branches, stages, grades, sections] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, id: { in: scope.branchIds } },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.educationalStage.findMany({
        where: { organizationId: context.user.organizationId },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.grade.findMany({
        where: { organizationId: context.user.organizationId },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.section.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: scope.branchIds } },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
  ]);
  return {
    branch: new Map(branches.map((item) => [item.id, item])),
    stage: new Map(stages.map((item) => [item.id, item])),
    grade: new Map(grades.map((item) => [item.id, item])),
    section: new Map(sections.map((item) => [item.id, item])),
  };
}

export async function runAcademicReport(
  context: AuthContext,
  scope: ReportingScope,
  report: string,
): Promise<ReportResult> {
  const organizationId = context.user.organizationId;
  const labels = await names(context, scope);
  if (report === 'academic-enrollment' || report === 'student-distribution') {
    const rows = await withSqliteRetry(() =>
      prisma.studentEnrollment.groupBy({
        by: ['branchId', 'stageId', 'gradeId', 'sectionId', 'status'],
        where: {
          organizationId,
          branchId: { in: scope.branchIds },
          ...(report === 'student-distribution' ? { status: 'ACTIVE' } : {}),
          ...(scope.academicYearId ? { academicYearId: scope.academicYearId } : {}),
          enrollmentDate: { gte: scope.from, lte: scope.to },
        },
        _count: { _all: true },
        orderBy: { _count: { branchId: 'desc' } },
      }),
    );
    const mapped = rows.map((row) => ({
      branchEn: labels.branch.get(row.branchId)?.nameEn ?? '',
      branchAr: labels.branch.get(row.branchId)?.nameAr ?? '',
      stageEn: labels.stage.get(row.stageId)?.nameEn ?? '',
      stageAr: labels.stage.get(row.stageId)?.nameAr ?? '',
      gradeEn: labels.grade.get(row.gradeId)?.nameEn ?? '',
      gradeAr: labels.grade.get(row.gradeId)?.nameAr ?? '',
      sectionEn: labels.section.get(row.sectionId)?.nameEn ?? '',
      sectionAr: labels.section.get(row.sectionId)?.nameAr ?? '',
      status: row.status,
      students: row._count._all,
    }));
    return base(
      report === 'academic-enrollment' ? 'ACADEMIC_ENROLLMENT' : 'ACADEMIC_DISTRIBUTION',
      report === 'academic-enrollment' ? 'Enrollment summary' : 'Student distribution',
      report === 'academic-enrollment' ? 'ملخص التسجيل' : 'توزيع الطلاب',
      scope,
      cols([
        ['branchEn', 'Branch (English)', 'الفرع (إنجليزي)'],
        ['branchAr', 'Branch (Arabic)', 'الفرع (عربي)'],
        ['stageEn', 'Stage (English)', 'المرحلة (إنجليزي)'],
        ['stageAr', 'Stage (Arabic)', 'المرحلة (عربي)'],
        ['gradeEn', 'Grade (English)', 'الصف (إنجليزي)'],
        ['gradeAr', 'Grade (Arabic)', 'الصف (عربي)'],
        ['sectionEn', 'Section (English)', 'الشعبة (إنجليزي)'],
        ['sectionAr', 'Section (Arabic)', 'الشعبة (عربي)'],
        ['status', 'Enrollment status', 'حالة التسجيل'],
        ['students', 'Students', 'الطلاب', 'number'],
      ]),
      mapped,
      { students: mapped.reduce((sum, row) => sum + row.students, 0) },
    );
  }
  if (report === 'admissions') {
    const rows = await withSqliteRetry(() =>
      prisma.admissionApplication.groupBy({
        by: ['status'],
        where: {
          organizationId,
          branchId: { in: scope.branchIds },
          applicationDate: { gte: scope.from, lte: scope.to },
          ...(scope.academicYearId ? { academicYearId: scope.academicYearId } : {}),
        },
        _count: { _all: true },
      }),
    );
    const mapped = rows.map((row) => ({ status: row.status, applications: row._count._all }));
    return base(
      'ADMISSION_STATISTICS',
      'Admission statistics',
      'إحصاءات القبول',
      scope,
      cols([
        ['status', 'Application status', 'حالة الطلب'],
        ['applications', 'Applications', 'الطلبات', 'number'],
      ]),
      mapped,
      { applications: mapped.reduce((sum, row) => sum + row.applications, 0) },
    );
  }
  if (report === 'student-status') {
    const rows = await withSqliteRetry(() =>
      prisma.student.groupBy({
        by: ['status'],
        where: { organizationId, branchId: { in: scope.branchIds } },
        _count: { _all: true },
      }),
    );
    const mapped = rows.map((row) => ({ status: row.status, students: row._count._all }));
    return base(
      'STUDENT_STATUS',
      'Student status',
      'حالة الطلاب',
      scope,
      cols([
        ['status', 'Student status', 'حالة الطالب'],
        ['students', 'Students', 'الطلاب', 'number'],
      ]),
      mapped,
      { students: mapped.reduce((sum, row) => sum + row.students, 0) },
    );
  }
  if (report === 'transfers') {
    const rows = await withSqliteRetry(() =>
      prisma.studentTransfer.findMany({
        where: {
          organizationId,
          branchId: { in: scope.branchIds },
          effectiveDate: { gte: scope.from, lte: scope.to },
        },
        include: { student: { include: { personProfile: true } }, branch: true },
        orderBy: { effectiveDate: 'desc' },
        take: 1000,
      }),
    );
    const mapped = rows.map((row) => ({
      studentNumber: row.student.studentNumber,
      studentName: row.student.personProfile.nameEn,
      branch: row.branch.nameEn,
      transferType: row.transferType,
      status: row.status,
      effectiveDate: row.effectiveDate.toISOString().slice(0, 10),
      destination: row.destinationSchool ?? '',
    }));
    return base(
      'STUDENT_TRANSFERS',
      'Student transfers',
      'انتقالات الطلاب',
      scope,
      cols([
        ['studentNumber', 'Student number', 'رقم الطالب'],
        ['studentName', 'Student name', 'اسم الطالب'],
        ['branch', 'Branch', 'الفرع'],
        ['transferType', 'Transfer type', 'نوع الانتقال'],
        ['status', 'Status', 'الحالة'],
        ['effectiveDate', 'Effective date', 'تاريخ السريان', 'date'],
        ['destination', 'Destination school', 'المدرسة المستقبلة'],
      ]),
      mapped,
    );
  }
  const rows = await withSqliteRetry(() =>
    prisma.studentWithdrawal.findMany({
      where: {
        organizationId,
        branchId: { in: scope.branchIds },
        requestedEffectiveDate: { gte: scope.from, lte: scope.to },
      },
      include: { student: { include: { personProfile: true } }, branch: true },
      orderBy: { requestedEffectiveDate: 'desc' },
      take: 1000,
    }),
  );
  const mapped = rows.map((row) => ({
    studentNumber: row.student.studentNumber,
    studentName: row.student.personProfile.nameEn,
    branch: row.branch.nameEn,
    status: row.status,
    reason: row.reason,
    requestedDate: row.requestedEffectiveDate.toISOString().slice(0, 10),
    finalDate: row.finalWithdrawalDate?.toISOString().slice(0, 10) ?? '',
  }));
  return base(
    'STUDENT_WITHDRAWALS',
    'Student withdrawals',
    'انسحاب الطلاب',
    scope,
    cols([
      ['studentNumber', 'Student number', 'رقم الطالب'],
      ['studentName', 'Student name', 'اسم الطالب'],
      ['branch', 'Branch', 'الفرع'],
      ['status', 'Status', 'الحالة'],
      ['reason', 'Reason', 'السبب'],
      ['requestedDate', 'Requested effective date', 'تاريخ السريان المطلوب', 'date'],
      ['finalDate', 'Final withdrawal date', 'تاريخ الانسحاب النهائي', 'date'],
    ]),
    mapped,
  );
}
