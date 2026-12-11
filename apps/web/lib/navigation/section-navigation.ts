import 'server-only';
import { getDictionary, type Locale } from '@sms/i18n';
import type { AuthContext } from '@/lib/security/session';
import { hasAnyPermission, hasPermission } from '@/lib/security/authorization';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
import { PROCUREMENT_PERMISSIONS } from '@/lib/procurement/constants';
import { FACILITIES_PERMISSIONS, MAINTENANCE_PERMISSIONS } from '@/lib/facilities/constants';
import { COMMUNICATIONS_PERMISSIONS } from '@/lib/communications/constants';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { REPORTING_PERMISSIONS } from '@/lib/reporting/constants';
import { DOCUMENT_PERMISSIONS } from '@/lib/documents/constants';
import type {
  SectionNavigationSection,
  SectionNavigationTab,
} from '@/lib/navigation/section-navigation-types';

export type { SectionNavigationSection, SectionNavigationTab };

function buildSections(
  locale: Locale,
  context: AuthContext,
  dictionary: ReturnType<typeof getDictionary>,
): SectionNavigationSection[] {
  const path = (value: string) => `/${locale}${value}`;
  const can = (permission: string) => hasPermission(context, permission);
  const canAny = (permissions: readonly string[]) => hasAnyPermission(context, permissions);
  const tab = (
    href: string,
    label: string,
    allowed: boolean,
    group?: string,
  ): SectionNavigationTab | null => (allowed ? { key: href, href, label, group } : null);
  const tabs = (items: Array<SectionNavigationTab | null>): SectionNavigationTab[] =>
    items.filter((item): item is SectionNavigationTab => item !== null);

  const d = dictionary;
  const g = d.navigation.groups;
  const dashboardLabel = d.dashboard.nav.dashboard;
  const sections: SectionNavigationSection[] = [];

  const affairs = d.admin.studentAffairs;
  const admissions = d.admin.admissions;
  const studentAffairsTabs = tabs([
    tab(path('/admin/student-affairs'), dashboardLabel, can('student-affairs.record.view')),
    tab(
      path('/admin/student-affairs/records'),
      affairs.nav.records,
      can('student-affairs.record.view'),
    ),
    tab(
      path('/admin/student-affairs/requests'),
      affairs.nav.requests,
      can('student-affairs.request.view'),
    ),
    tab(
      path('/admin/student-affairs/transfers'),
      affairs.nav.transfers,
      can('student-affairs.record.view'),
    ),
    tab(
      path('/admin/student-affairs/withdrawals'),
      affairs.nav.withdrawals,
      can('student-affairs.record.view'),
    ),
    tab(
      path('/admin/student-affairs/readmissions'),
      affairs.nav.readmissions,
      can('student-affairs.record.view'),
    ),
    tab(
      path('/admin/student-affairs/certificates'),
      affairs.nav.certificates,
      can('student-affairs.document.issue'),
    ),
    tab(path('/admin/student-affairs/notes'), affairs.nav.notes, can('student-affairs.note.view')),
    tab(
      path('/admin/student-affairs/reports'),
      affairs.nav.reports,
      can('student-affairs.report.view'),
    ),
    tab(path('/admin/students'), admissions.nav.students, can('student.profile.view')),
    tab(path('/admin/admissions'), admissions.nav.applications, can('admission.application.view')),
    tab(
      path('/admin/students/new'),
      admissions.nav.registerStudent,
      can('student.profile.create') && can('enrollment.create') && can('guardian.manage'),
    ),
    tab(path('/admin/guardians'), admissions.nav.guardians, can('guardian.view')),
    tab(path('/admin/enrollments'), admissions.nav.enrollments, can('enrollment.view')),
    tab(
      path('/admin/admission-settings'),
      admissions.nav.settings,
      can('admission.settings.manage'),
    ),
  ]);
  if (studentAffairsTabs.length > 0) {
    sections.push({
      key: 'student-affairs',
      title: affairs.title,
      description: affairs.subtitle,
      prefixes: [
        path('/admin/student-affairs'),
        path('/admin/students'),
        path('/admin/admissions'),
        path('/admin/guardians'),
        path('/admin/enrollments'),
        path('/admin/admission-settings'),
      ],
      workspaceHref: path('/admin/workspaces/student-affairs'),
      tabs: studentAffairsTabs,
    });
  }

  const academic = d.admin.academic;
  const academicTabs = tabs([
    tab(path('/admin/school'), academic.nav.school, can('organization.view')),
    tab(path('/admin/branches'), academic.nav.branches, can('branch.view')),
    tab(path('/admin/academic-years'), academic.nav.years, can('academic.year.view')),
    tab(path('/admin/academic-terms'), academic.nav.terms, can('academic.term.view')),
    tab(path('/admin/educational-stages'), academic.nav.stages, can('academic.stage.view')),
    tab(path('/admin/grades'), academic.nav.grades, can('academic.grade.view')),
    tab(path('/admin/sections'), academic.nav.sections, can('academic.section.view')),
    tab(path('/admin/classrooms'), academic.nav.classrooms, can('academic.classroom.view')),
    tab(path('/admin/academic-calendar'), academic.nav.calendar, can('academic.calendar.view')),
    tab(path('/admin/academic-settings'), academic.nav.settings, can('academic.settings.manage')),
  ]);
  if (academicTabs.length > 0) {
    sections.push({
      key: 'academic',
      title: academic.title,
      description: academic.subtitle,
      prefixes: [
        path('/admin/school'),
        path('/admin/branches'),
        path('/admin/academic-years'),
        path('/admin/academic-terms'),
        path('/admin/educational-stages'),
        path('/admin/grades'),
        path('/admin/sections'),
        path('/admin/classrooms'),
        path('/admin/academic-calendar'),
        path('/admin/academic-settings'),
      ],
      workspaceHref: path('/admin/workspaces/academic'),
      tabs: academicTabs,
    });
  }

  const attendance = d.admin.attendance;
  const canViewAttendance = canAny([
    'attendance.register.view',
    'attendance.report.view',
    'attendance.settings.manage',
    'attendance.excuse.submit',
    'attendance.excuse.review',
    'attendance.excuse.approve',
    'attendance.excuse.reject',
  ]);
  const attendanceTabs = tabs([
    tab(path('/admin/attendance'), dashboardLabel, can('attendance.register.view')),
    tab(
      path('/admin/attendance/registers'),
      attendance.nav.registers,
      can('attendance.register.view'),
    ),
    tab(
      path('/admin/attendance/excuses'),
      attendance.nav.excuses,
      canAny([
        'attendance.excuse.submit',
        'attendance.excuse.review',
        'attendance.excuse.approve',
        'attendance.excuse.reject',
      ]),
    ),
    tab(path('/admin/attendance/reports'), attendance.nav.reports, can('attendance.report.view')),
    tab(
      path('/admin/attendance/settings'),
      attendance.nav.settings,
      can('attendance.settings.manage'),
    ),
    tab(path('/admin/attendance/notifications'), attendance.nav.notifications, canViewAttendance),
  ]);
  if (attendanceTabs.length > 0) {
    sections.push({
      key: 'attendance',
      title: attendance.title,
      description: attendance.subtitle,
      prefixes: [path('/admin/attendance')],
      tabs: attendanceTabs,
    });
  }

  const exams = d.admin.exams;
  const examTabs = tabs([
    tab(path('/admin/exams'), dashboardLabel, can('exam.view')),
    tab(path('/admin/exams/periods'), exams.nav.periods, can('exam.view')),
    tab(path('/admin/exams/categories'), exams.nav.categories, can('exam.view')),
    tab(path('/admin/exams/schedules'), exams.nav.schedules, can('exam.view')),
    tab(path('/admin/exams/marks-registers'), exams.nav.marksEntry, can('exam.view')),
    tab(path('/admin/exams/makeups'), exams.nav.makeups, can('exam.makeup.manage')),
    tab(path('/admin/exams/results'), exams.nav.results, can('exam.result.view')),
    tab(path('/admin/exams/reports'), exams.nav.reports, can('exam.report.view')),
    tab(path('/admin/exams/settings'), exams.nav.settings, can('exam.settings.manage')),
  ]);
  if (examTabs.length > 0) {
    sections.push({
      key: 'exams',
      title: exams.title,
      description: exams.subtitle,
      prefixes: [path('/admin/exams')],
      tabs: examTabs,
    });
  }

  const finance = d.admin.finance;
  const financeTabs = tabs([
    tab(
      path('/admin/finance'),
      dashboardLabel,
      canAny([
        'finance.dashboard.view',
        'finance.invoice.view',
        'finance.payment.view',
        'finance.report.view',
      ]),
    ),
    tab(
      path('/admin/finance/fee-categories'),
      finance.nav.feeCategories,
      can('finance.fee_category.manage'),
    ),
    tab(path('/admin/finance/fee-items'), finance.nav.feeItems, can('finance.fee_item.manage')),
    tab(
      path('/admin/finance/payment-methods'),
      finance.nav.paymentMethods,
      can('finance.payment_method.manage'),
    ),
    tab(
      path('/admin/finance/fee-structures'),
      finance.nav.feeStructures,
      can('finance.fee_structure.manage'),
    ),
    tab(path('/admin/finance/invoices'), finance.nav.invoices, can('finance.invoice.view')),
    tab(path('/admin/finance/payments'), finance.nav.payments, can('finance.payment.view')),
    tab(path('/admin/finance/discounts'), finance.nav.discounts, can('finance.discount.view')),
    tab(path('/admin/finance/refunds'), finance.nav.refunds, can('finance.refund.view')),
    tab(
      path('/admin/finance/adjustments'),
      finance.nav.adjustments,
      can('finance.adjustment.view'),
    ),
    tab(path('/admin/finance/cashier'), finance.nav.cashier, can('finance.cashier.manage')),
    tab(path('/admin/finance/reports'), finance.nav.reports, can('finance.report.view')),
    tab(path('/admin/finance/account'), finance.nav.account, can('finance.account.view')),
    tab(path('/admin/finance/settings'), finance.nav.settings, can('finance.settings.manage')),
  ]);
  if (financeTabs.length > 0) {
    sections.push({
      key: 'finance',
      title: finance.title,
      description: finance.subtitle,
      prefixes: [path('/admin/finance')],
      workspaceHref: path('/admin/workspaces/finance'),
      selfNavigating: true,
      showOnWorkspace: true,
      tabs: financeTabs,
    });
  }

  const hr = d.admin.hr;
  const hrTabs = tabs([
    tab(path('/admin/hr'), dashboardLabel, can(HR_PERMISSIONS.dashboardView), 'overview'),
    tab(
      path('/admin/hr/employees'),
      hr.nav.employees,
      can(HR_PERMISSIONS.employeeView),
      'employees',
    ),
    tab(
      path('/admin/hr/departments'),
      hr.nav.departments,
      can(HR_PERMISSIONS.settingsManage),
      'organization',
    ),
    tab(
      path('/admin/hr/job-titles'),
      hr.nav.jobTitles,
      can(HR_PERMISSIONS.settingsManage),
      'organization',
    ),
    tab(
      path('/admin/hr/assignments'),
      hr.nav.assignments,
      can(HR_PERMISSIONS.assignmentManage),
      'organization',
    ),
    tab(
      path('/admin/hr/contracts'),
      hr.nav.contracts,
      can(HR_PERMISSIONS.employeeView),
      'contracts',
    ),
    tab(
      path('/admin/hr/attendance'),
      hr.nav.attendance,
      can(HR_PERMISSIONS.attendanceView),
      'attendanceLeave',
    ),
    tab(
      path('/admin/hr/attendance/corrections'),
      hr.nav.corrections,
      can(HR_PERMISSIONS.attendanceView),
      'attendanceLeave',
    ),
    tab(path('/admin/hr/leaves'), hr.nav.leaves, can(HR_PERMISSIONS.leaveView), 'attendanceLeave'),
    tab(
      path('/admin/hr/leave-types'),
      hr.nav.leaveTypes,
      can(HR_PERMISSIONS.settingsManage),
      'attendanceLeave',
    ),
    tab(
      path('/admin/hr/performance'),
      hr.nav.performance,
      can(HR_PERMISSIONS.evaluationView),
      'performanceTraining',
    ),
    tab(
      path('/admin/hr/evaluations'),
      hr.nav.evaluations,
      can(HR_PERMISSIONS.evaluationView),
      'performanceTraining',
    ),
    tab(
      path('/admin/hr/training'),
      hr.nav.training,
      can(HR_PERMISSIONS.trainingView),
      'performanceTraining',
    ),
    tab(path('/admin/hr/requests'), hr.nav.requests, can(HR_PERMISSIONS.requestView), 'documents'),
    tab(
      path('/admin/hr/documents'),
      hr.nav.documents,
      can(HR_PERMISSIONS.documentView),
      'documents',
    ),
    tab(path('/admin/hr/reports'), hr.nav.reports, can(HR_PERMISSIONS.reportView), 'reports'),
    tab(
      path('/admin/hr/settings'),
      hr.nav.settings,
      can(HR_PERMISSIONS.settingsManage),
      'settings',
    ),
  ]);
  if (hrTabs.length > 0) {
    sections.push({
      key: 'hr',
      title: hr.title,
      description: hr.subtitle,
      prefixes: [path('/admin/hr')],
      workspaceHref: path('/admin/workspaces/hr'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'employees', label: g.employees },
        { key: 'organization', label: g.organization },
        { key: 'contracts', label: g.contracts },
        { key: 'attendanceLeave', label: g.attendanceLeave },
        { key: 'performanceTraining', label: g.performanceTraining },
        { key: 'documents', label: g.documents },
        { key: 'reports', label: g.reports },
        { key: 'settings', label: g.settings },
      ],
      tabs: hrTabs,
    });
  }

  const payroll = d.admin.payroll;
  const payrollTabs = tabs([
    tab(path('/admin/payroll'), dashboardLabel, can(PAYROLL_PERMISSIONS.dashboardView), 'overview'),
    tab(
      path('/admin/payroll?tab=structures'),
      payroll.nav.structures,
      can(PAYROLL_PERMISSIONS.structureManage),
      'compensation',
    ),
    tab(
      path('/admin/payroll?tab=salaries'),
      payroll.nav.salaries,
      can(PAYROLL_PERMISSIONS.salaryView),
      'compensation',
    ),
    tab(
      path('/admin/payroll?tab=periods'),
      payroll.nav.periods,
      can(PAYROLL_PERMISSIONS.review),
      'processing',
    ),
    tab(
      path('/admin/payroll?tab=adjustments'),
      payroll.nav.adjustments,
      can(PAYROLL_PERMISSIONS.adjustmentManage),
      'processing',
    ),
    tab(
      path('/admin/payroll?tab=payslips'),
      payroll.nav.payslips,
      can(PAYROLL_PERMISSIONS.payslipView),
      'payments',
    ),
    tab(
      path('/admin/payroll?tab=payments'),
      payroll.nav.payments,
      can(PAYROLL_PERMISSIONS.paymentInitiate),
      'payments',
    ),
    tab(
      path('/admin/payroll?tab=reports'),
      payroll.nav.reports,
      can(PAYROLL_PERMISSIONS.reportView),
      'reports',
    ),
    tab(
      path('/admin/payroll?tab=settings'),
      payroll.nav.settings,
      can(PAYROLL_PERMISSIONS.settingsManage),
      'settings',
    ),
  ]);
  if (payrollTabs.length > 0) {
    sections.push({
      key: 'payroll',
      title: payroll.title,
      description: payroll.subtitle,
      prefixes: [path('/admin/payroll')],
      workspaceHref: path('/admin/workspaces/payroll'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'compensation', label: g.compensation },
        { key: 'processing', label: g.processing },
        { key: 'payments', label: g.payments },
        { key: 'reports', label: g.reports },
        { key: 'settings', label: g.settings },
      ],
      tabs: payrollTabs,
    });
  }

  const library = d.admin.library;
  const libraryTabs = tabs([
    tab(path('/admin/library'), dashboardLabel, can(LIBRARY_PERMISSIONS.dashboardView), 'overview'),
    tab(
      path('/admin/library/catalog'),
      library.nav.catalog,
      can(LIBRARY_PERMISSIONS.catalogView),
      'catalog',
    ),
    tab(
      path('/admin/library/copies'),
      library.nav.copies,
      can(LIBRARY_PERMISSIONS.copiesView),
      'catalog',
    ),
    tab(
      path('/admin/library/borrowers'),
      library.nav.borrowers,
      can(LIBRARY_PERMISSIONS.borrowersView),
      'circulation',
    ),
    tab(
      path('/admin/library/loans'),
      library.nav.loans,
      can(LIBRARY_PERMISSIONS.loansView),
      'circulation',
    ),
    tab(
      path('/admin/library/returns'),
      library.nav.returns,
      can(LIBRARY_PERMISSIONS.loansView),
      'circulation',
    ),
    tab(
      path('/admin/library/reservations'),
      library.nav.reservations,
      can(LIBRARY_PERMISSIONS.reservationsView),
      'circulation',
    ),
    tab(
      path('/admin/library/overdue'),
      library.nav.overdue,
      can(LIBRARY_PERMISSIONS.loansView),
      'circulation',
    ),
    tab(
      path('/admin/library/incidents'),
      library.nav.incidents,
      can(LIBRARY_PERMISSIONS.incidentsView),
      'incidents',
    ),
    tab(
      path('/admin/library/inventory'),
      library.nav.inventory,
      can(LIBRARY_PERMISSIONS.copiesView),
      'incidents',
    ),
    tab(
      path('/admin/library/reports'),
      library.nav.reports,
      can(LIBRARY_PERMISSIONS.reportsView),
      'reports',
    ),
    tab(
      path('/admin/library/settings'),
      library.nav.settings,
      can(LIBRARY_PERMISSIONS.settingsManage),
      'settings',
    ),
  ]);
  if (libraryTabs.length > 0) {
    sections.push({
      key: 'library',
      title: library.title,
      description: library.subtitle,
      prefixes: [path('/admin/library')],
      workspaceHref: path('/admin/workspaces/library'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'catalog', label: g.catalog },
        { key: 'circulation', label: g.circulation },
        { key: 'incidents', label: g.incidents },
        { key: 'reports', label: g.reports },
        { key: 'settings', label: g.settings },
      ],
      tabs: libraryTabs,
    });
  }

  const transportation = d.admin.transportation;
  const transportationTabs = tabs([
    tab(
      path('/admin/transportation'),
      dashboardLabel,
      can(TRANSPORTATION_PERMISSIONS.dashboardView),
      'overview',
    ),
    tab(
      path('/admin/transportation?tab=fleet'),
      transportation.nav.fleet,
      canAny([TRANSPORTATION_PERMISSIONS.vehiclesView, TRANSPORTATION_PERMISSIONS.maintenanceView]),
      'fleet',
    ),
    tab(
      path('/admin/transportation?tab=staff'),
      transportation.nav.staff,
      can(TRANSPORTATION_PERMISSIONS.staffView),
      'fleet',
    ),
    tab(
      path('/admin/transportation?tab=routes'),
      transportation.nav.routes,
      can(TRANSPORTATION_PERMISSIONS.routesView),
      'routes',
    ),
    tab(
      path('/admin/transportation?tab=subscriptions'),
      transportation.nav.subscriptions,
      can(TRANSPORTATION_PERMISSIONS.subscriptionsView),
      'routes',
    ),
    tab(
      path('/admin/transportation?tab=trips'),
      transportation.nav.trips,
      can(TRANSPORTATION_PERMISSIONS.tripsView),
      'operations',
    ),
    tab(
      path('/admin/transportation?tab=incidents'),
      transportation.nav.incidents,
      can(TRANSPORTATION_PERMISSIONS.incidentsView),
      'operations',
    ),
    tab(
      path('/admin/transportation?tab=fees'),
      transportation.nav.fees,
      can(TRANSPORTATION_PERMISSIONS.financeManage),
      'finance',
    ),
    tab(
      path('/admin/transportation?tab=reports'),
      transportation.nav.reports,
      can(TRANSPORTATION_PERMISSIONS.reportsView),
      'reports',
    ),
    tab(
      path('/admin/transportation?tab=settings'),
      transportation.nav.settings,
      can(TRANSPORTATION_PERMISSIONS.settingsManage),
      'settings',
    ),
  ]);
  if (transportationTabs.length > 0) {
    sections.push({
      key: 'transportation',
      title: transportation.title,
      description: transportation.subtitle,
      prefixes: [path('/admin/transportation')],
      workspaceHref: path('/admin/workspaces/transportation'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'fleet', label: g.fleet },
        { key: 'routes', label: g.routes },
        { key: 'operations', label: g.operations },
        { key: 'finance', label: g.finance },
        { key: 'reports', label: g.reports },
        { key: 'settings', label: g.settings },
      ],
      tabs: transportationTabs,
    });
  }

  const procurement = d.admin.procurement;
  const procurementTabs = tabs([
    tab(
      path('/admin/procurement'),
      dashboardLabel,
      can(PROCUREMENT_PERMISSIONS.dashboardView),
      'overview',
    ),
    tab(
      path('/admin/procurement/suppliers'),
      procurement.nav.suppliers,
      can(PROCUREMENT_PERMISSIONS.supplierView),
      'suppliers',
    ),
    tab(
      path('/admin/procurement/requisitions'),
      procurement.nav.requisitions,
      can(PROCUREMENT_PERMISSIONS.requisitionView),
      'purchasing',
    ),
    tab(
      path('/admin/procurement/purchase-orders'),
      procurement.nav.purchaseOrders,
      can(PROCUREMENT_PERMISSIONS.purchaseOrderView),
      'purchasing',
    ),
    tab(
      path('/admin/procurement/receipts'),
      procurement.nav.receipts,
      can(PROCUREMENT_PERMISSIONS.receiptView),
      'purchasing',
    ),
    tab(
      path('/admin/procurement/items'),
      procurement.nav.items,
      can(PROCUREMENT_PERMISSIONS.itemView),
      'inventory',
    ),
    tab(
      path('/admin/procurement/warehouses'),
      procurement.nav.warehouses,
      can(PROCUREMENT_PERMISSIONS.warehouseView),
      'inventory',
    ),
    tab(
      path('/admin/procurement/stock'),
      procurement.nav.stock,
      can(PROCUREMENT_PERMISSIONS.stockView),
      'inventory',
    ),
    tab(
      path('/admin/procurement/issues'),
      procurement.nav.issues,
      can(PROCUREMENT_PERMISSIONS.issueView),
      'inventory',
    ),
    tab(
      path('/admin/procurement/transfers'),
      procurement.nav.transfers,
      can(PROCUREMENT_PERMISSIONS.transferView),
      'inventory',
    ),
    tab(
      path('/admin/procurement/adjustments'),
      procurement.nav.adjustments,
      can(PROCUREMENT_PERMISSIONS.adjustmentView),
      'inventory',
    ),
    tab(
      path('/admin/procurement/stock-counts'),
      procurement.nav.stockCounts,
      can(PROCUREMENT_PERMISSIONS.stocktakeView),
      'inventory',
    ),
    tab(
      path('/admin/procurement/assets'),
      procurement.nav.assets,
      can(PROCUREMENT_PERMISSIONS.assetsView),
      'assets',
    ),
    tab(
      path('/admin/procurement/reports'),
      procurement.nav.reports,
      can(PROCUREMENT_PERMISSIONS.reportView),
      'reports',
    ),
    tab(
      path('/admin/procurement/settings'),
      procurement.nav.settings,
      can(PROCUREMENT_PERMISSIONS.settingsManage),
      'settings',
    ),
  ]);
  if (procurementTabs.length > 0) {
    sections.push({
      key: 'procurement',
      title: procurement.title,
      description: procurement.subtitle,
      prefixes: [path('/admin/procurement')],
      workspaceHref: path('/admin/workspaces/procurement'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'suppliers', label: procurement.nav.suppliers },
        { key: 'purchasing', label: g.purchasing },
        { key: 'inventory', label: g.inventory },
        { key: 'assets', label: g.assets },
        { key: 'reports', label: g.reports },
        { key: 'settings', label: g.settings },
      ],
      tabs: procurementTabs,
    });
  }

  const assetTabs = tabs([
    tab(
      path('/admin/procurement/assets'),
      procurement.nav.assets,
      can(PROCUREMENT_PERMISSIONS.assetsView),
    ),
    tab(
      path('/admin/procurement/reports'),
      procurement.nav.reports,
      can(PROCUREMENT_PERMISSIONS.reportView),
    ),
    tab(
      path('/admin/procurement'),
      procurement.nav.overview,
      can(PROCUREMENT_PERMISSIONS.dashboardView),
    ),
  ]);
  if (assetTabs.length > 0) {
    sections.push({
      key: 'assets',
      title: procurement.nav.assets,
      description: procurement.subtitle,
      prefixes: [path('/admin/workspaces/assets')],
      workspaceHref: path('/admin/workspaces/assets'),
      tabs: assetTabs,
    });
  }

  const facilities = d.admin.facilities;
  const facilitiesTabs = tabs([
    tab(
      path('/admin/facilities'),
      dashboardLabel,
      can(FACILITIES_PERMISSIONS.dashboardView),
      'overview',
    ),
    tab(
      path('/admin/facilities/facilities'),
      facilities.tabs.facilities,
      can(FACILITIES_PERMISSIONS.view),
      'facilities',
    ),
    tab(
      path('/admin/facilities/components'),
      facilities.tabs.components,
      can(FACILITIES_PERMISSIONS.view),
      'facilities',
    ),
    tab(
      path('/admin/facilities/availability'),
      facilities.tabs.availability,
      can(FACILITIES_PERMISSIONS.availabilityManage),
      'facilities',
    ),
    tab(
      path('/admin/facilities/requests'),
      facilities.tabs.requests,
      can(MAINTENANCE_PERMISSIONS.requestView),
      'maintenance',
    ),
    tab(
      path('/admin/facilities/work-orders'),
      facilities.tabs.workOrders,
      can(MAINTENANCE_PERMISSIONS.workOrderView),
      'maintenance',
    ),
    tab(
      path('/admin/facilities/preventive'),
      facilities.tabs.preventive,
      can(MAINTENANCE_PERMISSIONS.preventiveManage),
      'maintenance',
    ),
    tab(
      path('/admin/facilities/inspections'),
      facilities.tabs.inspections,
      can(MAINTENANCE_PERMISSIONS.inspectionView),
      'maintenance',
    ),
    tab(
      path('/admin/facilities/teams'),
      facilities.tabs.teams,
      can(MAINTENANCE_PERMISSIONS.teamManage),
      'teams',
    ),
    tab(
      path('/admin/facilities/contractors'),
      facilities.tabs.contractors,
      can(MAINTENANCE_PERMISSIONS.contractorManage),
      'teams',
    ),
    tab(
      path('/admin/facilities/warranties'),
      facilities.tabs.warranties,
      can(MAINTENANCE_PERMISSIONS.contractManage),
      'teams',
    ),
    tab(
      path('/admin/facilities/reports'),
      facilities.tabs.reports,
      can(MAINTENANCE_PERMISSIONS.reportView),
      'reports',
    ),
    tab(
      path('/admin/facilities/settings'),
      facilities.tabs.settings,
      can(MAINTENANCE_PERMISSIONS.settingsManage),
      'settings',
    ),
  ]);
  if (facilitiesTabs.length > 0) {
    sections.push({
      key: 'facilities',
      title: facilities.title,
      description: facilities.subtitle,
      prefixes: [path('/admin/facilities')],
      workspaceHref: path('/admin/workspaces/facilities'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'facilities', label: g.facilities },
        { key: 'maintenance', label: g.maintenance },
        { key: 'teams', label: g.teams },
        { key: 'reports', label: g.reports },
        { key: 'settings', label: g.settings },
      ],
      tabs: facilitiesTabs,
    });
  }

  const communications = d.admin.communications;
  const communicationsTabs = tabs([
    tab(
      path('/admin/communications'),
      dashboardLabel,
      can(COMMUNICATIONS_PERMISSIONS.dashboardView),
      'overview',
    ),
    tab(
      path('/admin/communications/announcements'),
      communications.tabs.announcements,
      can(COMMUNICATIONS_PERMISSIONS.announcementView),
      'content',
    ),
    tab(
      path('/admin/communications/templates'),
      communications.tabs.templates,
      can(COMMUNICATIONS_PERMISSIONS.templateManage),
      'content',
    ),
    tab(
      path('/admin/communications/events'),
      communications.tabs.events,
      can(COMMUNICATIONS_PERMISSIONS.eventManage),
      'content',
    ),
    tab(
      path('/admin/communications/requests'),
      communications.tabs.requests,
      can(COMMUNICATIONS_PERMISSIONS.requestView),
      'requests',
    ),
    tab(
      path('/admin/communications/reports'),
      communications.tabs.reports,
      can(COMMUNICATIONS_PERMISSIONS.reportView),
      'reports',
    ),
    tab(
      path('/admin/communications/settings'),
      communications.tabs.settings,
      can(COMMUNICATIONS_PERMISSIONS.settingsManage),
      'settings',
    ),
    tab(
      path('/admin/communications/audit'),
      communications.tabs.audit,
      can(COMMUNICATIONS_PERMISSIONS.auditView),
      'audit',
    ),
  ]);
  if (communicationsTabs.length > 0) {
    sections.push({
      key: 'communications',
      title: communications.title,
      description: communications.subtitle,
      prefixes: [path('/admin/communications')],
      workspaceHref: path('/admin/workspaces/communications'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'content', label: g.content },
        { key: 'requests', label: g.requests },
        { key: 'reports', label: g.reports },
        { key: 'settings', label: g.settings },
        { key: 'audit', label: g.audit },
      ],
      tabs: communicationsTabs,
    });
  }

  const reporting = d.admin.reporting;
  const reportingCategoryAccess = canAny([
    REPORTING_PERMISSIONS.dashboardView,
    REPORTING_PERMISSIONS.academicView,
    REPORTING_PERMISSIONS.studentAffairsView,
    REPORTING_PERMISSIONS.financeView,
    REPORTING_PERMISSIONS.payrollView,
    REPORTING_PERMISSIONS.hrView,
    REPORTING_PERMISSIONS.procurementView,
    REPORTING_PERMISSIONS.inventoryView,
    REPORTING_PERMISSIONS.assetsView,
    REPORTING_PERMISSIONS.maintenanceView,
    REPORTING_PERMISSIONS.transportationView,
    REPORTING_PERMISSIONS.libraryView,
    REPORTING_PERMISSIONS.communicationsView,
  ]);
  const reportingTabs = tabs([
    tab(
      path('/admin/reporting'),
      reporting.nav.overview,
      can(REPORTING_PERMISSIONS.dashboardView),
      'overview',
    ),
    tab(
      path('/admin/reporting/catalog'),
      reporting.nav.catalog,
      reportingCategoryAccess,
      'reports',
    ),
    tab(
      path('/admin/reporting/custom'),
      reporting.nav.custom,
      can(REPORTING_PERMISSIONS.customCreate),
      'saved',
    ),
    tab(
      path('/admin/reporting/saved'),
      reporting.nav.saved,
      can(REPORTING_PERMISSIONS.definitionsSave),
      'saved',
    ),
    tab(
      path('/admin/reporting/schedules'),
      reporting.nav.schedules,
      can(REPORTING_PERMISSIONS.scheduleManage),
      'schedules',
    ),
    tab(
      path('/admin/reporting/runs'),
      reporting.nav.runs,
      can(REPORTING_PERMISSIONS.scheduleManage) || can(REPORTING_PERMISSIONS.export),
      'schedules',
    ),
    tab(
      path('/admin/reporting/quality'),
      reporting.nav.quality,
      can(REPORTING_PERMISSIONS.dataQualityView),
      'quality',
    ),
    tab(
      path('/admin/reporting/audit'),
      reporting.nav.audit,
      can(REPORTING_PERMISSIONS.auditView),
      'audit',
    ),
  ]);
  if (reportingTabs.length > 0) {
    sections.push({
      key: 'reporting',
      title: reporting.title,
      description: reporting.subtitle,
      prefixes: [path('/admin/reporting')],
      workspaceHref: path('/admin/workspaces/reporting'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'reports', label: g.reports },
        { key: 'saved', label: g.saved },
        { key: 'schedules', label: g.schedules },
        { key: 'quality', label: g.quality },
        { key: 'audit', label: g.audit },
      ],
      tabs: reportingTabs,
    });
  }

  const documents = d.admin.documents;
  const documentsTabs = tabs([
    tab(
      path('/admin/documents'),
      documents.nav.overview,
      can(DOCUMENT_PERMISSIONS.documentView),
      'overview',
    ),
    tab(
      path('/admin/documents/register'),
      documents.nav.register,
      can(DOCUMENT_PERMISSIONS.documentView),
      'repository',
    ),
    tab(
      path('/admin/documents/new'),
      documents.nav.new,
      can(DOCUMENT_PERMISSIONS.documentCreate),
      'repository',
    ),
    tab(
      path('/admin/documents/categories'),
      documents.nav.categories,
      can(DOCUMENT_PERMISSIONS.categoryView),
      'configuration',
    ),
    tab(
      path('/admin/documents/settings'),
      documents.nav.settings,
      can(DOCUMENT_PERMISSIONS.settingsManage),
      'configuration',
    ),
    tab(
      path('/admin/documents/retention'),
      documents.nav.retention,
      can(DOCUMENT_PERMISSIONS.retentionView),
      'configuration',
    ),
    tab(
      path('/admin/documents/audit'),
      documents.nav.audit,
      can(DOCUMENT_PERMISSIONS.auditView),
      'audit',
    ),
  ]);
  const registerTab = documentsTabs.find((item) => item.key === path('/admin/documents/register'));
  if (registerTab) registerTab.activePrefixes = [path('/admin/documents/')];
  if (documentsTabs.length > 0) {
    sections.push({
      key: 'documents',
      title: documents.title,
      description: documents.subtitle,
      prefixes: [path('/admin/documents')],
      workspaceHref: path('/admin/workspaces/documents'),
      layout: 'sidebar',
      groups: [
        { key: 'overview', label: g.overview },
        { key: 'repository', label: g.repository },
        { key: 'configuration', label: g.configuration },
        { key: 'audit', label: g.audit },
      ],
      tabs: documentsTabs,
    });
  }

  const security = d.admin;
  const securityTabs = tabs([
    tab(path('/admin/users'), security.userAdmin.nav.users, can('security.user.view')),
    tab(path('/admin/roles'), security.userAdmin.nav.roles, can('security.role.manage')),
    tab(
      path('/admin/permissions'),
      security.userAdmin.nav.permissions,
      can('security.role.manage'),
    ),
    tab(
      path('/admin/branch-access'),
      security.userAdmin.nav.branchAccess,
      can('security.user.view'),
    ),
    tab(path('/admin/sessions'), security.userAdmin.nav.sessions, can('security.session.manage')),
    tab(path('/admin/profiles'), security.userAdmin.nav.profiles, can('security.user.profile')),
    tab(path('/admin/audit-log'), security.userAdmin.nav.auditLog, can('security.audit.view')),
  ]);
  if (securityTabs.length > 0) {
    sections.push({
      key: 'security',
      title: security.title,
      description: security.subtitle,
      prefixes: [
        path('/admin/users'),
        path('/admin/roles'),
        path('/admin/permissions'),
        path('/admin/branch-access'),
        path('/admin/sessions'),
        path('/admin/profiles'),
        path('/admin/audit-log'),
      ],
      tabs: securityTabs,
    });
  }

  const systemTabs = tabs([
    tab(
      path('/admin/system'),
      d.dashboard.nav.system,
      canAny(['settings.dashboard.view', 'security.user.view']),
    ),
    tab(
      path('/admin/monitoring'),
      d.dashboard.nav.monitoring,
      canAny(['monitoring.dashboard.view', 'monitoring.health.view']),
    ),
    tab(path('/admin/audit-log'), security.userAdmin.nav.auditLog, can('security.audit.view')),
    tab(path('/admin/settings'), d.dashboard.nav.settings, can('settings.dashboard.view')),
    tab(path('/admin/users'), security.userAdmin.nav.users, can('security.user.view')),
    tab(path('/admin/roles'), security.userAdmin.nav.roles, can('security.role.manage')),
  ]);
  if (systemTabs.length > 0) {
    sections.push({
      key: 'system',
      title: d.dashboard.systemTitle,
      description: d.dashboard.systemSubtitle,
      prefixes: [path('/admin/system')],
      tabs: systemTabs,
    });
  }

  const generalAdministrationTabs = tabs([
    tab(path('/admin/users'), security.userAdmin.nav.users, can('security.user.view')),
    tab(path('/admin/roles'), security.userAdmin.nav.roles, can('security.role.manage')),
    tab(
      path('/admin/permissions'),
      security.userAdmin.nav.permissions,
      can('security.role.manage'),
    ),
    tab(
      path('/admin/branch-access'),
      security.userAdmin.nav.branchAccess,
      can('security.user.view'),
    ),
    tab(path('/admin/branches'), academic.nav.branches, can('branch.view')),
    tab(path('/admin/settings'), d.dashboard.nav.settings, can('settings.dashboard.view')),
    tab(
      path('/admin/system'),
      d.dashboard.nav.system,
      canAny(['settings.dashboard.view', 'security.user.view']),
    ),
    tab(
      path('/admin/monitoring'),
      d.dashboard.nav.monitoring,
      canAny(['monitoring.dashboard.view', 'monitoring.health.view']),
    ),
    tab(path('/admin/audit-log'), security.userAdmin.nav.auditLog, can('security.audit.view')),
  ]);
  if (generalAdministrationTabs.length > 0) {
    sections.push({
      key: 'general-administration',
      title: security.title,
      description: security.subtitle,
      prefixes: [path('/admin/workspaces/general-administration')],
      workspaceHref: path('/admin/workspaces/general-administration'),
      tabs: generalAdministrationTabs,
    });
  }

  return sections;
}

export function getSectionNavigation(
  locale: Locale,
  context: AuthContext,
): SectionNavigationSection[] {
  return buildSections(locale, context, getDictionary(locale));
}
