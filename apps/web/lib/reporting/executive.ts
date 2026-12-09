import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { hasPermission } from '../security/authorization';
import { REPORTING_PERMISSIONS, type ReportingCategory } from './constants';
import type { ReportingScope } from './shared';

export interface KpiCard {
  key: string;
  category: ReportingCategory;
  labelEn: string;
  labelAr: string;
  value: number;
  unit: 'count' | 'currency' | 'percent';
  sensitive: boolean;
}

export interface ExecutiveDashboard {
  generatedAt: string;
  scope: Record<string, unknown>;
  baseCurrencyCode: string;
  cards: KpiCard[];
  breakdowns: Record<string, Array<Record<string, string | number>>>;
  notes: string[];
}

async function publishedBatchIds(context: AuthContext, scope: ReportingScope): Promise<string[]> {
  const batches = await withSqliteRetry(() =>
    prisma.resultBatch.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: scope.branchIds },
        status: { in: ['PUBLISHED', 'LOCKED'] },
        publishedAt: { gte: scope.from, lte: scope.to },
        ...(scope.academicYearId ? { academicYearId: scope.academicYearId } : {}),
      },
      select: { id: true },
      take: 500,
    }),
  );
  return batches.map((batch) => batch.id);
}

export async function getExecutiveDashboard(
  context: AuthContext,
  scope: ReportingScope,
  visibleKpis: string[] = [],
  widgetOrder: string[] = [],
): Promise<ExecutiveDashboard> {
  const organizationId = context.user.organizationId;
  const branchWhere = { organizationId, branchId: { in: scope.branchIds } };
  const org = await withSqliteRetry(() =>
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { baseCurrencyCode: true },
    }),
  );
  const baseCurrencyCode = org?.baseCurrencyCode ?? 'USD';
  const cards: KpiCard[] = [];
  const breakdowns: Record<string, Array<Record<string, string | number>>> = {};
  const notes: string[] = [
    'Dashboard values are generated live from source records at the timestamp shown.',
    'Invoice totals are billed amounts, not cash. Collected payments are reported separately.',
    'Payroll approved amounts are not treated as paid until the payroll period is marked PAID.',
  ];

  const [activeStudents, newAdmissions, withdrawals, graduated, byBranch, byStage, byGrade] =
    await Promise.all([
      withSqliteRetry(() => prisma.student.count({ where: { ...branchWhere, status: 'ACTIVE' } })),
      withSqliteRetry(() =>
        prisma.admissionApplication.count({
          where: {
            ...branchWhere,
            applicationDate: { gte: scope.from, lte: scope.to },
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.studentWithdrawal.count({
          where: {
            ...branchWhere,
            status: 'COMPLETED',
            requestedEffectiveDate: { gte: scope.from, lte: scope.to },
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.student.count({ where: { ...branchWhere, status: 'GRADUATED' } }),
      ),
      withSqliteRetry(() =>
        prisma.student.groupBy({
          by: ['branchId'],
          where: { ...branchWhere, status: 'ACTIVE' },
          _count: { _all: true },
        }),
      ),
      withSqliteRetry(() =>
        prisma.studentEnrollment.groupBy({
          by: ['stageId'],
          where: { ...branchWhere, status: 'ACTIVE' },
          _count: { _all: true },
        }),
      ),
      withSqliteRetry(() =>
        prisma.studentEnrollment.groupBy({
          by: ['gradeId'],
          where: { ...branchWhere, status: 'ACTIVE' },
          _count: { _all: true },
        }),
      ),
    ]);
  cards.push(
    {
      key: 'students.active',
      category: 'ACADEMIC',
      labelEn: 'Active students',
      labelAr: 'الطلاب النشطون',
      value: activeStudents,
      unit: 'count',
      sensitive: false,
    },
    {
      key: 'students.admissions',
      category: 'ACADEMIC',
      labelEn: 'New admission applications',
      labelAr: 'طلبات قبول جديدة',
      value: newAdmissions,
      unit: 'count',
      sensitive: false,
    },
    {
      key: 'students.withdrawals',
      category: 'ACADEMIC',
      labelEn: 'Completed withdrawals',
      labelAr: 'حالات انسحاب مكتملة',
      value: withdrawals,
      unit: 'count',
      sensitive: false,
    },
    {
      key: 'students.graduated',
      category: 'ACADEMIC',
      labelEn: 'Graduated students',
      labelAr: 'الطلاب المتخرجون',
      value: graduated,
      unit: 'count',
      sensitive: false,
    },
  );
  const [branches, stages, grades] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId, id: { in: scope.branchIds } },
        select: { id: true, nameEn: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.educationalStage.findMany({
        where: { organizationId },
        select: { id: true, nameEn: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.grade.findMany({ where: { organizationId }, select: { id: true, nameEn: true } }),
    ),
  ]);
  const branchNames = new Map(branches.map((item) => [item.id, item.nameEn]));
  const stageNames = new Map(stages.map((item) => [item.id, item.nameEn]));
  const gradeNames = new Map(grades.map((item) => [item.id, item.nameEn]));
  breakdowns.studentsByBranch = byBranch.map((row) => ({
    group: branchNames.get(row.branchId) ?? row.branchId,
    count: row._count._all,
  }));
  breakdowns.studentsByStage = byStage.map((row) => ({
    group: stageNames.get(row.stageId) ?? row.stageId,
    count: row._count._all,
  }));
  breakdowns.studentsByGrade = byGrade.map((row) => ({
    group: gradeNames.get(row.gradeId) ?? row.gradeId,
    count: row._count._all,
  }));

  if (hasPermission(context, REPORTING_PERMISSIONS.academicView)) {
    const attendance = await withSqliteRetry(() =>
      prisma.attendanceRecord.groupBy({
        by: ['status'],
        where: { ...branchWhere, attendanceDate: { gte: scope.from, lte: scope.to } },
        _count: { _all: true },
      }),
    );
    const counts = new Map(attendance.map((row) => [row.status, row._count._all]));
    const recorded = attendance.reduce((sum, row) => sum + row._count._all, 0);
    const present =
      (counts.get('PRESENT') ?? 0) + (counts.get('LATE') ?? 0) + (counts.get('EARLY_LEAVE') ?? 0);
    const absent = (counts.get('ABSENT') ?? 0) + (counts.get('EXCUSED') ?? 0);
    cards.push(
      {
        key: 'attendance.rate',
        category: 'ATTENDANCE',
        labelEn: 'Recorded attendance rate',
        labelAr: 'نسبة الحضور المسجلة',
        value: recorded > 0 ? Number(((present / recorded) * 100).toFixed(2)) : 0,
        unit: 'percent',
        sensitive: false,
      },
      {
        key: 'attendance.absences',
        category: 'ATTENDANCE',
        labelEn: 'Absence records',
        labelAr: 'سجلات الغياب',
        value: absent,
        unit: 'count',
        sensitive: false,
      },
    );
    breakdowns.attendanceByStatus = attendance.map((row) => ({
      group: row.status,
      count: row._count._all,
    }));
    const batchIds = await publishedBatchIds(context, scope);
    if (batchIds.length > 0) {
      const passRows = await withSqliteRetry(() =>
        prisma.resultBatchStudent.groupBy({
          by: ['isPass'],
          where: { organizationId, batchId: { in: batchIds } },
          _count: { _all: true },
        }),
      );
      const pass = passRows.find((row) => row.isPass === true)?._count._all ?? 0;
      const fail = passRows.find((row) => row.isPass === false)?._count._all ?? 0;
      cards.push(
        {
          key: 'exams.pass',
          category: 'EXAMS',
          labelEn: 'Published passes',
          labelAr: 'ناجحون منشورون',
          value: pass,
          unit: 'count',
          sensitive: false,
        },
        {
          key: 'exams.fail',
          category: 'EXAMS',
          labelEn: 'Published fails',
          labelAr: 'راسبون منشورون',
          value: fail,
          unit: 'count',
          sensitive: false,
        },
        {
          key: 'exams.passRate',
          category: 'EXAMS',
          labelEn: 'Published pass rate',
          labelAr: 'نسبة النجاح المنشورة',
          value: pass + fail > 0 ? Number(((pass / (pass + fail)) * 100).toFixed(2)) : 0,
          unit: 'percent',
          sensitive: false,
        },
      );
    }
  }

  if (hasPermission(context, REPORTING_PERMISSIONS.financeView)) {
    const invoiceWhere = {
      ...branchWhere,
      status: { in: ['ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'] },
    };
    const [invoiced, collected, outstanding, refunds] = await Promise.all([
      withSqliteRetry(() =>
        prisma.invoice.aggregate({ where: invoiceWhere, _sum: { baseTotalMinor: true } }),
      ),
      withSqliteRetry(() =>
        prisma.payment.aggregate({
          where: {
            ...branchWhere,
            status: 'CONFIRMED',
            paymentDate: { gte: scope.from, lte: scope.to },
          },
          _sum: { baseAmountMinor: true },
        }),
      ),
      withSqliteRetry(() =>
        prisma.invoice.aggregate({
          where: {
            ...branchWhere,
            status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
            balanceMinor: { gt: 0 },
          },
          _sum: { balanceMinor: true },
        }),
      ),
      withSqliteRetry(() =>
        prisma.refund.aggregate({
          where: {
            ...branchWhere,
            status: 'EXECUTED',
            executedAt: { gte: scope.from, lte: scope.to },
          },
          _sum: { baseAmountMinor: true },
        }),
      ),
    ]);
    cards.push(
      {
        key: 'finance.invoiced',
        category: 'FINANCE',
        labelEn: 'Invoiced fees',
        labelAr: 'الرسوم المفوترة',
        value: invoiced._sum.baseTotalMinor ?? 0,
        unit: 'currency',
        sensitive: true,
      },
      {
        key: 'finance.collected',
        category: 'FINANCE',
        labelEn: 'Collected payments',
        labelAr: 'المدفوعات المحصلة',
        value: collected._sum.baseAmountMinor ?? 0,
        unit: 'currency',
        sensitive: true,
      },
      {
        key: 'finance.outstanding',
        category: 'FINANCE',
        labelEn: 'Outstanding receivables',
        labelAr: 'المستحقات القائمة',
        value: outstanding._sum.balanceMinor ?? 0,
        unit: 'currency',
        sensitive: true,
      },
      {
        key: 'finance.refunds',
        category: 'FINANCE',
        labelEn: 'Executed refunds',
        labelAr: 'المبالغ المستردة المنفذة',
        value: refunds._sum.baseAmountMinor ?? 0,
        unit: 'currency',
        sensitive: true,
      },
    );
  }

  if (hasPermission(context, REPORTING_PERMISSIONS.hrView)) {
    const [activeEmployees, pendingLeave, expiringContracts, employeeBranches] = await Promise.all([
      withSqliteRetry(() => prisma.hrEmployee.count({ where: { ...branchWhere, isActive: true } })),
      withSqliteRetry(() =>
        prisma.hrLeaveRequest.count({ where: { ...branchWhere, status: 'SUBMITTED' } }),
      ),
      withSqliteRetry(() =>
        prisma.hrContract.count({
          where: {
            ...branchWhere,
            status: 'ACTIVE',
            endDate: { gte: new Date(), lte: new Date(Date.now() + 60 * 86_400_000) },
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.hrEmployee.groupBy({
          by: ['branchId'],
          where: { ...branchWhere, isActive: true },
          _count: { _all: true },
        }),
      ),
    ]);
    cards.push(
      {
        key: 'hr.employees',
        category: 'HR',
        labelEn: 'Active employees',
        labelAr: 'الموظفون النشطون',
        value: activeEmployees,
        unit: 'count',
        sensitive: false,
      },
      {
        key: 'hr.pendingLeave',
        category: 'HR',
        labelEn: 'Pending leave requests',
        labelAr: 'طلبات إجازة معلقة',
        value: pendingLeave,
        unit: 'count',
        sensitive: false,
      },
      {
        key: 'hr.expiringContracts',
        category: 'HR',
        labelEn: 'Contracts expiring in 60 days',
        labelAr: 'عقود تنتهي خلال 60 يوماً',
        value: expiringContracts,
        unit: 'count',
        sensitive: true,
      },
    );
    breakdowns.employeesByBranch = employeeBranches.map((row) => ({
      group: branchNames.get(row.branchId) ?? row.branchId,
      count: row._count._all,
    }));
  }

  if (hasPermission(context, REPORTING_PERMISSIONS.payrollView)) {
    const [approved, paid] = await Promise.all([
      withSqliteRetry(() =>
        prisma.payrollPeriod.aggregate({
          where: {
            ...branchWhere,
            status: { in: ['APPROVED', 'FINALIZED', 'PAYMENT_IN_PROGRESS'] },
          },
          _sum: { baseNetMinor: true },
        }),
      ),
      withSqliteRetry(() =>
        prisma.payrollPeriod.aggregate({
          where: { ...branchWhere, status: 'PAID' },
          _sum: { baseNetMinor: true },
        }),
      ),
    ]);
    cards.push(
      {
        key: 'payroll.approved',
        category: 'PAYROLL',
        labelEn: 'Approved payroll (not paid)',
        labelAr: 'رواتب معتمدة غير مدفوعة',
        value: approved._sum.baseNetMinor ?? 0,
        unit: 'currency',
        sensitive: true,
      },
      {
        key: 'payroll.paid',
        category: 'PAYROLL',
        labelEn: 'Paid payroll',
        labelAr: 'رواتب مدفوعة',
        value: paid._sum.baseNetMinor ?? 0,
        unit: 'currency',
        sensitive: true,
      },
    );
  }

  if (
    hasPermission(context, REPORTING_PERMISSIONS.procurementView) ||
    hasPermission(context, REPORTING_PERMISSIONS.inventoryView) ||
    hasPermission(context, REPORTING_PERMISSIONS.assetsView) ||
    hasPermission(context, REPORTING_PERMISSIONS.maintenanceView) ||
    hasPermission(context, REPORTING_PERMISSIONS.libraryView) ||
    hasPermission(context, REPORTING_PERMISSIONS.transportationView)
  ) {
    const [
      openOrders,
      openWorkOrders,
      overdueWorkOrders,
      lowStockRows,
      assets,
      overdueLoans,
      activeSubscriptions,
    ] = await Promise.all([
      hasPermission(context, REPORTING_PERMISSIONS.procurementView)
        ? withSqliteRetry(() =>
            prisma.purchaseOrder.count({
              where: { ...branchWhere, status: { notIn: ['CANCELLED', 'CLOSED', 'RECEIVED'] } },
            }),
          )
        : Promise.resolve(0),
      hasPermission(context, REPORTING_PERMISSIONS.maintenanceView)
        ? withSqliteRetry(() =>
            prisma.workOrder.count({
              where: { ...branchWhere, status: { notIn: ['CLOSED', 'CANCELLED'] } },
            }),
          )
        : Promise.resolve(0),
      hasPermission(context, REPORTING_PERMISSIONS.maintenanceView)
        ? withSqliteRetry(() =>
            prisma.workOrder.count({
              where: {
                ...branchWhere,
                status: { notIn: ['CLOSED', 'CANCELLED'] },
                targetCompletion: { lt: new Date() },
              },
            }),
          )
        : Promise.resolve(0),
      hasPermission(context, REPORTING_PERMISSIONS.inventoryView)
        ? withSqliteRetry(() =>
            prisma.inventoryStock.findMany({
              where: branchWhere,
              include: { item: true },
              take: 5000,
            }),
          )
        : Promise.resolve([]),
      hasPermission(context, REPORTING_PERMISSIONS.assetsView)
        ? withSqliteRetry(() => prisma.fixedAsset.count({ where: branchWhere }))
        : Promise.resolve(0),
      hasPermission(context, REPORTING_PERMISSIONS.libraryView)
        ? withSqliteRetry(() =>
            prisma.libraryLoan.count({
              where: { ...branchWhere, status: 'ACTIVE', dueAt: { lt: new Date() } },
            }),
          )
        : Promise.resolve(0),
      hasPermission(context, REPORTING_PERMISSIONS.transportationView)
        ? withSqliteRetry(() =>
            prisma.transportationSubscription.count({
              where: { ...branchWhere, status: 'ACTIVE' },
            }),
          )
        : Promise.resolve(0),
    ]);
    const lowStock = lowStockRows.filter(
      (row) => row.quantityOnHand <= row.item.reorderLevel,
    ).length;
    if (hasPermission(context, REPORTING_PERMISSIONS.procurementView))
      cards.push({
        key: 'procurement.openOrders',
        category: 'PROCUREMENT',
        labelEn: 'Open purchase orders',
        labelAr: 'أوامر شراء مفتوحة',
        value: openOrders,
        unit: 'count',
        sensitive: false,
      });
    if (hasPermission(context, REPORTING_PERMISSIONS.maintenanceView)) {
      cards.push(
        {
          key: 'maintenance.open',
          category: 'MAINTENANCE',
          labelEn: 'Open work orders',
          labelAr: 'أوامر عمل مفتوحة',
          value: openWorkOrders,
          unit: 'count',
          sensitive: false,
        },
        {
          key: 'maintenance.overdue',
          category: 'MAINTENANCE',
          labelEn: 'Overdue work orders',
          labelAr: 'أوامر عمل متأخرة',
          value: overdueWorkOrders,
          unit: 'count',
          sensitive: false,
        },
      );
    }
    if (hasPermission(context, REPORTING_PERMISSIONS.inventoryView))
      cards.push({
        key: 'inventory.lowStock',
        category: 'INVENTORY',
        labelEn: 'Items at or below reorder level',
        labelAr: 'أصناف عند حد إعادة الطلب',
        value: lowStock,
        unit: 'count',
        sensitive: false,
      });
    if (hasPermission(context, REPORTING_PERMISSIONS.assetsView))
      cards.push({
        key: 'assets.total',
        category: 'ASSETS',
        labelEn: 'Registered fixed assets',
        labelAr: 'الأصول الثابتة المسجلة',
        value: assets,
        unit: 'count',
        sensitive: false,
      });
    if (hasPermission(context, REPORTING_PERMISSIONS.libraryView))
      cards.push({
        key: 'library.overdue',
        category: 'LIBRARY',
        labelEn: 'Overdue library loans',
        labelAr: 'إعارات مكتبة متأخرة',
        value: overdueLoans,
        unit: 'count',
        sensitive: false,
      });
    if (hasPermission(context, REPORTING_PERMISSIONS.transportationView))
      cards.push({
        key: 'transport.active',
        category: 'TRANSPORTATION',
        labelEn: 'Active transport subscriptions',
        labelAr: 'اشتراكات نقل نشطة',
        value: activeSubscriptions,
        unit: 'count',
        sensitive: false,
      });
  }

  if (hasPermission(context, REPORTING_PERMISSIONS.communicationsView)) {
    const [published, unread, openRequests] = await Promise.all([
      withSqliteRetry(() =>
        prisma.announcement.count({ where: { ...branchWhere, status: 'PUBLISHED' } }),
      ),
      withSqliteRetry(() =>
        prisma.attendanceNotification.count({ where: { ...branchWhere, status: 'UNREAD' } }),
      ),
      withSqliteRetry(() =>
        prisma.communicationRequest.count({
          where: { ...branchWhere, status: { notIn: ['COMPLETED', 'CANCELLED', 'REJECTED'] } },
        }),
      ),
    ]);
    cards.push(
      {
        key: 'communications.published',
        category: 'COMMUNICATIONS',
        labelEn: 'Published announcements',
        labelAr: 'إعلانات منشورة',
        value: published,
        unit: 'count',
        sensitive: false,
      },
      {
        key: 'communications.unread',
        category: 'COMMUNICATIONS',
        labelEn: 'Unread notifications',
        labelAr: 'إشعارات غير مقروءة',
        value: unread,
        unit: 'count',
        sensitive: false,
      },
      {
        key: 'communications.openRequests',
        category: 'COMMUNICATIONS',
        labelEn: 'Open communication requests',
        labelAr: 'طلبات تواصل مفتوحة',
        value: openRequests,
        unit: 'count',
        sensitive: false,
      },
    );
  }

  let selected = cards;
  if (visibleKpis.length > 0) {
    const allowed = new Set(visibleKpis);
    selected = cards.filter((card) => allowed.has(card.key));
  }
  if (widgetOrder.length > 0) {
    const order = new Map(widgetOrder.map((key, index) => [key, index]));
    selected = [...selected].sort(
      (left, right) => (order.get(left.key) ?? 9999) - (order.get(right.key) ?? 9999),
    );
  }
  return {
    generatedAt: new Date().toISOString(),
    scope: { ...scope, from: scope.fromKey, to: scope.toKey },
    baseCurrencyCode,
    cards: selected,
    breakdowns,
    notes,
  };
}
