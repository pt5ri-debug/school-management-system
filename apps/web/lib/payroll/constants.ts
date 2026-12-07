export const PAYROLL_PERMISSIONS = {
  dashboardView: 'payroll.dashboard.view',
  settingsManage: 'payroll.settings.manage',
  structureManage: 'payroll.structure.manage',
  salaryView: 'payroll.salary.view',
  salaryModify: 'payroll.salary.modify',
  process: 'payroll.process',
  review: 'payroll.review',
  approve: 'payroll.approve',
  finalize: 'payroll.finalize',
  reopen: 'payroll.reopen',
  adjustmentManage: 'payroll.adjustment.manage',
  adjustmentApprove: 'payroll.adjustment.approve',
  advanceManage: 'payroll.advance.manage',
  payslipView: 'payroll.payslip.view',
  payslipGenerate: 'payroll.payslip.generate',
  paymentInitiate: 'payroll.payment.initiate',
  reportView: 'payroll.report.view',
  reportExport: 'payroll.report.export',
  selfView: 'payroll.self.view',
} as const;

export type PayrollPermission = (typeof PAYROLL_PERMISSIONS)[keyof typeof PAYROLL_PERMISSIONS];

export const PAYROLL_ADMIN_PERMISSIONS = [
  PAYROLL_PERMISSIONS.dashboardView,
  PAYROLL_PERMISSIONS.settingsManage,
  PAYROLL_PERMISSIONS.structureManage,
  PAYROLL_PERMISSIONS.salaryView,
  PAYROLL_PERMISSIONS.salaryModify,
  PAYROLL_PERMISSIONS.process,
  PAYROLL_PERMISSIONS.review,
  PAYROLL_PERMISSIONS.approve,
  PAYROLL_PERMISSIONS.finalize,
  PAYROLL_PERMISSIONS.reopen,
  PAYROLL_PERMISSIONS.adjustmentManage,
  PAYROLL_PERMISSIONS.adjustmentApprove,
  PAYROLL_PERMISSIONS.payslipView,
  PAYROLL_PERMISSIONS.payslipGenerate,
  PAYROLL_PERMISSIONS.paymentInitiate,
  PAYROLL_PERMISSIONS.reportView,
  PAYROLL_PERMISSIONS.reportExport,
] as const;

export const PAYROLL_AUDIT_ACTIONS = {
  settingsConfigured: 'payroll.settings.configured',
  componentCreated: 'payroll.component.created',
  componentUpdated: 'payroll.component.updated',
  structureCreated: 'payroll.structure.created',
  structureUpdated: 'payroll.structure.updated',
  salaryAssigned: 'payroll.salary.assigned',
  salaryRevised: 'payroll.salary.revised',
  salarySuspended: 'payroll.salary.suspended',
  salaryResumed: 'payroll.salary.resumed',
  salaryEnded: 'payroll.salary.ended',
  periodCreated: 'payroll.period.created',
  periodCalculated: 'payroll.period.calculated',
  periodSubmitted: 'payroll.period.submitted',
  periodReturned: 'payroll.period.returned',
  periodApproved: 'payroll.period.approved',
  periodFinalized: 'payroll.period.finalized',
  periodReopened: 'payroll.period.reopened',
  periodCancelled: 'payroll.period.cancelled',
  adjustmentCreated: 'payroll.adjustment.created',
  adjustmentApproved: 'payroll.adjustment.approved',
  adjustmentRejected: 'payroll.adjustment.rejected',
  adjustmentCancelled: 'payroll.adjustment.cancelled',
  adjustmentApplied: 'payroll.adjustment.applied',
  payslipGenerated: 'payroll.payslip.generated',
  payslipReprinted: 'payroll.payslip.reprinted',
  payslipCancelled: 'payroll.payslip.cancelled',
  payslipSuperseded: 'payroll.payslip.superseded',
  paymentBatchInitiated: 'payroll.payment.batch_initiated',
  paymentBatchCancelled: 'payroll.payment.batch_cancelled',
  reportExported: 'payroll.report.exported',
  salaryAccessed: 'payroll.salary.accessed',
  payslipAccessed: 'payroll.payslip.accessed',
} as const;

export const PAYROLL_COMPONENT_TYPES = [
  'FIXED_ALLOWANCE',
  'VARIABLE_EARNING',
  'DEDUCTION',
  'OVERTIME',
  'BONUS',
  'ADJUSTMENT',
  'UNPAID_LEAVE',
  'ABSENCE',
] as const;
export type PayrollComponentType = (typeof PAYROLL_COMPONENT_TYPES)[number];

export const PAYROLL_ENTRY_COMPONENT_TYPES = ['BASIC', ...PAYROLL_COMPONENT_TYPES] as const;
export type PayrollEntryComponentType = (typeof PAYROLL_ENTRY_COMPONENT_TYPES)[number];

export const PAYROLL_CALCULATION_METHODS = [
  'FIXED',
  'PERCENT_BASIC',
  'PER_DAY',
  'PER_HOUR',
  'MANUAL',
] as const;
export type PayrollCalculationMethod = (typeof PAYROLL_CALCULATION_METHODS)[number];

export const PAYROLL_PERIOD_STATUSES = [
  'DRAFT',
  'UNDER_REVIEW',
  'RETURNED',
  'APPROVED',
  'FINALIZED',
  'PAYMENT_IN_PROGRESS',
  'PAID',
  'CANCELLED',
] as const;
export type PayrollPeriodStatus = (typeof PAYROLL_PERIOD_STATUSES)[number];

export const PAYROLL_PERIOD_TRANSITIONS: Record<
  PayrollPeriodStatus,
  readonly PayrollPeriodStatus[]
> = {
  DRAFT: ['UNDER_REVIEW', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'RETURNED', 'CANCELLED'],
  RETURNED: ['UNDER_REVIEW', 'CANCELLED'],
  APPROVED: ['FINALIZED', 'RETURNED'],
  FINALIZED: ['PAYMENT_IN_PROGRESS', 'RETURNED'],
  PAYMENT_IN_PROGRESS: ['PAID', 'RETURNED'],
  PAID: [],
  CANCELLED: [],
};

export const PAYROLL_ENTRY_STATUSES = [
  'CALCULATED',
  'FINALIZED',
  'SUPERSEDED',
  'EXCLUDED',
] as const;
export type PayrollEntryStatus = (typeof PAYROLL_ENTRY_STATUSES)[number];

export const PAYROLL_ADJUSTMENT_TYPES = [
  'OVERTIME',
  'BONUS',
  'INCENTIVE',
  'TEMPORARY_ALLOWANCE',
  'RETROACTIVE',
  'CORRECTION',
  'DEDUCTION',
  'PENALTY',
] as const;
export type PayrollAdjustmentType = (typeof PAYROLL_ADJUSTMENT_TYPES)[number];

export const PAYROLL_ADJUSTMENT_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'APPLIED',
  'CANCELLED',
] as const;
export type PayrollAdjustmentStatus = (typeof PAYROLL_ADJUSTMENT_STATUSES)[number];

export const PAYROLL_ADJUSTMENT_TRANSITIONS: Record<
  PayrollAdjustmentStatus,
  readonly PayrollAdjustmentStatus[]
> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['APPLIED', 'CANCELLED'],
  REJECTED: [],
  APPLIED: [],
  CANCELLED: [],
};

export const PAYROLL_ROUNDING_MODES = ['half_up', 'half_even', 'down', 'up'] as const;
export type PayrollRoundingMode = (typeof PAYROLL_ROUNDING_MODES)[number];

export const PAYROLL_REPORT_TYPES = [
  'PAYROLL_SUMMARY',
  'PAYROLL_BY_BRANCH',
  'PAYROLL_BY_DEPARTMENT',
  'PAYROLL_BY_EMPLOYEE',
  'GROSS_SALARY',
  'NET_SALARY',
  'ALLOWANCES',
  'DEDUCTIONS',
  'OVERTIME',
  'ADJUSTMENTS',
  'UNPAID_PAYROLL',
  'PAYMENT_STATUS',
  'PAYROLL_HISTORY',
  'SALARY_CHANGE_HISTORY',
] as const;
export type PayrollReportType = (typeof PAYROLL_REPORT_TYPES)[number];

export const PAYROLL_FREQUENCIES = ['MONTHLY'] as const;
export type PayrollFrequency = (typeof PAYROLL_FREQUENCIES)[number];

export const DEFAULT_PAYROLL_COMPONENTS = [
  {
    code: 'HOUSING',
    nameEn: 'Housing allowance',
    nameAr: 'بدل السكن',
    componentType: 'FIXED_ALLOWANCE',
    calculationMethod: 'FIXED',
    sortOrder: 10,
  },
  {
    code: 'TRANSPORT',
    nameEn: 'Transportation allowance',
    nameAr: 'بدل النقل',
    componentType: 'FIXED_ALLOWANCE',
    calculationMethod: 'FIXED',
    sortOrder: 20,
  },
  {
    code: 'RESPONSIBILITY',
    nameEn: 'Position allowance',
    nameAr: 'بدل المسؤولية',
    componentType: 'FIXED_ALLOWANCE',
    calculationMethod: 'FIXED',
    sortOrder: 30,
  },
  {
    code: 'PERFORMANCE_BONUS',
    nameEn: 'Performance bonus',
    nameAr: 'مكافأة الأداء',
    componentType: 'BONUS',
    calculationMethod: 'MANUAL',
    sortOrder: 40,
  },
  {
    code: 'OTHER_DEDUCTION',
    nameEn: 'Other deduction',
    nameAr: 'خصم آخر',
    componentType: 'DEDUCTION',
    calculationMethod: 'MANUAL',
    sortOrder: 50,
  },
  {
    code: 'OVERTIME',
    nameEn: 'Overtime',
    nameAr: 'العمل الإضافي',
    componentType: 'OVERTIME',
    calculationMethod: 'MANUAL',
    sortOrder: 60,
  },
  {
    code: 'UNPAID_LEAVE',
    nameEn: 'Unpaid leave',
    nameAr: 'إجازة غير مدفوعة',
    componentType: 'UNPAID_LEAVE',
    calculationMethod: 'PER_DAY',
    sortOrder: 70,
  },
  {
    code: 'ABSENCE',
    nameEn: 'Absence',
    nameAr: 'الغياب',
    componentType: 'ABSENCE',
    calculationMethod: 'PER_DAY',
    sortOrder: 80,
  },
] as const;
