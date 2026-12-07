import 'server-only';
import type { z } from 'zod';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { convertToBaseMinor, type FinanceRoundingMode } from '../finance/money';
import type { payrollPeriodActionSchema, payrollPeriodCreateSchema } from './schemas';
import { calculatePayroll, type AdjustmentInput } from './calculation';
import { createPayslipForEntry } from './payslips';
import { getEffectiveSalary } from './salaries';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  getCurrencyMetadata,
  getOrganization,
  getPayrollPeriod,
  getPayrollSetting,
  monthBounds,
  nextPayrollNumber,
  pageParams,
  payrollError,
  recordPayrollAudit,
  requireBranch,
} from './shared';
import { PAYROLL_AUDIT_ACTIONS, PAYROLL_PERMISSIONS } from './constants';

type PeriodCreateInput = z.infer<typeof payrollPeriodCreateSchema>;
type PeriodActionInput = z.infer<typeof payrollPeriodActionSchema>;

function requirePeriodView(context: AuthContext): void {
  if (
    !hasPermission(context, PAYROLL_PERMISSIONS.review) &&
    !hasPermission(context, PAYROLL_PERMISSIONS.dashboardView) &&
    !hasPermission(context, PAYROLL_PERMISSIONS.process)
  ) {
    throw payrollError(403, 'forbidden', 'You cannot view payroll periods');
  }
}

async function recordPeriodEvent(
  client: Prisma.TransactionClient,
  context: AuthContext,
  period: { id: string; organizationId: string; branchId: string },
  fromStatus: string | null,
  toStatus: string,
  reason: string | null,
) {
  await client.payrollPeriodEvent.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: period.branchId,
      periodId: period.id,
      fromStatus,
      toStatus,
      reason,
      actorId: context.user.id,
    },
  });
}

async function updatePeriodWithVersion(
  tx: Prisma.TransactionClient,
  period: {
    id: string;
    organizationId: string;
    version: number;
    status: string;
  },
  data: Prisma.PayrollPeriodUpdateManyMutationInput,
) {
  const result = await tx.payrollPeriod.updateMany({
    where: {
      id: period.id,
      organizationId: period.organizationId,
      version: period.version,
      status: period.status,
    },
    data: { ...data, version: { increment: 1 } },
  });
  if (result.count !== 1) {
    throw payrollError(
      409,
      'concurrent_update',
      'Payroll period was changed by another user; reload and retry',
    );
  }
  return tx.payrollPeriod.findUniqueOrThrow({ where: { id: period.id } });
}

export async function listPayrollPeriods(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  requirePeriodView(context);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { status: query.status } : {}),
  };
  const [periods, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payrollPeriod.findMany({
        where,
        include: { branch: true, _count: { select: { entries: true, payslips: true } } },
        orderBy: [{ startDate: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.payrollPeriod.count({ where })),
  ]);
  return { periods, total, page, pageSize };
}

export async function getPayrollPeriodDetail(context: AuthContext, periodId: string) {
  requirePeriodView(context);
  const period = await getPayrollPeriod(context, periodId);
  const [entries, adjustments, paymentBatches, payslips] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payrollEntry.findMany({
        where: {
          organizationId: context.user.organizationId,
          periodId: period.id,
          calculationVersion: period.calculationVersion,
        },
        include: {
          employee: { include: { department: true, jobTitle: true } },
          components: { orderBy: { sortOrder: 'asc' } },
          inputs: { orderBy: { referenceDate: 'asc' } },
          payslip: true,
          payments: true,
        },
        orderBy: { employee: { employeeNumber: 'asc' } },
      }),
    ),
    withSqliteRetry(() =>
      prisma.payrollAdjustment.findMany({
        where: { organizationId: context.user.organizationId, periodId: period.id },
        include: {
          employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
          component: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.payrollPaymentBatch.findMany({
        where: { organizationId: context.user.organizationId, periodId: period.id },
        include: { payments: true },
        orderBy: { createdAt: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.payslip.findMany({
        where: { organizationId: context.user.organizationId, periodId: period.id },
        include: {
          employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        },
        orderBy: { generatedAt: 'desc' },
      }),
    ),
  ]);
  return { period, entries, adjustments, paymentBatches, payslips };
}

export async function createPayrollPeriod(context: AuthContext, input: PeriodCreateInput) {
  assertPermission(context, PAYROLL_PERMISSIONS.process);
  await requireBranch(context, input.branchId);
  const setting = await getPayrollSetting(context, input.branchId);
  const currencyCode = input.currencyCode ?? setting.defaultCurrencyCode;
  await getCurrencyMetadata(prisma, context.user.organizationId, currencyCode);
  const bounds = monthBounds(input.periodKey);
  const paymentDate = dateOnly(input.paymentDate);
  const cutoffDate = input.cutoffDate ? dateOnly(input.cutoffDate) : bounds.end;
  if (cutoffDate < bounds.start || cutoffDate > bounds.end) {
    throw payrollError(400, 'invalid_cutoff', 'Cutoff date must fall inside the payroll period');
  }
  if (paymentDate < bounds.start) {
    throw payrollError(400, 'invalid_payment_date', 'Payment date cannot precede the period');
  }
  const overlapping = await withSqliteRetry(() =>
    prisma.payrollPeriod.findFirst({
      where: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        status: { not: 'CANCELLED' },
        startDate: { lte: bounds.end },
        endDate: { gte: bounds.start },
      },
    }),
  );
  if (overlapping) {
    throw payrollError(409, 'overlapping_period', 'A payroll period already covers this month');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const code =
        input.code ??
        (await nextPayrollNumber(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          type: 'PERIOD',
          prefix: setting.payrollPrefix,
          padding: 5,
        }));
      const period = await tx.payrollPeriod.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          code,
          periodKey: input.periodKey,
          frequency: setting.payrollFrequency,
          startDate: bounds.start,
          endDate: bounds.end,
          paymentDate,
          cutoffDate,
          currencyCode,
          status: 'DRAFT',
          createdBy: context.user.id,
          notes: input.notes ?? null,
        },
        include: { branch: true },
      });
      await recordPeriodEvent(tx, context, period, null, 'DRAFT', 'Payroll period created');
      await recordPayrollAudit(tx, {
        context,
        branchId: period.branchId,
        action: PAYROLL_AUDIT_ACTIONS.periodCreated,
        entityType: 'payroll_period',
        entityId: period.id,
        details: { code: period.code, periodKey: period.periodKey, currencyCode },
      });
      return period;
    }),
  );
}

async function eligibleEmployees(context: AuthContext, branchId: string, periodEnd: Date) {
  const employees = await withSqliteRetry(() =>
    prisma.hrEmployee.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId,
        isActive: true,
        hireDate: { lte: periodEnd },
      },
      include: { employmentStatus: true, department: true, jobTitle: true },
      orderBy: { employeeNumber: 'asc' },
    }),
  );
  return employees.filter((employee) => employee.employmentStatus.category !== 'SEPARATED');
}

export async function generatePayroll(context: AuthContext, periodId: string) {
  assertPermission(context, PAYROLL_PERMISSIONS.process);
  const period = await getPayrollPeriod(context, periodId);
  if (!['DRAFT', 'RETURNED'].includes(period.status)) {
    throw payrollError(
      409,
      'period_not_editable',
      'Payroll can only be generated for a draft period',
    );
  }
  const setting = await getPayrollSetting(context, period.branchId);
  const organization = await getOrganization(prisma, context.user.organizationId);
  const currency = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    period.currencyCode,
  );
  const baseCurrency = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    organization.baseCurrencyCode,
  );
  const employees = await eligibleEmployees(context, period.branchId, period.endDate);
  type AttendanceRow = Prisma.HrStaffAttendanceGetPayload<Record<string, never>>;
  type LeaveRow = Prisma.HrLeaveRequestGetPayload<{ include: { leaveType: true } }>;
  type AdjustmentRow = Prisma.PayrollAdjustmentGetPayload<{ include: { component: true } }>;
  const prepared: Array<{
    employee: (typeof employees)[number];
    salary: NonNullable<Awaited<ReturnType<typeof getEffectiveSalary>>>;
    attendance: AttendanceRow[];
    leaves: LeaveRow[];
    adjustments: AdjustmentRow[];
  }> = [];
  for (const employee of employees) {
    const salary = await getEffectiveSalary(context, employee.id, period.startDate, period.endDate);
    if (!salary) continue;
    if (salary.currencyCode !== period.currencyCode) {
      throw payrollError(
        409,
        'salary_currency_mismatch',
        `Salary currency for employee ${employee.employeeNumber} does not match the payroll currency`,
      );
    }
    const [attendance, leaves, adjustments] = await Promise.all([
      withSqliteRetry(() =>
        prisma.hrStaffAttendance.findMany({
          where: {
            organizationId: context.user.organizationId,
            employeeId: employee.id,
            attendanceDate: { gte: period.startDate, lte: period.endDate },
          },
          orderBy: { attendanceDate: 'asc' },
        }),
      ),
      withSqliteRetry(() =>
        prisma.hrLeaveRequest.findMany({
          where: {
            organizationId: context.user.organizationId,
            employeeId: employee.id,
            status: 'APPROVED',
            startDate: { lte: period.endDate },
            endDate: { gte: period.startDate },
          },
          include: { leaveType: true },
          orderBy: { startDate: 'asc' },
        }),
      ),
      withSqliteRetry(() =>
        prisma.payrollAdjustment.findMany({
          where: {
            organizationId: context.user.organizationId,
            periodId: period.id,
            employeeId: employee.id,
            status: 'APPROVED',
          },
          include: { component: true },
          orderBy: { createdAt: 'asc' },
        }),
      ),
    ]);
    prepared.push({ employee, salary, attendance, leaves, adjustments });
  }
  if (prepared.length === 0) {
    throw payrollError(
      409,
      'no_eligible_employees',
      'No active employee has a salary assignment covering this period',
    );
  }

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const current = await tx.payrollPeriod.findFirst({
        where: { id: period.id, organizationId: context.user.organizationId },
      });
      if (!current || !['DRAFT', 'RETURNED'].includes(current.status)) {
        throw payrollError(409, 'period_not_editable', 'Payroll period is not editable');
      }
      const nextVersion = current.calculationVersion + 1;
      const reserved = await tx.payrollPeriod.updateMany({
        where: {
          id: current.id,
          organizationId: context.user.organizationId,
          version: current.version,
          status: current.status,
        },
        data: {
          status: 'DRAFT',
          calculationVersion: nextVersion,
          version: { increment: 1 },
        },
      });
      if (reserved.count !== 1) {
        throw payrollError(
          409,
          'concurrent_update',
          'Payroll period was changed by another user; reload and retry',
        );
      }
      await tx.payrollAdjustment.updateMany({
        where: {
          organizationId: context.user.organizationId,
          periodId: period.id,
          status: 'APPLIED',
        },
        data: { status: 'APPROVED', appliedEntryId: null },
      });
      await tx.payrollEntry.deleteMany({
        where: {
          organizationId: context.user.organizationId,
          periodId: period.id,
          status: 'CALCULATED',
        },
      });
      const snapshot = await tx.exchangeRateSnapshot.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: period.branchId,
          baseCurrencyCode: organization.baseCurrencyCode,
          quoteCurrencyCode: period.currencyCode,
          rate:
            period.currencyCode === organization.baseCurrencyCode
              ? '1'
              : await (async () => {
                  const rate = await tx.exchangeRate.findFirst({
                    where: {
                      organizationId: context.user.organizationId,
                      baseCurrencyCode: organization.baseCurrencyCode,
                      quoteCurrencyCode: period.currencyCode,
                      effectiveFrom: { lte: period.paymentDate },
                      OR: [{ effectiveTo: null }, { effectiveTo: { gte: period.paymentDate } }],
                    },
                    orderBy: { effectiveFrom: 'desc' },
                  });
                  if (!rate) {
                    throw payrollError(
                      400,
                      'exchange_rate_missing',
                      'No effective exchange rate is configured for the payroll payment date',
                    );
                  }
                  return rate.rate;
                })(),
          effectiveDate: period.paymentDate,
          sourceType: period.currencyCode === organization.baseCurrencyCode ? 'BASE' : 'CONFIGURED',
          capturedBy: context.user.id,
        },
      });
      let grossMinor = 0;
      let deductionsMinor = 0;
      let netMinor = 0;
      let baseGrossMinor = 0;
      let baseDeductionsMinor = 0;
      let baseNetMinor = 0;
      let createdCount = 0;
      for (const item of prepared) {
        const adjustments: AdjustmentInput[] = item.adjustments.map((adjustment) => ({
          id: adjustment.id,
          adjustmentType: adjustment.adjustmentType as AdjustmentInput['adjustmentType'],
          amountMinor: adjustment.amountMinor,
          componentId: adjustment.componentId,
          componentCode: adjustment.component?.code ?? null,
          componentNameEn: adjustment.component?.nameEn ?? null,
          componentNameAr: adjustment.component?.nameAr ?? null,
          reason: adjustment.reason,
        }));
        const calculation = calculatePayroll({
          periodStart: period.startDate,
          periodEnd: period.endDate,
          basicSalaryMinor: item.salary.basicSalaryMinor,
          salaryComponents: item.salary.components.map((component) => ({
            id: component.id,
            componentId: component.componentId,
            code: component.code,
            nameEn: component.nameEn,
            nameAr: component.nameAr,
            componentType: component.componentType as Parameters<
              typeof calculatePayroll
            >[0]['salaryComponents'][number]['componentType'],
            calculationMethod: component.calculationMethod,
            amountMinor: component.amountMinor,
            rateBasisPoints: component.rateBasisPoints,
            sortOrder: component.sortOrder,
          })),
          attendance: item.attendance.map((record) => ({
            id: record.id,
            attendanceDate: record.attendanceDate,
            status: record.status,
            lateMinutes: record.lateMinutes,
            earlyDepartureMinutes: record.earlyDepartureMinutes,
            overtimeMinutes: record.overtimeMinutes,
          })),
          leaves: item.leaves.map((leave) => ({
            id: leave.id,
            startDate: leave.startDate,
            endDate: leave.endDate,
            days: leave.days,
            isPaid: leave.leaveType.isPaid,
            leaveTypeNameEn: leave.leaveType.nameEn,
            leaveTypeNameAr: leave.leaveType.nameAr,
          })),
          adjustments,
          policy: {
            workingDaysPerMonth: setting.workingDaysPerMonth,
            workingHoursPerDay: setting.workingHoursPerDay,
            roundingMode: setting.roundingMode as FinanceRoundingMode,
            deductUnpaidLeave: setting.deductUnpaidLeave,
            unpaidLeaveDeductionBasisPoints: setting.unpaidLeaveDeductionBasisPoints,
            deductAbsence: setting.deductAbsence,
            absenceDeductionBasisPoints: setting.absenceDeductionBasisPoints,
            deductLateMinutes: setting.deductLateMinutes,
            lateDeductionPerMinuteMinor: setting.lateDeductionPerMinuteMinor,
            deductEarlyDeparture: setting.deductEarlyDeparture,
            earlyDeductionPerMinuteMinor: setting.earlyDeductionPerMinuteMinor,
            overtimeEnabled: setting.overtimeEnabled,
            overtimeRateBasisPoints: setting.overtimeRateBasisPoints,
          },
        });
        let baseBasicMinor = 0;
        let baseAllowancesMinor = 0;
        let baseOvertimeMinor = 0;
        let baseBonusMinor = 0;
        let baseAdditionsMinor = 0;
        let baseUnpaidLeaveMinor = 0;
        let baseAbsenceMinor = 0;
        let baseLateMinor = 0;
        let baseOtherDeductionsMinor = 0;
        const componentRows = calculation.lines.map((line) => {
          const baseAmountMinor = convertToBaseMinor({
            amountMinor: line.amountMinor,
            rate: snapshot.rate,
            transactionPrecision: currency.precision,
            basePrecision: baseCurrency.precision,
            roundingMode: setting.roundingMode as FinanceRoundingMode,
          });
          if (line.componentType === 'BASIC') baseBasicMinor += baseAmountMinor;
          else if (
            line.componentType === 'FIXED_ALLOWANCE' ||
            line.componentType === 'VARIABLE_EARNING'
          )
            baseAllowancesMinor += baseAmountMinor;
          else if (line.componentType === 'OVERTIME') baseOvertimeMinor += baseAmountMinor;
          else if (line.componentType === 'BONUS') baseBonusMinor += baseAmountMinor;
          else if (line.componentType === 'ADJUSTMENT') baseAdditionsMinor += baseAmountMinor;
          else if (line.componentType === 'UNPAID_LEAVE') baseUnpaidLeaveMinor += baseAmountMinor;
          else if (line.componentType === 'ABSENCE') baseAbsenceMinor += baseAmountMinor;
          else if (line.lineKey === 'ATTENDANCE:LATE' || line.lineKey === 'ATTENDANCE:EARLY')
            baseLateMinor += baseAmountMinor;
          else if (line.componentType === 'DEDUCTION') baseOtherDeductionsMinor += baseAmountMinor;
          return {
            componentId: line.componentId,
            lineKey: line.lineKey,
            code: line.code,
            nameEn: line.nameEn,
            nameAr: line.nameAr,
            componentType: line.componentType,
            amountMinor: line.amountMinor,
            baseAmountMinor,
            sourceType: line.sourceType,
            sourceReference: line.sourceReference,
            sortOrder: line.sortOrder,
          };
        });
        const baseGross =
          baseBasicMinor +
          baseAllowancesMinor +
          baseOvertimeMinor +
          baseBonusMinor +
          baseAdditionsMinor;
        const baseDeductions =
          baseUnpaidLeaveMinor + baseAbsenceMinor + baseLateMinor + baseOtherDeductionsMinor;
        const baseNet = Math.max(0, baseGross - baseDeductions);
        const entry = await tx.payrollEntry.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: period.branchId,
            periodId: period.id,
            employeeId: item.employee.id,
            salaryId: item.salary.id,
            currencyCode: period.currencyCode,
            exchangeRateSnapshotId: snapshot.id,
            exchangeRate: snapshot.rate,
            baseCurrencyCode: organization.baseCurrencyCode,
            basicMinor: calculation.basicMinor,
            allowancesMinor: calculation.allowancesMinor,
            overtimeMinor: calculation.overtimeMinor,
            bonusMinor: calculation.bonusMinor,
            additionsMinor: calculation.additionsMinor,
            grossMinor: calculation.grossMinor,
            unpaidLeaveMinor: calculation.unpaidLeaveMinor,
            absenceMinor: calculation.absenceMinor,
            lateMinor: calculation.lateMinor,
            otherDeductionsMinor: calculation.otherDeductionsMinor,
            deductionsMinor: calculation.deductionsMinor,
            netMinor: calculation.netMinor,
            baseBasicMinor,
            baseAllowancesMinor,
            baseOvertimeMinor,
            baseBonusMinor,
            baseAdditionsMinor,
            baseGrossMinor: baseGross,
            baseUnpaidLeaveMinor,
            baseAbsenceMinor,
            baseLateMinor,
            baseOtherDeductionsMinor,
            baseDeductionsMinor: baseDeductions,
            baseNetMinor: baseNet,
            status: 'CALCULATED',
            calculationVersion: nextVersion,
            calculationSnapshot: JSON.stringify({
              ...calculation.snapshot,
              lines: calculation.lines,
              references: calculation.references,
              periodId: period.id,
              employeeId: item.employee.id,
              salaryId: item.salary.id,
              exchangeRate: snapshot.rate,
              currencyCode: period.currencyCode,
              baseCurrencyCode: organization.baseCurrencyCode,
            }),
            calculatedAt: new Date(),
            createdBy: context.user.id,
            components: { create: componentRows },
            inputs: {
              create: calculation.references.map((reference) => ({
                sourceType: reference.sourceType,
                sourceId: reference.sourceId,
                referenceDate: reference.referenceDate,
                quantity: reference.quantity,
                unit: reference.unit,
                notes: reference.notes,
              })),
            },
          },
        });
        for (const adjustment of item.adjustments) {
          await tx.payrollAdjustment.update({
            where: { id: adjustment.id },
            data: { status: 'APPLIED', appliedEntryId: entry.id, updatedBy: context.user.id },
          });
          await recordPayrollAudit(tx, {
            context,
            branchId: period.branchId,
            action: PAYROLL_AUDIT_ACTIONS.adjustmentApplied,
            entityType: 'payroll_adjustment',
            entityId: adjustment.id,
            details: { entryId: entry.id, amountMinor: adjustment.amountMinor },
          });
        }
        createdCount += 1;
        grossMinor += calculation.grossMinor;
        deductionsMinor += calculation.deductionsMinor;
        netMinor += calculation.netMinor;
        baseGrossMinor += baseGross;
        baseDeductionsMinor += baseDeductions;
        baseNetMinor += baseNet;
      }
      const updated = await tx.payrollPeriod.update({
        where: { id: period.id },
        data: {
          employeeCount: createdCount,
          grossMinor,
          deductionsMinor,
          netMinor,
          baseGrossMinor,
          baseDeductionsMinor,
          baseNetMinor,
        },
        include: { branch: true },
      });
      await recordPeriodEvent(
        tx,
        context,
        period,
        period.status,
        'DRAFT',
        `Payroll calculated with ${createdCount} employee entries`,
      );
      await recordPayrollAudit(tx, {
        context,
        branchId: period.branchId,
        action: PAYROLL_AUDIT_ACTIONS.periodCalculated,
        entityType: 'payroll_period',
        entityId: period.id,
        details: { employeeCount: createdCount, grossMinor, deductionsMinor, netMinor },
      });
      return {
        period: updated,
        employeeCount: createdCount,
        grossMinor,
        deductionsMinor,
        netMinor,
      };
    }),
  );
}

export async function transitionPayrollPeriod(
  context: AuthContext,
  periodId: string,
  input: PeriodActionInput,
) {
  if (input.action === 'GENERATE') {
    return generatePayroll(context, periodId);
  }
  const period = await getPayrollPeriod(context, periodId);
  const setting = await getPayrollSetting(context, period.branchId);
  if (input.action === 'SUBMIT') {
    assertPermission(context, PAYROLL_PERMISSIONS.process);
    if (!['DRAFT', 'RETURNED'].includes(period.status)) {
      throw payrollError(409, 'invalid_transition', 'Payroll cannot be submitted from this status');
    }
    const entries = await withSqliteRetry(() =>
      prisma.payrollEntry.count({
        where: {
          organizationId: context.user.organizationId,
          periodId: period.id,
          calculationVersion: period.calculationVersion,
        },
      }),
    );
    if (entries === 0) {
      throw payrollError(409, 'no_entries', 'Generate payroll before submitting it');
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await updatePeriodWithVersion(tx, period, {
          status: 'UNDER_REVIEW',
          submittedBy: context.user.id,
          submittedAt: new Date(),
        });
        await recordPeriodEvent(
          tx,
          context,
          period,
          period.status,
          'UNDER_REVIEW',
          input.reason ?? null,
        );
        await recordPayrollAudit(tx, {
          context,
          branchId: period.branchId,
          action: PAYROLL_AUDIT_ACTIONS.periodSubmitted,
          entityType: 'payroll_period',
          entityId: period.id,
        });
        return updated;
      }),
    );
  }
  if (input.action === 'APPROVE') {
    assertPermission(context, PAYROLL_PERMISSIONS.approve);
    if (period.status !== 'UNDER_REVIEW') {
      throw payrollError(409, 'invalid_transition', 'Only a payroll under review can be approved');
    }
    if (
      setting.requireSeparateApprover &&
      (period.createdBy === context.user.id || period.submittedBy === context.user.id)
    ) {
      throw payrollError(
        409,
        'separation_of_duties',
        'A different user must approve payroll when separation of duties is enabled',
      );
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await updatePeriodWithVersion(tx, period, {
          status: 'APPROVED',
          approvedBy: context.user.id,
          approvedAt: new Date(),
        });
        await recordPeriodEvent(
          tx,
          context,
          period,
          period.status,
          'APPROVED',
          input.reason ?? null,
        );
        await recordPayrollAudit(tx, {
          context,
          branchId: period.branchId,
          action: PAYROLL_AUDIT_ACTIONS.periodApproved,
          entityType: 'payroll_period',
          entityId: period.id,
        });
        return updated;
      }),
    );
  }
  if (input.action === 'RETURN') {
    assertPermission(context, PAYROLL_PERMISSIONS.approve);
    if (!['UNDER_REVIEW', 'APPROVED'].includes(period.status)) {
      throw payrollError(409, 'invalid_transition', 'Payroll cannot be returned from this status');
    }
    if (!input.reason) throw payrollError(400, 'reason_required', 'A return reason is required');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await updatePeriodWithVersion(tx, period, { status: 'RETURNED' });
        await recordPeriodEvent(
          tx,
          context,
          period,
          period.status,
          'RETURNED',
          input.reason ?? null,
        );
        await recordPayrollAudit(tx, {
          context,
          branchId: period.branchId,
          action: PAYROLL_AUDIT_ACTIONS.periodReturned,
          entityType: 'payroll_period',
          entityId: period.id,
          details: { reason: input.reason },
        });
        return updated;
      }),
    );
  }
  if (input.action === 'FINALIZE') {
    assertPermission(context, PAYROLL_PERMISSIONS.finalize);
    if (period.status !== 'APPROVED') {
      throw payrollError(409, 'invalid_transition', 'Only an approved payroll can be finalized');
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const entries = await tx.payrollEntry.findMany({
          where: {
            organizationId: context.user.organizationId,
            periodId: period.id,
            calculationVersion: period.calculationVersion,
            status: 'CALCULATED',
          },
        });
        if (entries.length === 0) {
          throw payrollError(409, 'no_entries', 'No calculated payroll entries were found');
        }
        const updated = await updatePeriodWithVersion(tx, period, {
          status: 'FINALIZED',
          finalizedBy: context.user.id,
          finalizedAt: new Date(),
        });
        for (const entry of entries) {
          await tx.payrollEntry.update({
            where: { id: entry.id },
            data: { status: 'FINALIZED', updatedBy: context.user.id },
          });
          await createPayslipForEntry(tx, context, period, entry, setting.payslipPrefix);
        }
        await recordPeriodEvent(
          tx,
          context,
          period,
          period.status,
          'FINALIZED',
          input.reason ?? null,
        );
        await recordPayrollAudit(tx, {
          context,
          branchId: period.branchId,
          action: PAYROLL_AUDIT_ACTIONS.periodFinalized,
          entityType: 'payroll_period',
          entityId: period.id,
          details: { employeeCount: entries.length },
        });
        return updated;
      }),
    );
  }
  if (input.action === 'REOPEN') {
    assertPermission(context, PAYROLL_PERMISSIONS.reopen);
    if (!['FINALIZED', 'PAYMENT_IN_PROGRESS'].includes(period.status)) {
      throw payrollError(409, 'invalid_transition', 'Only a finalized payroll can be reopened');
    }
    if (!setting.allowReopen) {
      throw payrollError(409, 'reopen_disabled', 'Payroll reopening is disabled for this branch');
    }
    if (!input.reason) throw payrollError(400, 'reason_required', 'A reopen reason is required');
    const activeBatch = await withSqliteRetry(() =>
      prisma.payrollPaymentBatch.findFirst({
        where: {
          organizationId: context.user.organizationId,
          periodId: period.id,
          status: 'INITIATED',
        },
      }),
    );
    if (activeBatch) {
      throw payrollError(
        409,
        'payment_batch_active',
        'Cancel the initiated payment batch before reopening payroll',
      );
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await updatePeriodWithVersion(tx, period, {
          status: 'RETURNED',
          reopenReason: input.reason,
          calculationVersion: { increment: 1 },
        });
        await tx.payrollEntry.updateMany({
          where: {
            organizationId: context.user.organizationId,
            periodId: period.id,
            status: 'FINALIZED',
          },
          data: { status: 'SUPERSEDED', updatedBy: context.user.id },
        });
        const payslips = await tx.payslip.findMany({
          where: {
            organizationId: context.user.organizationId,
            periodId: period.id,
            status: { in: ['GENERATED', 'REPRINTED'] },
          },
        });
        for (const payslip of payslips) {
          await tx.payslip.update({
            where: { id: payslip.id },
            data: { status: 'SUPERSEDED', cancelReason: input.reason, cancelledAt: new Date() },
          });
          await tx.payslipEvent.create({
            data: {
              organizationId: context.user.organizationId,
              branchId: payslip.branchId,
              payslipId: payslip.id,
              action: 'SUPERSEDED',
              actorId: context.user.id,
              reason: input.reason,
            },
          });
          await recordPayrollAudit(tx, {
            context,
            branchId: payslip.branchId,
            action: PAYROLL_AUDIT_ACTIONS.payslipSuperseded,
            entityType: 'payslip',
            entityId: payslip.id,
            details: { reason: input.reason },
          });
        }
        await recordPeriodEvent(
          tx,
          context,
          period,
          period.status,
          'RETURNED',
          input.reason ?? null,
        );
        await recordPayrollAudit(tx, {
          context,
          branchId: period.branchId,
          action: PAYROLL_AUDIT_ACTIONS.periodReopened,
          entityType: 'payroll_period',
          entityId: period.id,
          details: { reason: input.reason, supersededPayslips: payslips.length },
        });
        return updated;
      }),
    );
  }
  if (input.action === 'CANCEL') {
    assertPermission(context, PAYROLL_PERMISSIONS.process);
    if (!['DRAFT', 'RETURNED', 'UNDER_REVIEW'].includes(period.status)) {
      throw payrollError(409, 'invalid_transition', 'Payroll cannot be cancelled from this status');
    }
    if (!input.reason)
      throw payrollError(400, 'reason_required', 'A cancellation reason is required');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await updatePeriodWithVersion(tx, period, {
          status: 'CANCELLED',
          cancelReason: input.reason,
        });
        await recordPeriodEvent(
          tx,
          context,
          period,
          period.status,
          'CANCELLED',
          input.reason ?? null,
        );
        await recordPayrollAudit(tx, {
          context,
          branchId: period.branchId,
          action: PAYROLL_AUDIT_ACTIONS.periodCancelled,
          entityType: 'payroll_period',
          entityId: period.id,
          details: { reason: input.reason },
        });
        return updated;
      }),
    );
  }
  throw payrollError(400, 'invalid_action', 'Unsupported payroll action');
}
