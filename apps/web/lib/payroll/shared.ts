import 'server-only';
import { fromMinorUnits, toMinorUnits } from '@sms/shared';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess, hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import {
  createExchangeRateSnapshot,
  getCurrencyMetadata,
  getOrganization,
} from '../finance/shared';
import { DEFAULT_PAYROLL_COMPONENTS, PAYROLL_PERMISSIONS } from './constants';

export type PayrollClient = Prisma.TransactionClient | PrismaClient;

export function payrollError(status: number, code: string, message: string, details?: unknown) {
  return new SecurityError(status, code, message, details);
}

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

export function assertPermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw payrollError(403, 'forbidden', 'You do not have permission for this payroll action');
  }
}

export async function requireBranch(context: AuthContext, branchId: string): Promise<void> {
  await assertBranchAccess(context, branchId);
}

export async function accessibleBranchIds(context: AuthContext): Promise<string[]> {
  if (context.allBranches) {
    const branches = await withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true },
      }),
    );
    return branches.map((branch) => branch.id);
  }
  return [...context.branchIds];
}

export async function resolveBranchId(context: AuthContext, branchId?: string): Promise<string> {
  if (branchId) {
    await requireBranch(context, branchId);
    return branchId;
  }
  if (context.user.defaultBranchId && context.branchIds.has(context.user.defaultBranchId)) {
    return context.user.defaultBranchId;
  }
  const branches = await accessibleBranchIds(context);
  const first = branches[0];
  if (!first) throw payrollError(403, 'no_branch_access', 'No branch is available');
  return first;
}

export async function getPayrollSetting(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  const organization = await getOrganization(prisma, context.user.organizationId);
  const existing = await withSqliteRetry(() =>
    prisma.payrollSetting.findUnique({
      where: {
        organizationId_branchId: { organizationId: context.user.organizationId, branchId },
      },
    }),
  );
  if (existing) return existing;
  return withSqliteRetry(() =>
    prisma.payrollSetting.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        defaultCurrencyCode: organization.baseCurrencyCode,
        createdBy: context.user.id,
      },
    }),
  );
}

export async function ensurePayrollCatalogDefaults(
  client: PayrollClient,
  organizationId: string,
  userId: string,
): Promise<void> {
  for (const component of DEFAULT_PAYROLL_COMPONENTS) {
    await client.payrollComponent.upsert({
      where: { organizationId_code: { organizationId, code: component.code } },
      create: {
        organizationId,
        code: component.code,
        nameEn: component.nameEn,
        nameAr: component.nameAr,
        componentType: component.componentType,
        calculationMethod: component.calculationMethod,
        sortOrder: component.sortOrder,
        createdBy: userId,
      },
      update: {},
    });
  }
}

export function parseAmount(value: string, precision: number): number {
  try {
    const minor = toMinorUnits(value, precision);
    if (minor < 0n) throw new RangeError('Amount must not be negative');
    if (minor > 9_000_000_000_000n) throw new RangeError('Amount is too large');
    return Number(minor);
  } catch (error) {
    throw payrollError(
      400,
      'invalid_amount',
      error instanceof Error ? error.message : 'A valid amount is required',
    );
  }
}

export function formatMinor(minor: number, precision: number): string {
  return fromMinorUnits(BigInt(minor), precision);
}

export function dateOnly(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw payrollError(400, 'invalid_date', 'A valid date is required');
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function monthBounds(periodKey: string): { start: Date; end: Date } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodKey);
  if (!match) throw payrollError(400, 'invalid_period', 'Period must use YYYY-MM');
  const year = Number(match[1]);
  const month = Number(match[2]);
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 0)),
  };
}

export function periodKeyFromDate(date: Date): string {
  const value = dateOnly(date);
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function daysBetweenInclusive(start: Date, end: Date): number {
  return Math.floor((dateOnly(end).getTime() - dateOnly(start).getTime()) / 86_400_000) + 1;
}

export function eachDate(start: Date, end: Date): Date[] {
  const dates: Date[] = [];
  for (let cursor = dateOnly(start); cursor <= dateOnly(end); cursor = addDays(cursor, 1)) {
    dates.push(cursor);
  }
  return dates;
}

export function dateRangeFilter(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  const filter: Prisma.DateTimeFilter = {};
  if (from) filter.gte = dateOnly(from);
  if (to) filter.lte = addDays(dateOnly(to), 1);
  return Object.keys(filter).length > 0 ? filter : undefined;
}

export function pageParams(page?: number, pageSize?: number) {
  const safePage = Math.max(1, page ?? 1);
  const safePageSize = Math.min(100, Math.max(1, pageSize ?? 25));
  return {
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function nextPayrollNumber(
  client: PayrollClient,
  input: {
    organizationId: string;
    branchId: string;
    type: 'PERIOD' | 'PAYSLIP' | 'PAYMENT';
    prefix: string;
    padding?: number;
  },
): Promise<string> {
  const key = `payroll:${input.type}:${input.branchId}`;
  await client.numberSequence.upsert({
    where: { organizationId_key: { organizationId: input.organizationId, key } },
    create: { organizationId: input.organizationId, key, nextValue: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { organizationId_key: { organizationId: input.organizationId, key } },
    data: { nextValue: { increment: 1 } },
  });
  return `${input.prefix}-${String(updated.nextValue - 1).padStart(input.padding ?? 5, '0')}`;
}

export async function recordPayrollAudit(
  client: PayrollClient,
  input: {
    context: AuthContext;
    branchId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await recordAuditEvent(client, {
    organizationId: input.context.user.organizationId,
    branchId: input.branchId,
    actorType: 'user',
    actorId: input.context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: input.details ?? null,
  });
}

export async function getPayrollPeriod(context: AuthContext, periodId: string) {
  const period = await withSqliteRetry(() =>
    prisma.payrollPeriod.findFirst({
      where: { id: periodId, organizationId: context.user.organizationId },
      include: { branch: true },
    }),
  );
  if (!period) throw payrollError(404, 'period_not_found', 'Payroll period was not found');
  await requireBranch(context, period.branchId);
  return period;
}

export function assertPeriodEditable(status: string): void {
  if (!['DRAFT', 'RETURNED'].includes(status)) {
    throw payrollError(409, 'period_not_editable', 'Payroll period is not editable');
  }
}

export async function getEmployeeForUser(context: AuthContext) {
  const employee = await withSqliteRetry(() =>
    prisma.hrEmployee.findFirst({
      where: { organizationId: context.user.organizationId, userId: context.user.id },
      include: { department: true, jobTitle: true, branch: true },
    }),
  );
  if (!employee) {
    throw payrollError(404, 'employee_not_found', 'No employee record is linked to this account');
  }
  return employee;
}

export function employeeName(
  employee: { nameEn: string; nameAr: string | null },
  locale: 'en' | 'ar',
): string {
  return locale === 'ar' ? (employee.nameAr ?? employee.nameEn) : employee.nameEn;
}

export { createExchangeRateSnapshot, getCurrencyMetadata, getOrganization, PAYROLL_PERMISSIONS };
