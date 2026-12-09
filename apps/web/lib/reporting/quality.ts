import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { ReportingScope } from './shared';
import { recordReportingAudit } from './shared';
import { REPORTING_AUDIT_ACTIONS } from './constants';

export interface QualityCheck {
  key: string;
  titleEn: string;
  titleAr: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  count: number;
  rows: Array<Record<string, string | number | null>>;
}

export async function getDataQualityReport(
  context: AuthContext,
  scope: ReportingScope,
): Promise<{ generatedAt: string; scope: Record<string, unknown>; checks: QualityCheck[] }> {
  const organizationId = context.user.organizationId;
  const branchId = { in: scope.branchIds };
  const [
    missingContact,
    withoutEnrollment,
    duplicateEnrollments,
    missingMarks,
    negativeInvoices,
    negativeStock,
    incompleteWorkOrders,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.student.findMany({
        where: { organizationId, branchId, status: 'ACTIVE', phone: null, email: null },
        select: {
          id: true,
          studentNumber: true,
          personProfile: { select: { nameEn: true } },
          branch: { select: { nameEn: true } },
        },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          organizationId,
          branchId,
          status: 'ACTIVE',
          enrollments: { none: { status: 'ACTIVE' } },
        },
        select: {
          id: true,
          studentNumber: true,
          personProfile: { select: { nameEn: true } },
          branch: { select: { nameEn: true } },
        },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.studentEnrollment.groupBy({
        by: ['studentId', 'academicYearId'],
        where: { organizationId, branchId, status: 'ACTIVE' },
        _count: { _all: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.examMark.count({
        where: { organizationId, branchId, examStatus: 'NOT_ENTERED' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.invoice.findMany({
        where: { organizationId, branchId, balanceMinor: { lt: 0 } },
        select: {
          id: true,
          invoiceNumber: true,
          balanceMinor: true,
          student: { select: { studentNumber: true } },
        },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryStock.findMany({
        where: { organizationId, branchId, quantityOnHand: { lt: 0 } },
        select: {
          id: true,
          quantityOnHand: true,
          item: { select: { code: true, nameEn: true } },
          warehouse: { select: { nameEn: true } },
        },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.workOrder.count({
        where: { organizationId, branchId, status: 'COMPLETED', actualCompletion: null },
      }),
    ),
  ]);
  const duplicateRows = duplicateEnrollments
    .filter((row) => row._count._all > 1)
    .slice(0, 200)
    .map((row) => ({
      studentId: row.studentId,
      academicYearId: row.academicYearId,
      count: row._count._all,
    }));
  const checks: QualityCheck[] = [
    {
      key: 'students.missingContact',
      titleEn: 'Active students with no phone or email',
      titleAr: 'طلاب نشطون دون هاتف أو بريد إلكتروني',
      severity: 'MEDIUM',
      count: missingContact.length,
      rows: missingContact.map((item) => ({
        recordId: item.id,
        studentNumber: item.studentNumber,
        studentName: item.personProfile.nameEn,
        branch: item.branch.nameEn,
      })),
    },
    {
      key: 'students.noActiveEnrollment',
      titleEn: 'Active students without an active enrollment',
      titleAr: 'طلاب نشطون دون تسجيل نشط',
      severity: 'HIGH',
      count: withoutEnrollment.length,
      rows: withoutEnrollment.map((item) => ({
        recordId: item.id,
        studentNumber: item.studentNumber,
        studentName: item.personProfile.nameEn,
        branch: item.branch.nameEn,
      })),
    },
    {
      key: 'enrollments.duplicateActive',
      titleEn: 'Students with more than one active enrollment in an academic year',
      titleAr: 'طلاب لديهم أكثر من تسجيل نشط في سنة دراسية',
      severity: 'HIGH',
      count: duplicateRows.length,
      rows: duplicateRows,
    },
    {
      key: 'exams.missingMarks',
      titleEn: 'Exam marks not entered',
      titleAr: 'درجات اختبار غير مدخلة',
      severity: 'MEDIUM',
      count: missingMarks,
      rows:
        missingMarks > 0
          ? [
              {
                count: missingMarks,
                note: 'Open the examination module to review the affected marks.',
              },
            ]
          : [],
    },
    {
      key: 'finance.negativeBalance',
      titleEn: 'Invoices with a negative balance',
      titleAr: 'فواتير ذات رصيد سالب',
      severity: 'HIGH',
      count: negativeInvoices.length,
      rows: negativeInvoices.map((item) => ({
        recordId: item.id,
        invoiceNumber: item.invoiceNumber,
        studentNumber: item.student.studentNumber,
        balanceMinor: item.balanceMinor,
      })),
    },
    {
      key: 'inventory.negativeStock',
      titleEn: 'Inventory balances below zero',
      titleAr: 'أرصدة مخزون أقل من صفر',
      severity: 'HIGH',
      count: negativeStock.length,
      rows: negativeStock.map((item) => ({
        recordId: item.id,
        itemCode: item.item.code,
        itemName: item.item.nameEn,
        warehouse: item.warehouse.nameEn,
        quantityOnHand: item.quantityOnHand,
      })),
    },
    {
      key: 'maintenance.completedWithoutDate',
      titleEn: 'Completed work orders without an actual completion date',
      titleAr: 'أوامر عمل مكتملة دون تاريخ إنجاز فعلي',
      severity: 'MEDIUM',
      count: incompleteWorkOrders,
      rows: incompleteWorkOrders > 0 ? [{ count: incompleteWorkOrders }] : [],
    },
  ];
  await recordReportingAudit(prisma, {
    context,
    branchId: scope.branchId,
    action: REPORTING_AUDIT_ACTIONS.dataQualityViewed,
    entityType: 'ReportingDataQuality',
    entityId: 'data-quality',
    details: {
      scope: { branchIds: scope.branchIds },
      checks: checks.map((check) => ({ key: check.key, count: check.count })),
    },
  });
  return {
    generatedAt: new Date().toISOString(),
    scope: { ...scope, from: scope.fromKey, to: scope.toKey },
    checks,
  };
}
