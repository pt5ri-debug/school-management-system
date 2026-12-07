export type PayrollBranchOption = {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
};

export type PayrollEmployeeOption = {
  id: string;
  employeeNumber: string;
  nameEn: string;
  nameAr: string;
  branchId: string;
  departmentId?: string | null;
  department?: { id: string; nameEn: string; nameAr: string } | null;
  jobTitle?: { id: string; nameEn: string; nameAr: string } | null;
};

export type PayrollComponentOption = {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  componentType: string;
  calculationMethod: string;
  isActive: boolean;
  sortOrder: number;
};

export type PayrollStructureOption = {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  currencyCode: string;
  status: string;
  effectiveFrom: Date | string;
  effectiveTo: Date | string | null;
  components: Array<{
    id: string;
    componentId: string;
    calculationMethod: string;
    amountMinor: number | null;
    rateBasisPoints: number | null;
    component: PayrollComponentOption;
  }>;
};

export type PayrollPeriodOption = {
  id: string;
  code: string;
  periodKey: string;
  branchId: string;
  status: string;
  currencyCode: string;
  startDate: Date | string;
  endDate: Date | string;
  paymentDate: Date | string;
  employeeCount: number;
  grossMinor: number;
  deductionsMinor: number;
  netMinor: number;
};

export type PayrollPaymentMethodOption = {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  kind: string;
};

export type PayrollOptions = {
  branches: PayrollBranchOption[];
  currencies: Array<{ code: string; nameEn: string; nameAr: string; precision: number }>;
  employees: PayrollEmployeeOption[];
  components: PayrollComponentOption[];
  structures: PayrollStructureOption[];
  periods: PayrollPeriodOption[];
  paymentMethods: PayrollPaymentMethodOption[];
};

export type PayrollPermissions = {
  dashboardView: boolean;
  settingsManage: boolean;
  structureManage: boolean;
  salaryView: boolean;
  salaryModify: boolean;
  process: boolean;
  review: boolean;
  approve: boolean;
  finalize: boolean;
  reopen: boolean;
  adjustmentManage: boolean;
  adjustmentApprove: boolean;
  payslipView: boolean;
  payslipGenerate: boolean;
  paymentInitiate: boolean;
  reportView: boolean;
  reportExport: boolean;
  selfView: boolean;
};
