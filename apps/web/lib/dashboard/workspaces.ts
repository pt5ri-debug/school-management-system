import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { SecurityError } from '../security/errors';
import { hasPermission } from '../security/authorization';
import { accessibleBranchIds, requireBranch } from '../reporting/shared';
import { getHrDashboard } from '../hr/settings';
import { getPayrollDashboard } from '../payroll/settings';
import { getLibraryDashboard } from '../library/settings';
import { getTransportationDashboard } from '../transportation/settings';
import { getProcurementDashboard } from '../procurement/settings';
import { getMaintenanceDashboard } from '../facilities/reports';
import { getCommunicationDashboard } from '../communications/reports';
import { getDocumentDashboard } from '../documents/documents';
import { getUserPreferences } from '../settings/preferences';
import { unreadNotificationCount } from '../communications/notifications';
import {
  DASHBOARD_WORKSPACES,
  DASHBOARD_WIDGET_KEYS,
  type DashboardWidgetKey,
  type DashboardWorkspaceDefinition,
  type DashboardWorkspaceKey,
  workspaceByKey,
} from './constants';
import {
  accessibleWidgets,
  getDashboardPreferences,
  widgetHref,
  type DashboardPreferences,
} from './preferences';

export type DashboardUnit = 'count' | 'currency' | 'percent';

export interface DashboardMetric {
  key: string;
  labelEn: string;
  labelAr: string;
  value: number;
  unit: DashboardUnit;
  sensitive?: boolean;
}

export interface DashboardPending {
  key: string;
  labelEn: string;
  labelAr: string;
  count: number;
  href: string;
  severity?: 'normal' | 'warning';
}

export interface WorkspaceSnapshot {
  key: DashboardWorkspaceKey;
  generatedAt: string;
  branchId: string | null;
  branchIds: string[];
  currencyCode: string;
  currencyPrecision: number;
  metrics: DashboardMetric[];
  pending: DashboardPending[];
  notes: string[];
}

export interface MainDashboard {
  generatedAt: string;
  organization: { id: string; nameEn: string; nameAr: string };
  branch: { id: string; nameEn: string; nameAr: string } | null;
  allBranches: boolean;
  unreadNotifications: number;
  landingPage: string | null;
  preferences: DashboardPreferences;
  widgets: Array<{
    key: DashboardWidgetKey;
    href: string;
    titleEn: string;
    titleAr: string;
    descriptionEn: string;
    descriptionAr: string;
    kind: 'owner' | 'system' | 'workspace' | 'self-service';
  }>;
  widgetOptions: Array<{
    key: DashboardWidgetKey;
    labelEn: string;
    labelAr: string;
    kind: 'owner' | 'system' | 'workspace' | 'self-service';
  }>;
  permittedWorkspaceKeys: DashboardWorkspaceKey[];
}

const metric = (
  key: string,
  labelEn: string,
  labelAr: string,
  value: number,
  unit: DashboardUnit = 'count',
  sensitive = false,
): DashboardMetric => ({ key, labelEn, labelAr, value, unit, sensitive });

const pending = (
  key: string,
  labelEn: string,
  labelAr: string,
  count: number,
  href: string,
  severity: DashboardPending['severity'] = 'normal',
): DashboardPending => ({ key, labelEn, labelAr, count, href, severity });

function assertWorkspaceAccess(
  context: AuthContext,
  definition: DashboardWorkspaceDefinition,
): void {
  if (!definition.permissions.some((permission) => hasPermission(context, permission))) {
    throw new SecurityError(403, 'forbidden', 'You cannot access this workspace');
  }
}

async function resolveScope(
  context: AuthContext,
  branchId?: string | null,
): Promise<{ branchId: string | null; branchIds: string[] }> {
  if (branchId) {
    await requireBranch(context, branchId);
    return { branchId, branchIds: [branchId] };
  }
  const branchIds = await accessibleBranchIds(context);
  if (branchIds.length === 0) {
    throw new SecurityError(403, 'no_branch_access', 'No accessible branch is available');
  }
  return { branchId: null, branchIds };
}

async function organizationCurrency(context: AuthContext): Promise<{
  currencyCode: string;
  currencyPrecision: number;
}> {
  const organization = await withSqliteRetry(() =>
    prisma.organization.findUnique({
      where: { id: context.user.organizationId },
      select: { baseCurrencyCode: true, currencyPrecision: true },
    }),
  );
  return {
    currencyCode: organization?.baseCurrencyCode ?? 'USD',
    currencyPrecision: organization?.currencyPrecision ?? 2,
  };
}

export async function getMainDashboard(context: AuthContext): Promise<MainDashboard> {
  const defaultBranchId =
    context.user.defaultBranchId &&
    (context.allBranches || context.branchIds.has(context.user.defaultBranchId))
      ? context.user.defaultBranchId
      : null;
  const [organization, branch, preferences, unread, userPreferences] = await Promise.all([
    withSqliteRetry(() =>
      prisma.organization.findUnique({
        where: { id: context.user.organizationId },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
    defaultBranchId
      ? withSqliteRetry(() =>
          prisma.branch.findFirst({
            where: {
              id: defaultBranchId,
              organizationId: context.user.organizationId,
            },
            select: { id: true, nameEn: true, nameAr: true },
          }),
        )
      : Promise.resolve(null),
    getDashboardPreferences(context),
    unreadNotificationCount(context),
    getUserPreferences(context),
  ]);
  if (!organization)
    throw new SecurityError(404, 'organization_not_found', 'Organization not found');
  const permitted = accessibleWidgets(context);
  const enabled =
    preferences.widgets.length > 0
      ? preferences.widgets.filter((key) => permitted.includes(key))
      : permitted;
  const order = preferences.order.length > 0 ? preferences.order : DASHBOARD_WIDGET_KEYS;
  const ordered = [...enabled].sort((left, right) => {
    const leftIndex = order.indexOf(left);
    const rightIndex = order.indexOf(right);
    return (leftIndex === -1 ? 9999 : leftIndex) - (rightIndex === -1 ? 9999 : rightIndex);
  });
  const widgets: MainDashboard['widgets'] = ordered.flatMap((key): MainDashboard['widgets'] => {
    if (key === 'owner') {
      return [
        {
          key,
          href: widgetHref(key),
          titleEn: 'School group owner portal',
          titleAr: 'بوابة مالك مجموعة المدارس',
          descriptionEn: 'Group-level performance, finance, staffing, quality, and follow-up.',
          descriptionAr: 'الأداء المالي والتشغيلي للمجموعة والتوظيف والجودة والمتابعة.',
          kind: 'owner' as const,
        },
      ];
    }
    if (key === 'system') {
      return [
        {
          key,
          href: widgetHref(key),
          titleEn: 'System administration',
          titleAr: 'إدارة النظام',
          descriptionEn: 'Users, access, system settings, health, backups, and audit.',
          descriptionAr: 'المستخدمون والوصول والإعدادات والصحة والنسخ والتدقيق.',
          kind: 'system' as const,
        },
      ];
    }
    if (key === 'self-service') {
      return [
        {
          key,
          href: widgetHref(key),
          titleEn: 'My workspace',
          titleAr: 'مساحتي',
          descriptionEn: 'My employment information, payslips, notifications, and account.',
          descriptionAr: 'بياناتي الوظيفية وقسائم راتبي وإشعاراتي وحسابي.',
          kind: 'self-service' as const,
        },
      ];
    }
    const workspace = workspaceByKey(key);
    return workspace
      ? [
          {
            key,
            href: workspace.href,
            titleEn: workspace.nameEn,
            titleAr: workspace.nameAr,
            descriptionEn: workspace.descriptionEn,
            descriptionAr: workspace.descriptionAr,
            kind: 'workspace' as const,
          },
        ]
      : [];
  });
  return {
    generatedAt: new Date().toISOString(),
    organization,
    branch,
    allBranches: context.allBranches,
    unreadNotifications: unread,
    landingPage: userPreferences.landingPage,
    preferences,
    widgets,
    widgetOptions: permitted.flatMap((key): MainDashboard['widgetOptions'] => {
      if (key === 'owner') {
        return [
          {
            key,
            labelEn: 'School group owner portal',
            labelAr: 'بوابة مالك مجموعة المدارس',
            kind: 'owner' as const,
          },
        ];
      }
      if (key === 'system') {
        return [
          {
            key,
            labelEn: 'System administration',
            labelAr: 'إدارة النظام',
            kind: 'system' as const,
          },
        ];
      }
      if (key === 'self-service') {
        return [
          {
            key,
            labelEn: 'My workspace',
            labelAr: 'مساحتي',
            kind: 'self-service' as const,
          },
        ];
      }
      const workspace = workspaceByKey(key);
      return workspace
        ? [
            {
              key,
              labelEn: workspace.nameEn,
              labelAr: workspace.nameAr,
              kind: 'workspace' as const,
            },
          ]
        : [];
    }),
    permittedWorkspaceKeys: DASHBOARD_WORKSPACES.filter((workspace) =>
      permitted.includes(workspace.key),
    ).map((workspace) => workspace.key),
  };
}

export async function getWorkspaceSnapshot(
  context: AuthContext,
  key: string,
  requestedBranchId?: string | null,
): Promise<WorkspaceSnapshot> {
  const definition = workspaceByKey(key);
  if (!definition) throw new SecurityError(404, 'workspace_not_found', 'Workspace not found');
  assertWorkspaceAccess(context, definition);
  const preferences = await getDashboardPreferences(context);
  const branchId =
    requestedBranchId ??
    (preferences.defaultBranchId &&
    (context.allBranches || context.branchIds.has(preferences.defaultBranchId))
      ? preferences.defaultBranchId
      : null);
  const scope = await resolveScope(context, branchId);
  const currency = await organizationCurrency(context);
  const base = { organizationId: context.user.organizationId, branchId: { in: scope.branchIds } };
  const metrics: DashboardMetric[] = [];
  const pendingItems: DashboardPending[] = [];
  const notes: string[] = [];

  switch (definition.key) {
    case 'student-affairs': {
      const [students, admissions, requests, transfers, withdrawals, documents] = await Promise.all(
        [
          withSqliteRetry(() => prisma.student.count({ where: { ...base, status: 'ACTIVE' } })),
          withSqliteRetry(() =>
            prisma.admissionApplication.count({
              where: { ...base, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
            }),
          ),
          withSqliteRetry(() =>
            prisma.studentAffairsRequest.count({
              where: {
                ...base,
                status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'IN_PROGRESS'] },
              },
            }),
          ),
          withSqliteRetry(() =>
            prisma.studentTransfer.count({
              where: { ...base, status: { in: ['SUBMITTED', 'APPROVED'] } },
            }),
          ),
          withSqliteRetry(() =>
            prisma.studentWithdrawal.count({
              where: { ...base, status: { in: ['SUBMITTED', 'APPROVED'] } },
            }),
          ),
          withSqliteRetry(() =>
            prisma.officialDocument.count({
              where: { ...base, status: 'ISSUED' },
            }),
          ),
        ],
      );
      metrics.push(
        metric('students.active', 'Active students', 'الطلاب النشطون', students),
        metric(
          'admissions.pending',
          'Admissions awaiting review',
          'قبول بانتظار المراجعة',
          admissions,
        ),
        metric('requests.open', 'Open student requests', 'طلبات طلاب مفتوحة', requests),
        metric('documents.issued', 'Issued official documents', 'مستندات رسمية صادرة', documents),
      );
      pendingItems.push(
        pending(
          'admissions.pending',
          'Admissions awaiting review',
          'قبول بانتظار المراجعة',
          admissions,
          '/admin/admissions',
          admissions > 0 ? 'warning' : 'normal',
        ),
        pending(
          'requests.open',
          'Open student requests',
          'طلبات طلاب مفتوحة',
          requests,
          '/admin/student-affairs/requests',
        ),
        pending(
          'transfers.pending',
          'Transfers awaiting completion',
          'انتقالات بانتظار الإكمال',
          transfers,
          '/admin/student-affairs/transfers',
        ),
        pending(
          'withdrawals.pending',
          'Withdrawals awaiting completion',
          'انسحاب بانتظار الإكمال',
          withdrawals,
          '/admin/student-affairs/withdrawals',
        ),
      );
      break;
    }
    case 'academic': {
      const [enrollments, sections, exams, registers, batches, attendanceToday] = await Promise.all(
        [
          withSqliteRetry(() =>
            prisma.studentEnrollment.count({ where: { ...base, status: 'ACTIVE' } }),
          ),
          withSqliteRetry(() => prisma.section.count({ where: { ...base, status: 'ACTIVE' } })),
          withSqliteRetry(() =>
            prisma.exam.count({ where: { ...base, status: { notIn: ['CLOSED', 'CANCELLED'] } } }),
          ),
          withSqliteRetry(() =>
            prisma.examMarkRegister.count({
              where: { ...base, status: { in: ['DRAFT', 'SUBMITTED', 'RETURNED'] } },
            }),
          ),
          withSqliteRetry(() =>
            prisma.resultBatch.count({
              where: { ...base, status: { in: ['DRAFT', 'CALCULATED', 'APPROVED'] } },
            }),
          ),
          withSqliteRetry(() =>
            prisma.attendanceRegister.count({
              where: {
                ...base,
                attendanceDate: {
                  gte: new Date(new Date().toISOString().slice(0, 10)),
                  lt: new Date(Date.now() + 86_400_000),
                },
              },
            }),
          ),
        ],
      );
      metrics.push(
        metric('enrollments.active', 'Active enrollments', 'تسجيلات نشطة', enrollments),
        metric('sections.active', 'Active sections', 'شعب نشطة', sections),
        metric('exams.open', 'Open examinations', 'اختبارات مفتوحة', exams),
        metric(
          'attendance.today',
          'Attendance registers today',
          'سجلات حضور اليوم',
          attendanceToday,
        ),
      );
      pendingItems.push(
        pending(
          'marks.pending',
          'Mark registers awaiting approval',
          'سجلات درجات بانتظار الاعتماد',
          registers,
          '/admin/exams/marks-registers',
          registers > 0 ? 'warning' : 'normal',
        ),
        pending(
          'results.pending',
          'Result batches not published',
          'دفعات نتائج غير منشورة',
          batches,
          '/admin/exams/results',
        ),
      );
      notes.push(
        'Attendance is daily only. Period attendance remains unavailable without an approved timetable model.',
      );
      break;
    }
    case 'hr': {
      const dashboard = await getHrDashboard(context, scope.branchId ?? undefined);
      metrics.push(
        metric('employees.active', 'Active employees', 'الموظفون النشطون', dashboard.employees),
        metric('departments.active', 'Active departments', 'أقسام نشطة', dashboard.departments),
        metric(
          'contracts.expiring',
          'Contracts expiring in 30 days',
          'عقود تنتهي خلال 30 يوماً',
          dashboard.expiringContracts,
          'count',
          true,
        ),
        metric(
          'training.upcoming',
          'Upcoming or active training',
          'تدريب قادم أو جارٍ',
          dashboard.upcomingTraining,
        ),
      );
      pendingItems.push(
        pending(
          'leave.pending',
          'Leave requests awaiting action',
          'طلبات إجازة بانتظار إجراء',
          dashboard.pendingLeaves,
          '/admin/hr/leaves',
          dashboard.pendingLeaves > 0 ? 'warning' : 'normal',
        ),
        pending(
          'attendance.corrections',
          'Attendance corrections awaiting review',
          'تصحيحات حضور بانتظار المراجعة',
          dashboard.pendingCorrections,
          '/admin/hr/attendance/corrections',
        ),
        pending(
          'requests.pending',
          'Employee requests awaiting action',
          'طلبات موظفين بانتظار إجراء',
          dashboard.pendingRequests,
          '/admin/hr/requests',
        ),
        pending(
          'evaluations.open',
          'Open performance evaluations',
          'تقييمات أداء مفتوحة',
          dashboard.openEvaluations,
          '/admin/hr/evaluations',
        ),
      );
      notes.push('Confidential employee fields are not included in this summary.');
      break;
    }
    case 'payroll': {
      const dashboard = await getPayrollDashboard(context, scope.branchId ?? undefined);
      metrics.push(
        metric(
          'salaries.active',
          'Active salary records',
          'سجلات رواتب نشطة',
          dashboard.activeSalaryCount,
          'count',
          true,
        ),
        metric(
          'periods.total',
          'Payroll periods',
          'فترات رواتب',
          dashboard.periods.length,
          'count',
          true,
        ),
        metric(
          'adjustments.pending',
          'Pending adjustments',
          'تعديلات معلقة',
          dashboard.pendingAdjustmentCount,
          'count',
          true,
        ),
        metric(
          'payments.initiated',
          'Payment batches initiated',
          'دفعات دفع قيد التنفيذ',
          dashboard.initiatedPaymentBatchCount,
          'count',
          true,
        ),
      );
      if (dashboard.latest) {
        metrics.push(
          metric(
            'latest.net',
            'Latest period net pay',
            'صافي آخر فترة',
            dashboard.latest.baseNetMinor,
            'currency',
            true,
          ),
        );
      }
      pendingItems.push(
        pending(
          'adjustments.pending',
          'Payroll adjustments awaiting action',
          'تعديلات رواتب بانتظار إجراء',
          dashboard.pendingAdjustmentCount,
          '/admin/payroll',
        ),
        pending(
          'payments.initiated',
          'Payment batches awaiting completion',
          'دفعات دفع بانتظار الإكمال',
          dashboard.initiatedPaymentBatchCount,
          '/admin/payroll',
        ),
      );
      notes.push(
        'Payroll is preparation only. Payment confirmation remains in the approved payroll workflow.',
      );
      break;
    }
    case 'finance': {
      const [outstanding, collected, refundsPending, cashierOpen, overdue] = await Promise.all([
        withSqliteRetry(() =>
          prisma.invoice.aggregate({
            where: {
              ...base,
              status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
              balanceMinor: { gt: 0 },
            },
            _sum: { balanceMinor: true },
          }),
        ),
        withSqliteRetry(() =>
          prisma.payment.aggregate({
            where: { ...base, status: 'CONFIRMED' },
            _sum: { baseAmountMinor: true },
          }),
        ),
        withSqliteRetry(() =>
          prisma.refund.count({ where: { ...base, status: { in: ['REQUESTED', 'APPROVED'] } } }),
        ),
        withSqliteRetry(() => prisma.cashierSession.count({ where: { ...base, status: 'OPEN' } })),
        withSqliteRetry(() =>
          prisma.invoice.count({
            where: {
              ...base,
              status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
              balanceMinor: { gt: 0 },
              dueDate: { lt: new Date() },
            },
          }),
        ),
      ]);
      metrics.push(
        metric(
          'invoices.outstanding',
          'Outstanding receivables',
          'مستحقات قائمة',
          outstanding._sum.balanceMinor ?? 0,
          'currency',
          true,
        ),
        metric(
          'payments.collected',
          'Confirmed payments',
          'مدفوعات مؤكدة',
          collected._sum.baseAmountMinor ?? 0,
          'currency',
          true,
        ),
        metric(
          'refunds.pending',
          'Refunds awaiting action',
          'مستردات بانتظار إجراء',
          refundsPending,
        ),
        metric('cashier.open', 'Open cashier sessions', 'جلسات صندوق مفتوحة', cashierOpen),
      );
      pendingItems.push(
        pending(
          'invoices.overdue',
          'Overdue invoices',
          'فواتير متأخرة',
          overdue,
          '/admin/finance/invoices',
          overdue > 0 ? 'warning' : 'normal',
        ),
        pending(
          'refunds.pending',
          'Refunds awaiting action',
          'مستردات بانتظار إجراء',
          refundsPending,
          '/admin/finance/refunds',
        ),
        pending(
          'cashier.open',
          'Cashier sessions awaiting closure',
          'جلسات صندوق بانتظار الإغلاق',
          cashierOpen,
          '/admin/finance/cashier',
        ),
      );
      notes.push(
        'Amounts are shown in the organization base currency. This is not a profit statement.',
      );
      break;
    }
    case 'library': {
      const dashboard = await getLibraryDashboard(context, scope.branchId ?? undefined);
      metrics.push(
        metric('titles', 'Catalog titles', 'عناوين الفهرس', dashboard.titles),
        metric('loans.active', 'Active loans', 'إعارات نشطة', dashboard.activeLoans),
        metric(
          'loans.overdue',
          'Overdue loans',
          'إعارات متأخرة',
          dashboard.overdueLoans,
          'count',
          false,
        ),
        metric(
          'reservations.waiting',
          'Waiting reservations',
          'حجوزات منتظرة',
          dashboard.reservations,
        ),
      );
      pendingItems.push(
        pending(
          'loans.overdue',
          'Overdue library loans',
          'إعارات مكتبة متأخرة',
          dashboard.overdueLoans,
          '/admin/library/overdue',
          dashboard.overdueLoans > 0 ? 'warning' : 'normal',
        ),
        pending(
          'incidents.open',
          'Open library incidents',
          'حوادث مكتبة مفتوحة',
          dashboard.openIncidents,
          '/admin/library/incidents',
        ),
        pending(
          'charges.pending',
          'Library charges awaiting approval',
          'رسوم مكتبة بانتظار الموافقة',
          dashboard.charges,
          '/admin/library/incidents',
        ),
      );
      break;
    }
    case 'transportation': {
      const dashboard = await getTransportationDashboard(context, scope.branchId ?? undefined);
      metrics.push(
        metric('routes.active', 'Active routes', 'مسارات نشطة', dashboard.activeRoutes),
        metric(
          'subscriptions.active',
          'Active subscriptions',
          'اشتراكات نشطة',
          dashboard.activeSubscriptions,
        ),
        metric('trips.today', 'Trips today', 'رحلات اليوم', dashboard.todaysTrips),
        metric(
          'vehicles.total',
          'Registered vehicles',
          'مركبات مسجلة',
          Object.values(dashboard.vehicles).reduce((sum, count) => sum + count, 0),
        ),
      );
      pendingItems.push(
        pending(
          'trips.unresolved',
          'Trips not completed',
          'رحلات غير مكتملة',
          dashboard.unresolvedTrips,
          '/admin/transportation',
          dashboard.unresolvedTrips > 0 ? 'warning' : 'normal',
        ),
        pending(
          'incidents.open',
          'Open transport incidents',
          'حوادث نقل مفتوحة',
          dashboard.openIncidents,
          '/admin/transportation',
        ),
        pending(
          'charges.pending',
          'Transport charges awaiting approval',
          'رسوم نقل بانتظار الموافقة',
          dashboard.pendingCharges,
          '/admin/transportation',
        ),
      );
      break;
    }
    case 'procurement': {
      if (!hasPermission(context, 'procurement.dashboard.view')) {
        notes.push(
          'The procurement dashboard permission is required for full procurement indicators.',
        );
        const lowStock = await withSqliteRetry(() =>
          prisma.inventoryStock.findMany({
            where: base,
            include: { item: { select: { reorderLevel: true } } },
            take: 5000,
          }),
        );
        metrics.push(
          metric(
            'stock.low',
            'Items at or below reorder level',
            'أصناف عند حد إعادة الطلب',
            lowStock.filter((row) => row.quantityOnHand <= row.item.reorderLevel).length,
          ),
          metric(
            'stock.value',
            'Inventory value',
            'قيمة المخزون',
            lowStock.reduce((sum, row) => sum + row.totalValueMinor, 0),
            'currency',
            true,
          ),
        );
      } else {
        const dashboard = await getProcurementDashboard(context, scope.branchId ?? undefined);
        metrics.push(
          metric('suppliers.active', 'Active suppliers', 'موردون نشطون', dashboard.suppliers),
          metric('warehouses.active', 'Active warehouses', 'مستودعات نشطة', dashboard.warehouses),
          metric(
            'stock.low',
            'Items at or below reorder level',
            'أصناف عند حد إعادة الطلب',
            dashboard.lowStock,
          ),
          metric(
            'stock.value',
            'Inventory value',
            'قيمة المخزون',
            dashboard.stockValueMinor,
            'currency',
            true,
          ),
        );
        pendingItems.push(
          pending(
            'requisitions.pending',
            'Requisitions awaiting review',
            'طلبات شراء بانتظار المراجعة',
            dashboard.pendingRequisitions,
            '/admin/procurement/requisitions',
            dashboard.pendingRequisitions > 0 ? 'warning' : 'normal',
          ),
          pending(
            'purchaseOrders.open',
            'Open purchase orders',
            'أوامر شراء مفتوحة',
            dashboard.openPurchaseOrders,
            '/admin/procurement/purchase-orders',
          ),
          pending(
            'receipts.draft',
            'Draft goods receipts',
            'إيصالات استلام مسودة',
            dashboard.draftReceipts,
            '/admin/procurement/receipts',
          ),
          pending(
            'issues.open',
            'Open stock issues',
            'صرف مخزون مفتوح',
            dashboard.openIssues,
            '/admin/procurement/issues',
          ),
        );
      }
      break;
    }
    case 'assets': {
      const [assets, assigned, maintenance, disposals] = await Promise.all([
        withSqliteRetry(() =>
          prisma.fixedAsset.count({
            where: { ...base, operationalStatus: { notIn: ['DISPOSED', 'RETIRED'] } },
          }),
        ),
        withSqliteRetry(() => prisma.fixedAssetAssignment.count({ where: { ...base } })),
        withSqliteRetry(() =>
          prisma.fixedAssetMaintenance.count({
            where: { ...base, status: { in: ['REQUESTED', 'IN_PROGRESS'] } },
          }),
        ),
        withSqliteRetry(() =>
          prisma.fixedAssetDisposal.count({ where: { ...base, status: 'PENDING' } }),
        ),
      ]);
      metrics.push(
        metric('assets.total', 'Registered fixed assets', 'أصول ثابتة مسجلة', assets),
        metric('assets.assigned', 'Active asset assignments', 'تكليفات أصول نشطة', assigned),
        metric('assets.maintenance', 'Assets under maintenance', 'أصول تحت الصيانة', maintenance),
        metric(
          'assets.disposals',
          'Disposals awaiting approval',
          'تخلص بانتظار الموافقة',
          disposals,
        ),
      );
      pendingItems.push(
        pending(
          'assets.maintenance',
          'Asset maintenance requests',
          'طلبات صيانة أصول',
          maintenance,
          '/admin/procurement/assets',
        ),
        pending(
          'assets.disposals',
          'Asset disposals awaiting approval',
          'تخلص من أصول بانتظار الموافقة',
          disposals,
          '/admin/procurement/assets',
        ),
      );
      notes.push(
        'Asset values are not shown in this summary; use the fixed-asset register for controlled reporting.',
      );
      break;
    }
    case 'facilities': {
      if (hasPermission(context, 'maintenance.dashboard.view')) {
        const dashboard = await getMaintenanceDashboard(context, scope.branchId ?? undefined);
        metrics.push(
          metric(
            'requests.open',
            'Open maintenance requests',
            'طلبات صيانة مفتوحة',
            dashboard.counters.openRequests,
          ),
          metric(
            'workOrders.inProgress',
            'Work orders in progress',
            'أوامر عمل قيد التنفيذ',
            dashboard.counters.inProgressWorkOrders,
          ),
          metric(
            'workOrders.overdue',
            'Overdue work orders',
            'أوامر عمل متأخرة',
            dashboard.counters.overdueWorkOrders,
          ),
          metric(
            'preventive.due',
            'Preventive plans due',
            'خطط وقائية مستحقة',
            dashboard.counters.preventiveDue,
          ),
        );
        pendingItems.push(
          pending(
            'requests.emergency',
            'Emergency maintenance requests',
            'طلبات صيانة طارئة',
            dashboard.counters.emergencyRequests,
            '/admin/facilities',
            dashboard.counters.emergencyRequests > 0 ? 'warning' : 'normal',
          ),
          pending(
            'workOrders.overdue',
            'Overdue work orders',
            'أوامر عمل متأخرة',
            dashboard.counters.overdueWorkOrders,
            '/admin/facilities',
          ),
          pending(
            'verification.pending',
            'Work orders awaiting verification',
            'أوامر عمل بانتظار التحقق',
            dashboard.counters.pendingVerification,
            '/admin/facilities',
          ),
          pending(
            'restrictions.active',
            'Active facility restrictions',
            'قيود مرافق نشطة',
            dashboard.counters.activeRestrictions,
            '/admin/facilities',
          ),
        );
      } else {
        const facilities = await withSqliteRetry(() =>
          prisma.facility.count({ where: { ...base, status: 'AVAILABLE' } }),
        );
        metrics.push(
          metric('facilities.available', 'Available facilities', 'مرافق متاحة', facilities),
        );
        notes.push('Maintenance dashboard permission is required for work-order indicators.');
      }
      break;
    }
    case 'communications': {
      if (hasPermission(context, 'communications.dashboard.view')) {
        const dashboard = await getCommunicationDashboard(context, scope.branchId ?? undefined);
        metrics.push(
          metric(
            'announcements.published',
            'Published announcements',
            'إعلانات منشورة',
            dashboard.announcements.published,
          ),
          metric(
            'announcements.scheduled',
            'Scheduled announcements',
            'إعلانات مجدولة',
            dashboard.announcements.scheduled,
          ),
          metric(
            'requests.pending',
            'Open communication requests',
            'طلبات تواصل مفتوحة',
            dashboard.pendingRequests,
          ),
          metric(
            'notifications.unread',
            'My unread notifications',
            'إشعاراتي غير المقروءة',
            dashboard.unreadNotifications,
          ),
        );
        pendingItems.push(
          pending(
            'requests.pending',
            'Communication requests awaiting action',
            'طلبات تواصل بانتظار إجراء',
            dashboard.pendingRequests,
            '/admin/communications',
          ),
          pending(
            'announcements.draft',
            'Draft announcements',
            'إعلانات مسودة',
            dashboard.announcements.draft,
            '/admin/communications',
          ),
        );
      } else {
        const requests = await withSqliteRetry(() =>
          prisma.communicationRequest.count({
            where: { ...base, status: { notIn: ['CLOSED', 'CANCELLED', 'RESOLVED'] } },
          }),
        );
        metrics.push(
          metric('requests.pending', 'Open communication requests', 'طلبات تواصل مفتوحة', requests),
        );
      }
      break;
    }
    case 'reporting': {
      const [saved, schedules, runs, failed, quality] = await Promise.all([
        withSqliteRetry(() =>
          prisma.reportingSavedReport.count({
            where: { organizationId: context.user.organizationId, isActive: true },
          }),
        ),
        withSqliteRetry(() =>
          prisma.reportingSchedule.count({
            where: { organizationId: context.user.organizationId, isActive: true },
          }),
        ),
        withSqliteRetry(() =>
          prisma.reportingRun.count({ where: { organizationId: context.user.organizationId } }),
        ),
        withSqliteRetry(() =>
          prisma.reportingRun.count({
            where: { organizationId: context.user.organizationId, status: 'FAILED' },
          }),
        ),
        withSqliteRetry(() =>
          prisma.reportingSavedReport.count({
            where: { organizationId: context.user.organizationId, category: 'HR', isActive: true },
          }),
        ),
      ]);
      metrics.push(
        metric('reports.saved', 'Saved reports', 'تقارير محفوظة', saved),
        metric('schedules.active', 'Active schedules', 'جداول نشطة', schedules),
        metric('runs.total', 'Report runs', 'عمليات تقارير', runs),
        metric('reports.hr', 'HR reports configured', 'تقارير موارد بشرية مهيأة', quality),
      );
      pendingItems.push(
        pending(
          'runs.failed',
          'Failed report runs',
          'عمليات تقارير فاشلة',
          failed,
          '/admin/reporting/runs',
          failed > 0 ? 'warning' : 'normal',
        ),
      );
      notes.push('Reporting is read-only and never changes source records.');
      break;
    }
    case 'documents': {
      if (hasPermission(context, 'documents.dashboard.view')) {
        const dashboard = await getDocumentDashboard(context);
        metrics.push(
          metric('documents.total', 'Accessible documents', 'مستندات متاحة', dashboard.total),
          metric(
            'documents.pending',
            'Documents awaiting approval',
            'مستندات بانتظار الموافقة',
            dashboard.pendingApprovals,
          ),
          metric(
            'documents.expiring',
            'Documents expiring in 30 days',
            'مستندات تنتهي خلال 30 يوماً',
            dashboard.expiring.length,
          ),
          metric(
            'documents.categories',
            'Categories in use',
            'فئات مستخدمة',
            dashboard.byCategory.length,
          ),
        );
        pendingItems.push(
          pending(
            'documents.pending',
            'Documents awaiting approval',
            'مستندات بانتظار الموافقة',
            dashboard.pendingApprovals,
            '/admin/documents',
            dashboard.pendingApprovals > 0 ? 'warning' : 'normal',
          ),
          pending(
            'documents.expiring',
            'Documents expiring soon',
            'مستندات تنتهي قريباً',
            dashboard.expiring.length,
            '/admin/documents/retention',
          ),
        );
      } else {
        const count = await withSqliteRetry(() =>
          prisma.document.count({ where: { ...base, isArchived: false } }),
        );
        metrics.push(metric('documents.total', 'Accessible documents', 'مستندات متاحة', count));
      }
      notes.push(
        'Document access is limited by organization, branch, confidentiality, and association rules.',
      );
      break;
    }
    case 'general-administration': {
      const [users, activeUsers, roles, branches, locked] = await Promise.all([
        withSqliteRetry(() =>
          prisma.user.count({ where: { organizationId: context.user.organizationId } }),
        ),
        withSqliteRetry(() =>
          prisma.user.count({
            where: { organizationId: context.user.organizationId, isActive: true },
          }),
        ),
        withSqliteRetry(() =>
          prisma.role.count({
            where: { organizationId: context.user.organizationId, isActive: true },
          }),
        ),
        withSqliteRetry(() =>
          prisma.branch.count({
            where: { organizationId: context.user.organizationId, isActive: true },
          }),
        ),
        withSqliteRetry(() =>
          prisma.user.count({
            where: { organizationId: context.user.organizationId, isLocked: true },
          }),
        ),
      ]);
      metrics.push(
        metric('users.total', 'Users', 'المستخدمون', users),
        metric('users.active', 'Active users', 'مستخدمون نشطون', activeUsers),
        metric('roles.active', 'Active roles', 'أدوار نشطة', roles),
        metric('branches.active', 'Active branches', 'فروع نشطة', branches),
      );
      pendingItems.push(
        pending(
          'users.locked',
          'Locked user accounts',
          'حسابات مستخدمين مقفلة',
          locked,
          '/admin/users',
          locked > 0 ? 'warning' : 'normal',
        ),
      );
      notes.push(
        'System administration is permission-based. Role names do not grant access by themselves.',
      );
      break;
    }
  }

  return {
    key: definition.key,
    generatedAt: new Date().toISOString(),
    branchId: scope.branchId,
    branchIds: scope.branchIds,
    ...currency,
    metrics,
    pending: pendingItems,
    notes,
  };
}
