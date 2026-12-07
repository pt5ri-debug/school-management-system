import 'server-only';
import type { z } from 'zod';
import { fromMinorUnits } from '@sms/shared';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { payrollReportQuerySchema } from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  dateRangeFilter,
  payrollError,
  requireBranch,
} from './shared';
import { PAYROLL_PERMISSIONS } from './constants';

type ReportQuery = z.infer<typeof payrollReportQuerySchema>;

export interface PayrollReportResult {
  report: string;
  generatedAt: string;
  columns: string[];
  rows: Array<Record<string, string | number | null>>;
}

async function currencyPrecisions(context: AuthContext): Promise<Map<string, number>> {
  const currencies = await withSqliteRetry(() =>
    prisma.organizationCurrency.findMany({
      where: { organizationId: context.user.organizationId, isEnabled: true },
      include: { currency: true },
    }),
  );
  return new Map(
    currencies.map((currency) => [
      currency.currencyCode,
      currency.precisionOverride ?? currency.currency.minorUnits,
    ]),
  );
}

function money(minor: number, currencyCode: string, precisions: Map<string, number>): string {
  return fromMinorUnits(BigInt(minor), precisions.get(currencyCode) ?? 2);
}

export async function generatePayrollReport(
  context: AuthContext,
  query: ReportQuery,
): Promise<PayrollReportResult> {
  assertPermission(context, PAYROLL_PERMISSIONS.reportView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const precisions = await currencyPrecisions(context);
  const generatedAt = new Date().toISOString();
  const entryWhere = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.employeeId ? { employeeId: query.employeeId } : {}),
    ...(query.periodId ? { periodId: query.periodId } : {}),
    ...(query.departmentId ? { employee: { departmentId: query.departmentId } } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(dateRangeFilter(query.from, query.to)
      ? { period: { startDate: dateRangeFilter(query.from, query.to) } }
      : {}),
  };
  const entryInclude = {
    employee: { include: { department: true, jobTitle: true, branch: true } },
    period: true,
    components: { orderBy: { sortOrder: 'asc' as const } },
  } as const;

  switch (query.report) {
    case 'PAYROLL_SUMMARY': {
      const periods = await withSqliteRetry(() =>
        prisma.payrollPeriod.findMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: { in: branchIds },
            ...(query.status ? { status: query.status } : {}),
            ...(query.periodId ? { id: query.periodId } : {}),
            ...(dateRangeFilter(query.from, query.to)
              ? { startDate: dateRangeFilter(query.from, query.to) }
              : {}),
          },
          include: { branch: true },
          orderBy: { startDate: 'desc' },
          take: 5000,
        }),
      );
      return {
        report: query.report,
        generatedAt,
        columns: [
          'periodCode',
          'periodKey',
          'branch',
          'status',
          'currency',
          'employeeCount',
          'gross',
          'deductions',
          'net',
          'baseGross',
          'baseNet',
        ],
        rows: periods.map((period) => ({
          periodCode: period.code,
          periodKey: period.periodKey,
          branch: period.branch.nameEn,
          status: period.status,
          currency: period.currencyCode,
          employeeCount: period.employeeCount,
          gross: money(period.grossMinor, period.currencyCode, precisions),
          deductions: money(period.deductionsMinor, period.currencyCode, precisions),
          net: money(period.netMinor, period.currencyCode, precisions),
          baseGross: money(period.baseGrossMinor, period.currencyCode, precisions),
          baseNet: money(period.baseNetMinor, period.currencyCode, precisions),
        })),
      };
    }
    case 'PAYROLL_BY_BRANCH': {
      const entries = await withSqliteRetry(() =>
        prisma.payrollEntry.findMany({
          where: entryWhere,
          include: entryInclude,
          take: 5000,
        }),
      );
      const groups = new Map<
        string,
        {
          branch: string;
          currency: string;
          gross: number;
          deductions: number;
          net: number;
          count: number;
        }
      >();
      for (const entry of entries) {
        const key = `${entry.branchId}:${entry.currencyCode}`;
        const current = groups.get(key) ?? {
          branch: entry.employee.branch.nameEn,
          currency: entry.currencyCode,
          gross: 0,
          deductions: 0,
          net: 0,
          count: 0,
        };
        current.gross += entry.grossMinor;
        current.deductions += entry.deductionsMinor;
        current.net += entry.netMinor;
        current.count += 1;
        groups.set(key, current);
      }
      return {
        report: query.report,
        generatedAt,
        columns: ['branch', 'currency', 'employees', 'gross', 'deductions', 'net'],
        rows: [...groups.values()].map((group) => ({
          branch: group.branch,
          currency: group.currency,
          employees: group.count,
          gross: money(group.gross, group.currency, precisions),
          deductions: money(group.deductions, group.currency, precisions),
          net: money(group.net, group.currency, precisions),
        })),
      };
    }
    case 'PAYROLL_BY_DEPARTMENT': {
      const entries = await withSqliteRetry(() =>
        prisma.payrollEntry.findMany({
          where: entryWhere,
          include: entryInclude,
          take: 5000,
        }),
      );
      const groups = new Map<
        string,
        { department: string; currency: string; gross: number; net: number; count: number }
      >();
      for (const entry of entries) {
        const name = entry.employee.department?.nameEn ?? 'Unassigned';
        const key = `${name}:${entry.currencyCode}`;
        const current = groups.get(key) ?? {
          department: name,
          currency: entry.currencyCode,
          gross: 0,
          net: 0,
          count: 0,
        };
        current.gross += entry.grossMinor;
        current.net += entry.netMinor;
        current.count += 1;
        groups.set(key, current);
      }
      return {
        report: query.report,
        generatedAt,
        columns: ['department', 'currency', 'employees', 'gross', 'net'],
        rows: [...groups.values()].map((group) => ({
          department: group.department,
          currency: group.currency,
          employees: group.count,
          gross: money(group.gross, group.currency, precisions),
          net: money(group.net, group.currency, precisions),
        })),
      };
    }
    case 'PAYROLL_BY_EMPLOYEE':
    case 'GROSS_SALARY':
    case 'NET_SALARY':
    case 'UNPAID_PAYROLL': {
      const entries = await withSqliteRetry(() =>
        prisma.payrollEntry.findMany({
          where: {
            ...entryWhere,
            ...(query.report === 'UNPAID_PAYROLL'
              ? { OR: [{ unpaidLeaveMinor: { gt: 0 } }, { absenceMinor: { gt: 0 } }] }
              : {}),
          },
          include: entryInclude,
          orderBy: [{ periodId: 'desc' }, { employeeId: 'asc' }],
          take: 5000,
        }),
      );
      return {
        report: query.report,
        generatedAt,
        columns: [
          'periodCode',
          'employeeNumber',
          'employee',
          'department',
          'jobTitle',
          'currency',
          'basic',
          'allowances',
          'overtime',
          'bonus',
          'additions',
          'gross',
          'unpaidLeave',
          'absence',
          'late',
          'otherDeductions',
          'deductions',
          'net',
          'status',
        ],
        rows: entries.map((entry) => ({
          periodCode: entry.period.code,
          employeeNumber: entry.employee.employeeNumber,
          employee: entry.employee.nameEn,
          department: entry.employee.department?.nameEn ?? null,
          jobTitle: entry.employee.jobTitle?.nameEn ?? null,
          currency: entry.currencyCode,
          basic: money(entry.basicMinor, entry.currencyCode, precisions),
          allowances: money(entry.allowancesMinor, entry.currencyCode, precisions),
          overtime: money(entry.overtimeMinor, entry.currencyCode, precisions),
          bonus: money(entry.bonusMinor, entry.currencyCode, precisions),
          additions: money(entry.additionsMinor, entry.currencyCode, precisions),
          gross: money(entry.grossMinor, entry.currencyCode, precisions),
          unpaidLeave: money(entry.unpaidLeaveMinor, entry.currencyCode, precisions),
          absence: money(entry.absenceMinor, entry.currencyCode, precisions),
          late: money(entry.lateMinor, entry.currencyCode, precisions),
          otherDeductions: money(entry.otherDeductionsMinor, entry.currencyCode, precisions),
          deductions: money(entry.deductionsMinor, entry.currencyCode, precisions),
          net: money(entry.netMinor, entry.currencyCode, precisions),
          status: entry.status,
        })),
      };
    }
    case 'ALLOWANCES':
    case 'DEDUCTIONS':
    case 'OVERTIME': {
      const types =
        query.report === 'ALLOWANCES'
          ? ['FIXED_ALLOWANCE', 'VARIABLE_EARNING']
          : query.report === 'DEDUCTIONS'
            ? ['DEDUCTION', 'UNPAID_LEAVE', 'ABSENCE']
            : ['OVERTIME'];
      const components = await withSqliteRetry(() =>
        prisma.payrollEntryComponent.findMany({
          where: {
            organizationId: context.user.organizationId,
            componentType: { in: types },
            entry: entryWhere,
          },
          include: {
            entry: {
              include: {
                employee: { include: { department: true, jobTitle: true } },
                period: true,
              },
            },
          },
          orderBy: [{ entryId: 'asc' }, { sortOrder: 'asc' }],
          take: 5000,
        }),
      );
      return {
        report: query.report,
        generatedAt,
        columns: [
          'periodCode',
          'employeeNumber',
          'employee',
          'department',
          'code',
          'name',
          'componentType',
          'amount',
          'currency',
        ],
        rows: components.map((component) => ({
          periodCode: component.entry.period.code,
          employeeNumber: component.entry.employee.employeeNumber,
          employee: component.entry.employee.nameEn,
          department: component.entry.employee.department?.nameEn ?? null,
          code: component.code,
          name: component.nameEn,
          componentType: component.componentType,
          amount: money(component.amountMinor, component.entry.currencyCode, precisions),
          currency: component.entry.currencyCode,
        })),
      };
    }
    case 'ADJUSTMENTS': {
      const adjustments = await withSqliteRetry(() =>
        prisma.payrollAdjustment.findMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: { in: branchIds },
            ...(query.employeeId ? { employeeId: query.employeeId } : {}),
            ...(query.periodId ? { periodId: query.periodId } : {}),
            ...(query.status ? { status: query.status } : {}),
          },
          include: {
            employee: { select: { employeeNumber: true, nameEn: true } },
            period: true,
            component: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 5000,
        }),
      );
      return {
        report: query.report,
        generatedAt,
        columns: [
          'periodCode',
          'employeeNumber',
          'employee',
          'adjustmentType',
          'component',
          'amount',
          'currency',
          'status',
          'reason',
          'requestedBy',
          'approvedBy',
        ],
        rows: adjustments.map((adjustment) => ({
          periodCode: adjustment.period.code,
          employeeNumber: adjustment.employee.employeeNumber,
          employee: adjustment.employee.nameEn,
          adjustmentType: adjustment.adjustmentType,
          component: adjustment.component?.nameEn ?? null,
          amount: money(adjustment.amountMinor, adjustment.currencyCode, precisions),
          currency: adjustment.currencyCode,
          status: adjustment.status,
          reason: adjustment.reason,
          requestedBy: adjustment.requestedBy,
          approvedBy: adjustment.approvedBy,
        })),
      };
    }
    case 'PAYMENT_STATUS': {
      const batches = await withSqliteRetry(() =>
        prisma.payrollPaymentBatch.findMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: { in: branchIds },
            ...(query.periodId ? { periodId: query.periodId } : {}),
            ...(query.paymentStatus ? { status: query.paymentStatus } : {}),
          },
          include: { period: true, payments: true },
          orderBy: { createdAt: 'desc' },
          take: 5000,
        }),
      );
      return {
        report: query.report,
        generatedAt,
        columns: [
          'batchNumber',
          'periodCode',
          'paymentDate',
          'currency',
          'total',
          'status',
          'paymentCount',
          'confirmedCount',
          'note',
        ],
        rows: batches.map((batch) => ({
          batchNumber: batch.batchNumber,
          periodCode: batch.period.code,
          paymentDate: batch.paymentDate.toISOString().slice(0, 10),
          currency: batch.currencyCode,
          total: money(batch.totalMinor, batch.currencyCode, precisions),
          status: batch.status,
          paymentCount: batch.payments.length,
          confirmedCount: batch.payments.filter((payment) => payment.status === 'CONFIRMED').length,
          note: 'Confirmation and finance ledger posting are deferred',
        })),
      };
    }
    case 'PAYROLL_HISTORY': {
      const periods = await withSqliteRetry(() =>
        prisma.payrollPeriod.findMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: { in: branchIds },
            ...(query.periodId ? { id: query.periodId } : {}),
            ...(dateRangeFilter(query.from, query.to)
              ? { startDate: dateRangeFilter(query.from, query.to) }
              : {}),
          },
          include: { branch: true },
          orderBy: { startDate: 'desc' },
          take: 5000,
        }),
      );
      return {
        report: query.report,
        generatedAt,
        columns: [
          'periodCode',
          'periodKey',
          'branch',
          'status',
          'paymentDate',
          'finalizedAt',
          'employeeCount',
          'net',
          'currency',
        ],
        rows: periods.map((period) => ({
          periodCode: period.code,
          periodKey: period.periodKey,
          branch: period.branch.nameEn,
          status: period.status,
          paymentDate: period.paymentDate.toISOString().slice(0, 10),
          finalizedAt: period.finalizedAt?.toISOString() ?? null,
          employeeCount: period.employeeCount,
          net: money(period.netMinor, period.currencyCode, precisions),
          currency: period.currencyCode,
        })),
      };
    }
    case 'SALARY_CHANGE_HISTORY': {
      const salaries = await withSqliteRetry(() =>
        prisma.employeeSalary.findMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: { in: branchIds },
            ...(query.employeeId ? { employeeId: query.employeeId } : {}),
            ...(dateRangeFilter(query.from, query.to)
              ? { effectiveFrom: dateRangeFilter(query.from, query.to) }
              : {}),
          },
          include: {
            employee: { select: { employeeNumber: true, nameEn: true } },
            structure: true,
          },
          orderBy: { effectiveFrom: 'desc' },
          take: 5000,
        }),
      );
      return {
        report: query.report,
        generatedAt,
        columns: [
          'employeeNumber',
          'employee',
          'structure',
          'currency',
          'basic',
          'effectiveFrom',
          'effectiveTo',
          'status',
          'reason',
          'approvedBy',
        ],
        rows: salaries.map((salary) => ({
          employeeNumber: salary.employee.employeeNumber,
          employee: salary.employee.nameEn,
          structure: salary.structure?.nameEn ?? null,
          currency: salary.currencyCode,
          basic: money(salary.basicSalaryMinor, salary.currencyCode, precisions),
          effectiveFrom: salary.effectiveFrom.toISOString().slice(0, 10),
          effectiveTo: salary.effectiveTo?.toISOString().slice(0, 10) ?? null,
          status: salary.status,
          reason: salary.reason,
          approvedBy: salary.approvedBy,
        })),
      };
    }
    default:
      throw payrollError(400, 'invalid_report', 'Unsupported payroll report');
  }
}

export function payrollReportToCsv(result: PayrollReportResult): string {
  const escape = (value: string | number | null): string => {
    const text = value === null ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [
    result.columns.join(','),
    ...result.rows.map((row) =>
      result.columns.map((column) => escape(row[column] ?? null)).join(','),
    ),
  ].join('\n');
}
