import { divideAndRound, type FinanceRoundingMode } from '../finance/money';
import type { PayrollAdjustmentType, PayrollComponentType } from './constants';
import { daysBetweenInclusive, dateOnly, eachDate, payrollError } from './shared';

export interface SalaryComponentInput {
  id: string;
  componentId: string | null;
  code: string;
  nameEn: string;
  nameAr: string;
  componentType: PayrollComponentType;
  calculationMethod: string;
  amountMinor: number | null;
  rateBasisPoints: number | null;
  sortOrder: number;
}

export interface AttendanceInput {
  id: string;
  attendanceDate: Date;
  status: string;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
}

export interface LeaveInput {
  id: string;
  startDate: Date;
  endDate: Date;
  days: number;
  isPaid: boolean;
  leaveTypeNameEn: string;
  leaveTypeNameAr: string;
}

export interface AdjustmentInput {
  id: string;
  adjustmentType: PayrollAdjustmentType;
  amountMinor: number;
  componentId: string | null;
  componentCode?: string | null;
  componentNameEn?: string | null;
  componentNameAr?: string | null;
  reason: string;
}

export interface PayrollPolicyInput {
  workingDaysPerMonth: number;
  workingHoursPerDay: number;
  roundingMode: FinanceRoundingMode;
  deductUnpaidLeave: boolean;
  unpaidLeaveDeductionBasisPoints: number;
  deductAbsence: boolean;
  absenceDeductionBasisPoints: number;
  deductLateMinutes: boolean;
  lateDeductionPerMinuteMinor: number;
  deductEarlyDeparture: boolean;
  earlyDeductionPerMinuteMinor: number;
  overtimeEnabled: boolean;
  overtimeRateBasisPoints: number;
}

export interface PayrollCalculationInput {
  periodStart: Date;
  periodEnd: Date;
  basicSalaryMinor: number;
  salaryComponents: SalaryComponentInput[];
  attendance: AttendanceInput[];
  leaves: LeaveInput[];
  adjustments: AdjustmentInput[];
  policy: PayrollPolicyInput;
}

export interface PayrollCalculationLine {
  componentId: string | null;
  lineKey: string;
  code: string;
  nameEn: string;
  nameAr: string;
  componentType: PayrollComponentType | 'BASIC';
  amountMinor: number;
  sourceType: 'SALARY' | 'ATTENDANCE' | 'LEAVE' | 'ADJUSTMENT';
  sourceReference: string | null;
  sortOrder: number;
}

export interface PayrollCalculationReference {
  sourceType: 'ATTENDANCE' | 'LEAVE';
  sourceId: string;
  referenceDate: Date;
  quantity: number;
  unit: 'DAYS' | 'MINUTES';
  notes: string | null;
}

export interface PayrollCalculationResult {
  basicMinor: number;
  allowancesMinor: number;
  overtimeMinor: number;
  bonusMinor: number;
  additionsMinor: number;
  grossMinor: number;
  unpaidLeaveMinor: number;
  absenceMinor: number;
  lateMinor: number;
  otherDeductionsMinor: number;
  deductionsMinor: number;
  netMinor: number;
  lines: PayrollCalculationLine[];
  references: PayrollCalculationReference[];
  snapshot: {
    calculationVersion: 1;
    policy: PayrollPolicyInput;
    attendance: {
      absenceDays: number;
      overtimeMinutes: number;
      lateMinutes: number;
      earlyDepartureMinutes: number;
    };
    leave: {
      unpaidDays: number;
      paidDays: number;
      leaveIds: string[];
    };
    salaryComponentIds: string[];
    adjustmentIds: string[];
    generatedAt: string;
  };
}

function safeNumber(value: bigint): number {
  if (value < 0n || value > 9_000_000_000_000n) {
    throw payrollError(
      400,
      'amount_out_of_range',
      'Calculated amount is outside the allowed range',
    );
  }
  return Number(value);
}

function componentAmount(
  component: SalaryComponentInput,
  basicMinor: number,
  policy: PayrollPolicyInput,
): number {
  const rounding = policy.roundingMode;
  switch (component.calculationMethod) {
    case 'FIXED':
      return component.amountMinor ?? 0;
    case 'PERCENT_BASIC':
      return safeNumber(
        divideAndRound(
          BigInt(basicMinor) * BigInt(component.rateBasisPoints ?? 0),
          10_000n,
          rounding,
        ),
      );
    case 'PER_DAY':
      return safeNumber(BigInt(component.amountMinor ?? 0) * BigInt(policy.workingDaysPerMonth));
    case 'PER_HOUR':
      return safeNumber(
        BigInt(component.amountMinor ?? 0) *
          BigInt(policy.workingDaysPerMonth) *
          BigInt(policy.workingHoursPerDay),
      );
    case 'MANUAL':
      return 0;
    default:
      return 0;
  }
}

function adjustmentLineType(type: PayrollAdjustmentType): PayrollComponentType {
  switch (type) {
    case 'OVERTIME':
      return 'OVERTIME';
    case 'BONUS':
    case 'INCENTIVE':
      return 'BONUS';
    case 'TEMPORARY_ALLOWANCE':
    case 'RETROACTIVE':
    case 'CORRECTION':
      return 'ADJUSTMENT';
    case 'DEDUCTION':
    case 'PENALTY':
      return 'DEDUCTION';
  }
}

function adjustmentNames(adjustment: AdjustmentInput): {
  nameEn: string;
  nameAr: string;
  code: string;
} {
  if (adjustment.componentNameEn && adjustment.componentNameAr) {
    return {
      nameEn: adjustment.componentNameEn,
      nameAr: adjustment.componentNameAr,
      code: adjustment.componentCode ?? `ADJ_${adjustment.adjustmentType}`,
    };
  }
  return {
    nameEn: `Payroll adjustment (${adjustment.adjustmentType})`,
    nameAr: `تسوية رواتب (${adjustment.adjustmentType})`,
    code: `ADJ_${adjustment.adjustmentType}`,
  };
}

export function calculatePayroll(input: PayrollCalculationInput): PayrollCalculationResult {
  const policy = input.policy;
  const rounding = policy.roundingMode;
  const workingDays = BigInt(policy.workingDaysPerMonth);
  const workingHours = BigInt(policy.workingHoursPerDay);
  const basic = BigInt(input.basicSalaryMinor);
  const dailyRate = divideAndRound(basic, workingDays, rounding);
  const lines: PayrollCalculationLine[] = [
    {
      componentId: null,
      lineKey: 'BASIC',
      code: 'BASIC',
      nameEn: 'Basic salary',
      nameAr: 'الراتب الأساسي',
      componentType: 'BASIC',
      amountMinor: input.basicSalaryMinor,
      sourceType: 'SALARY',
      sourceReference: null,
      sortOrder: 0,
    },
  ];

  for (const component of input.salaryComponents) {
    const amount = componentAmount(component, input.basicSalaryMinor, policy);
    if (amount === 0) continue;
    lines.push({
      componentId: component.componentId,
      lineKey: `SALARY:${component.code}`,
      code: component.code,
      nameEn: component.nameEn,
      nameAr: component.nameAr,
      componentType: component.componentType,
      amountMinor: amount,
      sourceType: 'SALARY',
      sourceReference: component.id,
      sortOrder: 100 + component.sortOrder,
    });
  }

  const leaveDates = new Set<string>();
  const references: PayrollCalculationReference[] = [];
  let unpaidDays = 0;
  let paidDays = 0;
  for (const leave of input.leaves) {
    const start = dateOnly(leave.startDate);
    const end = dateOnly(leave.endDate);
    const overlapStart = start < input.periodStart ? input.periodStart : start;
    const overlapEnd = end > input.periodEnd ? input.periodEnd : end;
    if (overlapStart > overlapEnd) continue;
    const totalDays = daysBetweenInclusive(start, end);
    const overlapDays = daysBetweenInclusive(overlapStart, overlapEnd);
    const prorated = Math.max(
      1,
      safeNumber(
        divideAndRound(BigInt(leave.days) * BigInt(overlapDays), BigInt(totalDays), 'half_up'),
      ),
    );
    for (const date of eachDate(overlapStart, overlapEnd)) {
      leaveDates.add(date.toISOString().slice(0, 10));
    }
    if (leave.isPaid) paidDays += prorated;
    else unpaidDays += prorated;
    references.push({
      sourceType: 'LEAVE',
      sourceId: leave.id,
      referenceDate: overlapStart,
      quantity: prorated,
      unit: 'DAYS',
      notes: `${leave.leaveTypeNameEn} / ${leave.leaveTypeNameAr}${leave.isPaid ? '' : ' (unpaid)'}`,
    });
  }

  let absenceDays = 0;
  let overtimeMinutes = 0;
  let lateMinutes = 0;
  let earlyMinutes = 0;
  for (const attendance of input.attendance) {
    const date = dateOnly(attendance.attendanceDate);
    if (date < input.periodStart || date > input.periodEnd) continue;
    const key = date.toISOString().slice(0, 10);
    const onLeave = leaveDates.has(key);
    const absent = attendance.status === 'ABSENT' && !onLeave;
    if (absent) absenceDays += 1;
    if (!onLeave) {
      overtimeMinutes += attendance.overtimeMinutes;
      lateMinutes += attendance.lateMinutes;
      earlyMinutes += attendance.earlyDepartureMinutes;
    }
    if (
      absent ||
      (!onLeave &&
        (attendance.overtimeMinutes > 0 ||
          attendance.lateMinutes > 0 ||
          attendance.earlyDepartureMinutes > 0))
    ) {
      references.push({
        sourceType: 'ATTENDANCE',
        sourceId: attendance.id,
        referenceDate: date,
        quantity: absent
          ? 1
          : attendance.overtimeMinutes + attendance.lateMinutes + attendance.earlyDepartureMinutes,
        unit: absent ? 'DAYS' : 'MINUTES',
        notes: absent
          ? 'Confirmed absent attendance record'
          : 'Attendance minutes used for overtime or lateness policy',
      });
    }
  }

  if (policy.overtimeEnabled && overtimeMinutes > 0) {
    const amount = safeNumber(
      divideAndRound(
        basic * BigInt(overtimeMinutes) * BigInt(policy.overtimeRateBasisPoints),
        workingDays * workingHours * 60n * 10_000n,
        rounding,
      ),
    );
    if (amount > 0) {
      lines.push({
        componentId: null,
        lineKey: 'ATTENDANCE:OVERTIME',
        code: 'OVERTIME',
        nameEn: 'Overtime',
        nameAr: 'العمل الإضافي',
        componentType: 'OVERTIME',
        amountMinor: amount,
        sourceType: 'ATTENDANCE',
        sourceReference: 'attendance-overtime',
        sortOrder: 500,
      });
    }
  }

  if (policy.deductAbsence && absenceDays > 0) {
    const amount = safeNumber(
      divideAndRound(
        dailyRate * BigInt(absenceDays) * BigInt(policy.absenceDeductionBasisPoints),
        10_000n,
        rounding,
      ),
    );
    if (amount > 0) {
      lines.push({
        componentId: null,
        lineKey: 'ATTENDANCE:ABSENCE',
        code: 'ABSENCE',
        nameEn: 'Absence deduction',
        nameAr: 'خصم الغياب',
        componentType: 'ABSENCE',
        amountMinor: amount,
        sourceType: 'ATTENDANCE',
        sourceReference: 'attendance-absence',
        sortOrder: 600,
      });
    }
  }

  if (policy.deductUnpaidLeave && unpaidDays > 0) {
    const amount = safeNumber(
      divideAndRound(
        dailyRate * BigInt(unpaidDays) * BigInt(policy.unpaidLeaveDeductionBasisPoints),
        10_000n,
        rounding,
      ),
    );
    if (amount > 0) {
      lines.push({
        componentId: null,
        lineKey: 'LEAVE:UNPAID',
        code: 'UNPAID_LEAVE',
        nameEn: 'Unpaid leave deduction',
        nameAr: 'خصم الإجازة غير المدفوعة',
        componentType: 'UNPAID_LEAVE',
        amountMinor: amount,
        sourceType: 'LEAVE',
        sourceReference: 'approved-unpaid-leave',
        sortOrder: 610,
      });
    }
  }

  if (policy.deductLateMinutes && lateMinutes > 0 && policy.lateDeductionPerMinuteMinor > 0) {
    const amount = lateMinutes * policy.lateDeductionPerMinuteMinor;
    if (amount > 0) {
      lines.push({
        componentId: null,
        lineKey: 'ATTENDANCE:LATE',
        code: 'LATE',
        nameEn: 'Late arrival deduction',
        nameAr: 'خصم التأخر',
        componentType: 'DEDUCTION',
        amountMinor: amount,
        sourceType: 'ATTENDANCE',
        sourceReference: 'attendance-late',
        sortOrder: 620,
      });
    }
  }

  if (policy.deductEarlyDeparture && earlyMinutes > 0 && policy.earlyDeductionPerMinuteMinor > 0) {
    const amount = earlyMinutes * policy.earlyDeductionPerMinuteMinor;
    if (amount > 0) {
      lines.push({
        componentId: null,
        lineKey: 'ATTENDANCE:EARLY',
        code: 'EARLY_DEPARTURE',
        nameEn: 'Early departure deduction',
        nameAr: 'خصم الانصراف المبكر',
        componentType: 'DEDUCTION',
        amountMinor: amount,
        sourceType: 'ATTENDANCE',
        sourceReference: 'attendance-early',
        sortOrder: 630,
      });
    }
  }

  for (const adjustment of input.adjustments) {
    const type = adjustmentLineType(adjustment.adjustmentType);
    const names = adjustmentNames(adjustment);
    lines.push({
      componentId: adjustment.componentId,
      lineKey: `ADJUSTMENT:${adjustment.id}`,
      code: names.code,
      nameEn: names.nameEn,
      nameAr: names.nameAr,
      componentType: type,
      amountMinor: adjustment.amountMinor,
      sourceType: 'ADJUSTMENT',
      sourceReference: adjustment.id,
      sortOrder: 700,
    });
  }

  let allowancesMinor = 0;
  let overtimeMinor = 0;
  let bonusMinor = 0;
  let additionsMinor = 0;
  let unpaidLeaveMinor = 0;
  let absenceMinor = 0;
  let lateMinor = 0;
  let otherDeductionsMinor = 0;
  for (const line of lines) {
    if (line.componentType === 'BASIC') continue;
    if (line.componentType === 'FIXED_ALLOWANCE' || line.componentType === 'VARIABLE_EARNING') {
      allowancesMinor += line.amountMinor;
    } else if (line.componentType === 'OVERTIME') {
      overtimeMinor += line.amountMinor;
    } else if (line.componentType === 'BONUS') {
      bonusMinor += line.amountMinor;
    } else if (line.componentType === 'ADJUSTMENT') {
      additionsMinor += line.amountMinor;
    } else if (line.componentType === 'UNPAID_LEAVE') {
      unpaidLeaveMinor += line.amountMinor;
    } else if (line.componentType === 'ABSENCE') {
      absenceMinor += line.amountMinor;
    } else if (line.lineKey === 'ATTENDANCE:LATE' || line.lineKey === 'ATTENDANCE:EARLY') {
      lateMinor += line.amountMinor;
    } else if (line.componentType === 'DEDUCTION') {
      otherDeductionsMinor += line.amountMinor;
    }
  }

  const grossMinor =
    input.basicSalaryMinor + allowancesMinor + overtimeMinor + bonusMinor + additionsMinor;
  const deductionsMinor = unpaidLeaveMinor + absenceMinor + lateMinor + otherDeductionsMinor;
  const netMinor = grossMinor - deductionsMinor;
  if (netMinor < 0) {
    throw payrollError(
      409,
      'negative_net',
      'Deductions exceed gross pay for an employee; review adjustments before finalizing',
    );
  }

  return {
    basicMinor: input.basicSalaryMinor,
    allowancesMinor,
    overtimeMinor,
    bonusMinor,
    additionsMinor,
    grossMinor,
    unpaidLeaveMinor,
    absenceMinor,
    lateMinor,
    otherDeductionsMinor,
    deductionsMinor,
    netMinor,
    lines,
    references,
    snapshot: {
      calculationVersion: 1,
      policy,
      attendance: {
        absenceDays,
        overtimeMinutes,
        lateMinutes,
        earlyDepartureMinutes: earlyMinutes,
      },
      leave: {
        unpaidDays,
        paidDays,
        leaveIds: input.leaves.map((leave) => leave.id),
      },
      salaryComponentIds: input.salaryComponents.map((component) => component.id),
      adjustmentIds: input.adjustments.map((adjustment) => adjustment.id),
      generatedAt: new Date().toISOString(),
    },
  };
}
