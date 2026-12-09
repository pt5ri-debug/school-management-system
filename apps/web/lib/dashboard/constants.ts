import { COMMUNICATIONS_PERMISSIONS } from '../communications/constants';
import { DOCUMENT_PERMISSIONS } from '../documents/constants';
import { FACILITIES_PERMISSIONS, MAINTENANCE_PERMISSIONS } from '../facilities/constants';
import { HR_ADMIN_PERMISSIONS, HR_PERMISSIONS } from '../hr/constants';
import { PAYROLL_ADMIN_PERMISSIONS, PAYROLL_PERMISSIONS } from '../payroll/constants';
import { PROCUREMENT_PERMISSIONS } from '../procurement/constants';
import { REPORTING_ADMIN_PERMISSIONS } from '../reporting/constants';
import { MONITORING_ADMIN_PERMISSIONS } from '../monitoring/constants';

export const DASHBOARD_WORKSPACE_KEYS = [
  'student-affairs',
  'academic',
  'hr',
  'payroll',
  'finance',
  'library',
  'transportation',
  'procurement',
  'assets',
  'facilities',
  'communications',
  'reporting',
  'documents',
  'general-administration',
] as const;

export type DashboardWorkspaceKey = (typeof DASHBOARD_WORKSPACE_KEYS)[number];

export interface DashboardWorkspaceDefinition {
  key: DashboardWorkspaceKey;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  href: string;
  moduleHref: string;
  permissions: readonly string[];
  shortcuts: Array<{ href: string; labelEn: string; labelAr: string }>;
}

const shortcut = (href: string, labelEn: string, labelAr: string) => ({
  href,
  labelEn,
  labelAr,
});

export const DASHBOARD_WORKSPACES: readonly DashboardWorkspaceDefinition[] = [
  {
    key: 'student-affairs',
    nameEn: 'Student affairs',
    nameAr: 'شؤون الطلاب',
    descriptionEn: 'Admissions, enrollment, requests, transfers, withdrawals, and records.',
    descriptionAr: 'القبول والتسجيل والطلبات والانتقالات والانسحاب والسجلات.',
    href: '/admin/workspaces/student-affairs',
    moduleHref: '/admin/student-affairs',
    permissions: [
      'student.profile.view',
      'enrollment.view',
      'student-affairs.record.view',
      'student-affairs.request.view',
      'student-affairs.report.view',
      'student-affairs.document.issue',
    ],
    shortcuts: [
      shortcut('/admin/students', 'Students', 'الطلاب'),
      shortcut('/admin/admissions', 'Admissions', 'القبول'),
      shortcut('/admin/student-affairs/requests', 'Requests', 'الطلبات'),
      shortcut('/admin/student-affairs/reports', 'Reports', 'التقارير'),
    ],
  },
  {
    key: 'academic',
    nameEn: 'Academic affairs',
    nameAr: 'الشؤون الأكاديمية',
    descriptionEn: 'Academic structure, attendance, examinations, and published results.',
    descriptionAr: 'الهيكل الأكاديمي والحضور والاختبارات والنتائج المنشورة.',
    href: '/admin/workspaces/academic',
    moduleHref: '/admin/academic-years',
    permissions: [
      'academic.year.view',
      'academic.stage.view',
      'academic.section.view',
      'attendance.register.view',
      'exam.view',
      'exam.result.view',
      'exam.report.view',
    ],
    shortcuts: [
      shortcut('/admin/academic-years', 'Academic years', 'الأعوام الدراسية'),
      shortcut('/admin/attendance', 'Attendance', 'الحضور'),
      shortcut('/admin/exams', 'Examinations', 'الاختبارات'),
      shortcut('/admin/exams/results', 'Results', 'النتائج'),
    ],
  },
  {
    key: 'hr',
    nameEn: 'Human resources',
    nameAr: 'الموارد البشرية',
    descriptionEn: 'Employee records, contracts, assignments, attendance, leave, and evaluation.',
    descriptionAr: 'سجلات الموظفين والعقود والتكليفات والحضور والإجازات والتقييم.',
    href: '/admin/workspaces/hr',
    moduleHref: '/admin/hr',
    permissions: HR_ADMIN_PERMISSIONS,
    shortcuts: [
      shortcut('/admin/hr/employees', 'Employees', 'الموظفون'),
      shortcut('/admin/hr/contracts', 'Contracts', 'العقود'),
      shortcut('/admin/hr/leaves', 'Leave requests', 'طلبات الإجازة'),
      shortcut('/admin/hr/reports', 'HR reports', 'تقارير الموارد البشرية'),
    ],
  },
  {
    key: 'payroll',
    nameEn: 'Payroll',
    nameAr: 'الرواتب',
    descriptionEn:
      'Salary structures, payroll periods, adjustments, payslips, and payment preparation.',
    descriptionAr: 'هياكل الرواتب وفترات الرواتب والتعديلات والقسائم وتحضير الدفع.',
    href: '/admin/workspaces/payroll',
    moduleHref: '/admin/payroll',
    permissions: PAYROLL_ADMIN_PERMISSIONS,
    shortcuts: [
      shortcut('/admin/payroll', 'Payroll periods', 'فترات الرواتب'),
      shortcut('/admin/payroll', 'Salary structures', 'هياكل الرواتب'),
      shortcut('/admin/payroll', 'Payslips', 'قسائم الرواتب'),
      shortcut('/admin/payroll', 'Payment preparation', 'تحضير الدفع'),
    ],
  },
  {
    key: 'finance',
    nameEn: 'Finance',
    nameAr: 'المالية',
    descriptionEn: 'Fees, invoices, payments, discounts, refunds, cashier, and finance reports.',
    descriptionAr: 'الرسوم والفواتير والمدفوعات والخصومات والمستردات والصندوق وتقارير المالية.',
    href: '/admin/workspaces/finance',
    moduleHref: '/admin/finance',
    permissions: [
      'finance.dashboard.view',
      'finance.invoice.view',
      'finance.payment.view',
      'finance.discount.view',
      'finance.refund.view',
      'finance.adjustment.view',
      'finance.report.view',
      'finance.cashier.manage',
    ],
    shortcuts: [
      shortcut('/admin/finance/invoices', 'Invoices', 'الفواتير'),
      shortcut('/admin/finance/payments', 'Payments', 'المدفوعات'),
      shortcut('/admin/finance/cashier', 'Cashier', 'الصندوق'),
      shortcut('/admin/finance/reports', 'Finance reports', 'تقارير المالية'),
    ],
  },
  {
    key: 'library',
    nameEn: 'Library',
    nameAr: 'المكتبة',
    descriptionEn: 'Catalog, copies, circulation, reservations, incidents, and library reports.',
    descriptionAr: 'الفهرس والنسخ والإعارة والحجوزات والحوادث وتقارير المكتبة.',
    href: '/admin/workspaces/library',
    moduleHref: '/admin/library',
    permissions: [
      'library.dashboard.view',
      'library.catalog.view',
      'library.copies.view',
      'library.loans.view',
      'library.reservations.view',
      'library.incidents.view',
      'library.reports.view',
    ],
    shortcuts: [
      shortcut('/admin/library/catalog', 'Catalog', 'الفهرس'),
      shortcut('/admin/library/loans', 'Loans', 'الإعارات'),
      shortcut('/admin/library/overdue', 'Overdue', 'المتأخرات'),
      shortcut('/admin/library/reports', 'Library reports', 'تقارير المكتبة'),
    ],
  },
  {
    key: 'transportation',
    nameEn: 'Transportation',
    nameAr: 'النقل المدرسي',
    descriptionEn: 'Fleet, routes, subscriptions, trips, incidents, and transport reports.',
    descriptionAr: 'الأسطول والمسارات والاشتراكات والرحلات والحوادث وتقارير النقل.',
    href: '/admin/workspaces/transportation',
    moduleHref: '/admin/transportation',
    permissions: [
      'transportation.dashboard.view',
      'transportation.vehicles.view',
      'transportation.routes.view',
      'transportation.subscriptions.view',
      'transportation.trips.view',
      'transportation.incidents.view',
      'transportation.reports.view',
    ],
    shortcuts: [
      shortcut('/admin/transportation', 'Fleet and routes', 'الأسطول والمسارات'),
      shortcut('/admin/transportation', 'Subscriptions', 'الاشتراكات'),
      shortcut('/admin/transportation', 'Trips', 'الرحلات'),
      shortcut('/admin/transportation', 'Transport reports', 'تقارير النقل'),
    ],
  },
  {
    key: 'procurement',
    nameEn: 'Procurement and inventory',
    nameAr: 'المشتريات والمخزون',
    descriptionEn: 'Suppliers, requisitions, purchase orders, receipts, stock, and issues.',
    descriptionAr: 'الموردون والطلبات وأوامر الشراء والاستلام والمخزون والصرف.',
    href: '/admin/workspaces/procurement',
    moduleHref: '/admin/procurement',
    permissions: [
      PROCUREMENT_PERMISSIONS.dashboardView,
      PROCUREMENT_PERMISSIONS.requisitionView,
      PROCUREMENT_PERMISSIONS.purchaseOrderView,
      PROCUREMENT_PERMISSIONS.itemView,
      PROCUREMENT_PERMISSIONS.stockView,
      PROCUREMENT_PERMISSIONS.reportView,
    ],
    shortcuts: [
      shortcut('/admin/procurement/requisitions', 'Requisitions', 'طلبات الشراء'),
      shortcut('/admin/procurement/purchase-orders', 'Purchase orders', 'أوامر الشراء'),
      shortcut('/admin/procurement/stock', 'Stock', 'المخزون'),
      shortcut('/admin/procurement/reports', 'Reports', 'التقارير'),
    ],
  },
  {
    key: 'assets',
    nameEn: 'Assets and property',
    nameAr: 'الأصول والممتلكات',
    descriptionEn: 'Fixed-asset register, assignment, maintenance, audits, and disposal.',
    descriptionAr: 'سجل الأصول الثابتة والتكليف والصيانة والجرد والتخلص.',
    href: '/admin/workspaces/assets',
    moduleHref: '/admin/procurement/assets',
    permissions: [
      PROCUREMENT_PERMISSIONS.assetsView,
      PROCUREMENT_PERMISSIONS.assetsManage,
      PROCUREMENT_PERMISSIONS.assetReportView,
    ],
    shortcuts: [
      shortcut('/admin/procurement/assets', 'Asset register', 'سجل الأصول'),
      shortcut('/admin/procurement/assets', 'Asset assignment', 'تكليف الأصول'),
      shortcut('/admin/procurement/reports', 'Asset reports', 'تقارير الأصول'),
    ],
  },
  {
    key: 'facilities',
    nameEn: 'Facilities and maintenance',
    nameAr: 'المرافق والصيانة',
    descriptionEn: 'Facilities, requests, work orders, preventive plans, and contractors.',
    descriptionAr: 'المرافق والطلبات وأوامر العمل والخطط الوقائية والمقاولون.',
    href: '/admin/workspaces/facilities',
    moduleHref: '/admin/facilities',
    permissions: [
      FACILITIES_PERMISSIONS.dashboardView,
      FACILITIES_PERMISSIONS.view,
      MAINTENANCE_PERMISSIONS.dashboardView,
      MAINTENANCE_PERMISSIONS.requestView,
      MAINTENANCE_PERMISSIONS.workOrderView,
      MAINTENANCE_PERMISSIONS.reportView,
    ],
    shortcuts: [
      shortcut('/admin/facilities', 'Facilities', 'المرافق'),
      shortcut('/admin/facilities', 'Work orders', 'أوامر العمل'),
      shortcut('/admin/facilities', 'Preventive plans', 'الخطط الوقائية'),
      shortcut('/admin/facilities', 'Maintenance reports', 'تقارير الصيانة'),
    ],
  },
  {
    key: 'communications',
    nameEn: 'Communications',
    nameAr: 'الاتصالات',
    descriptionEn: 'Announcements, requests, events, notifications, and delivery reports.',
    descriptionAr: 'الإعلانات والطلبات والفعاليات والإشعارات وتقارير التسليم.',
    href: '/admin/workspaces/communications',
    moduleHref: '/admin/communications',
    permissions: [
      COMMUNICATIONS_PERMISSIONS.dashboardView,
      COMMUNICATIONS_PERMISSIONS.announcementView,
      COMMUNICATIONS_PERMISSIONS.requestView,
      COMMUNICATIONS_PERMISSIONS.eventManage,
      COMMUNICATIONS_PERMISSIONS.reportView,
    ],
    shortcuts: [
      shortcut('/admin/communications', 'Announcements', 'الإعلانات'),
      shortcut('/admin/communications', 'Requests', 'الطلبات'),
      shortcut('/admin/communications', 'Events', 'الفعاليات'),
      shortcut('/notifications', 'My notifications', 'إشعاراتي'),
    ],
  },
  {
    key: 'reporting',
    nameEn: 'Reporting and quality',
    nameAr: 'التقارير والجودة',
    descriptionEn: 'Executive dashboard, report catalog, exports, schedules, and data quality.',
    descriptionAr: 'لوحة الإدارة التنفيذية وفهرس التقارير والتصدير والجداول وجودة البيانات.',
    href: '/admin/workspaces/reporting',
    moduleHref: '/admin/reporting',
    permissions: REPORTING_ADMIN_PERMISSIONS,
    shortcuts: [
      shortcut('/admin/reporting', 'Executive overview', 'النظرة التنفيذية'),
      shortcut('/admin/reporting/catalog', 'Report catalog', 'فهرس التقارير'),
      shortcut('/admin/reporting/quality', 'Data quality', 'جودة البيانات'),
      shortcut('/admin/reporting/runs', 'Report runs', 'عمليات التقارير'),
    ],
  },
  {
    key: 'documents',
    nameEn: 'Document management',
    nameAr: 'إدارة المستندات',
    descriptionEn: 'Document register, categories, retention, approvals, and audit.',
    descriptionAr: 'سجل المستندات والفئات والاحتفاظ والموافقات والتدقيق.',
    href: '/admin/workspaces/documents',
    moduleHref: '/admin/documents',
    permissions: [
      DOCUMENT_PERMISSIONS.dashboardView,
      DOCUMENT_PERMISSIONS.documentView,
      DOCUMENT_PERMISSIONS.documentApprove,
      DOCUMENT_PERMISSIONS.retentionView,
      DOCUMENT_PERMISSIONS.auditView,
    ],
    shortcuts: [
      shortcut('/admin/documents', 'Document register', 'سجل المستندات'),
      shortcut('/admin/documents/categories', 'Categories', 'الفئات'),
      shortcut('/admin/documents/retention', 'Retention', 'الاحتفاظ'),
      shortcut('/admin/documents/audit', 'Document audit', 'تدقيق المستندات'),
    ],
  },
  {
    key: 'general-administration',
    nameEn: 'General school administration',
    nameAr: 'الإدارة العامة للمدرسة',
    descriptionEn: 'Users, roles, branches, organization settings, and system configuration.',
    descriptionAr: 'المستخدمون والأدوار والفروع وإعدادات المؤسسة وإعدادات النظام.',
    href: '/admin/workspaces/general-administration',
    moduleHref: '/admin/settings',
    permissions: [
      'security.user.view',
      'security.role.manage',
      'security.branch.manage',
      'settings.dashboard.view',
      'organization.view',
      'branch.view',
      'academic.settings.manage',
    ],
    shortcuts: [
      shortcut('/admin/users', 'Users', 'المستخدمون'),
      shortcut('/admin/roles', 'Roles', 'الأدوار'),
      shortcut('/admin/branches', 'Branches', 'الفروع'),
      shortcut('/admin/settings', 'Settings', 'الإعدادات'),
    ],
  },
] as const;

export const DASHBOARD_WIDGET_KEYS = [
  'owner',
  'system',
  'self-service',
  ...DASHBOARD_WORKSPACE_KEYS,
] as const;
export type DashboardWidgetKey = (typeof DASHBOARD_WIDGET_KEYS)[number];

export const OWNER_ACCESS_PERMISSIONS = [
  'reporting.dashboard.view',
  'reporting.finance.view',
  'reporting.hr.view',
] as const;

export const SYSTEM_ACCESS_PERMISSIONS = [
  ...MONITORING_ADMIN_PERMISSIONS,
  'security.user.view',
  'security.role.manage',
  'security.audit.view',
  'settings.dashboard.view',
] as const;

export const SELF_SERVICE_LINKS = [
  {
    href: '/hr',
    labelEn: 'My HR profile',
    labelAr: 'ملفي في الموارد البشرية',
    permission: HR_PERMISSIONS.selfView,
  },
  {
    href: '/payroll',
    labelEn: 'My payslips',
    labelAr: 'قسائم راتبي',
    permission: PAYROLL_PERMISSIONS.selfView,
  },
  {
    href: '/notifications',
    labelEn: 'My notifications',
    labelAr: 'إشعاراتي',
    permission: null,
  },
] as const;

export const DASHBOARD_PAGE_SIZE = 20;

export function workspaceByKey(key: string): DashboardWorkspaceDefinition | null {
  return DASHBOARD_WORKSPACES.find((workspace) => workspace.key === key) ?? null;
}

export function isDashboardWorkspaceKey(value: string): value is DashboardWorkspaceKey {
  return (DASHBOARD_WORKSPACE_KEYS as readonly string[]).includes(value);
}
