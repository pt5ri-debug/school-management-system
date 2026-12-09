export const REPORTING_PERMISSIONS = {
  dashboardView: 'reporting.dashboard.view',
  academicView: 'reporting.academic.view',
  studentAffairsView: 'reporting.student-affairs.view',
  financeView: 'reporting.finance.view',
  payrollView: 'reporting.payroll.view',
  hrView: 'reporting.hr.view',
  procurementView: 'reporting.procurement.view',
  inventoryView: 'reporting.inventory.view',
  assetsView: 'reporting.assets.view',
  maintenanceView: 'reporting.maintenance.view',
  transportationView: 'reporting.transportation.view',
  libraryView: 'reporting.library.view',
  communicationsView: 'reporting.communications.view',
  customCreate: 'reporting.custom.create',
  definitionsSave: 'reporting.definitions.save',
  scheduleManage: 'reporting.schedule.manage',
  export: 'reporting.export',
  templatesManage: 'reporting.templates.manage',
  dataQualityView: 'reporting.data-quality.view',
  auditView: 'reporting.audit.view',
} as const;

export const REPORTING_CATEGORIES = [
  'ACADEMIC',
  'ATTENDANCE',
  'EXAMS',
  'STUDENT_AFFAIRS',
  'FINANCE',
  'HR',
  'PAYROLL',
  'PROCUREMENT',
  'INVENTORY',
  'ASSETS',
  'MAINTENANCE',
  'TRANSPORTATION',
  'LIBRARY',
  'COMMUNICATIONS',
] as const;

export type ReportingCategory = (typeof REPORTING_CATEGORIES)[number];

export const REPORTING_CATEGORY_PERMISSIONS: Record<ReportingCategory, string> = {
  ACADEMIC: REPORTING_PERMISSIONS.academicView,
  ATTENDANCE: REPORTING_PERMISSIONS.academicView,
  EXAMS: REPORTING_PERMISSIONS.academicView,
  STUDENT_AFFAIRS: REPORTING_PERMISSIONS.studentAffairsView,
  FINANCE: REPORTING_PERMISSIONS.financeView,
  HR: REPORTING_PERMISSIONS.hrView,
  PAYROLL: REPORTING_PERMISSIONS.payrollView,
  PROCUREMENT: REPORTING_PERMISSIONS.procurementView,
  INVENTORY: REPORTING_PERMISSIONS.inventoryView,
  ASSETS: REPORTING_PERMISSIONS.assetsView,
  MAINTENANCE: REPORTING_PERMISSIONS.maintenanceView,
  TRANSPORTATION: REPORTING_PERMISSIONS.transportationView,
  LIBRARY: REPORTING_PERMISSIONS.libraryView,
  COMMUNICATIONS: REPORTING_PERMISSIONS.communicationsView,
};

export const REPORTING_FORMATS = ['CSV', 'XLSX', 'PDF', 'HTML'] as const;
export type ReportingFormat = (typeof REPORTING_FORMATS)[number];

export const REPORTING_FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY', 'ACADEMIC_TERM'] as const;
export type ReportingFrequency = (typeof REPORTING_FREQUENCIES)[number];

export const REPORTING_RUN_STATUSES = ['RUNNING', 'SUCCESS', 'FAILED'] as const;

export const REPORTING_AUDIT_ACTIONS = {
  reportViewed: 'reporting.report.viewed',
  reportGenerated: 'reporting.report.generated',
  reportExported: 'reporting.report.exported',
  reportDownloaded: 'reporting.report.downloaded',
  definitionCreated: 'reporting.definition.created',
  definitionUpdated: 'reporting.definition.updated',
  scheduleCreated: 'reporting.schedule.created',
  scheduleUpdated: 'reporting.schedule.updated',
  scheduleDispatched: 'reporting.schedule.dispatched',
  preferenceUpdated: 'reporting.preference.updated',
  dataQualityViewed: 'reporting.data-quality.viewed',
} as const;

export const REPORTING_LIMITS = {
  maxRows: 5000,
  maxExportRows: 10000,
  maxRangeDays: 730,
  maxSchedulesPerDispatch: 25,
  defaultRangeDays: 30,
} as const;

export const REPORTING_ADMIN_PERMISSIONS = [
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
  REPORTING_PERMISSIONS.customCreate,
  REPORTING_PERMISSIONS.definitionsSave,
  REPORTING_PERMISSIONS.scheduleManage,
  REPORTING_PERMISSIONS.export,
  REPORTING_PERMISSIONS.templatesManage,
  REPORTING_PERMISSIONS.dataQualityView,
  REPORTING_PERMISSIONS.auditView,
] as const;
