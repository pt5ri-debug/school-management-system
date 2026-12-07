import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess, hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { HR_PERMISSIONS } from './constants';

export type HrClient = Prisma.TransactionClient | PrismaClient;

export function hrError(status: number, code: string, message: string, details?: unknown) {
  return new SecurityError(status, code, message, details);
}

export function assertPermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw hrError(403, 'forbidden', 'You do not have permission for this HR action');
  }
}

export function canViewConfidential(context: AuthContext): boolean {
  return hasPermission(context, HR_PERMISSIONS.employeeConfidentialView);
}

export function assertConfidentialAccess(context: AuthContext): void {
  if (!canViewConfidential(context)) {
    throw hrError(403, 'forbidden', 'Confidential employee data requires additional permission');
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

export function dateOnly(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw hrError(400, 'invalid_date', 'A valid date is required');
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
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

export function parseCsvNumbers(value: string): number[] {
  return [
    ...new Set(
      value
        .split(',')
        .map((part) => Number(part.trim()))
        .filter((part) => Number.isInteger(part) && part >= 0 && part <= 6),
    ),
  ];
}

export function periodKeyFromDate(date: Date): string {
  return String(dateOnly(date).getUTCFullYear());
}

export function combineDateAndTime(date: Date, time: string): Date {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) {
    throw hrError(400, 'invalid_time', 'Time must use HH:MM in 24-hour format');
  }
  const result = dateOnly(date);
  result.setUTCHours(Number(match[1]), Number(match[2]), 0, 0);
  return result;
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
}

export function attendanceMetrics(input: {
  schedule?: { startTime: string; endTime: string; graceMinutes: number } | null;
  attendanceDate: Date;
  checkInAt?: Date | null;
  checkOutAt?: Date | null;
}): { lateMinutes: number; earlyDepartureMinutes: number; overtimeMinutes: number } {
  if (!input.schedule || !input.checkInAt || !input.checkOutAt) {
    return { lateMinutes: 0, earlyDepartureMinutes: 0, overtimeMinutes: 0 };
  }
  const scheduledStart = combineDateAndTime(input.attendanceDate, input.schedule.startTime);
  const scheduledEnd = combineDateAndTime(input.attendanceDate, input.schedule.endTime);
  const lateMinutes = Math.max(
    0,
    minutesBetween(scheduledStart, input.checkInAt) - input.schedule.graceMinutes,
  );
  const earlyDepartureMinutes = Math.max(0, minutesBetween(input.checkOutAt, scheduledEnd));
  const overtimeMinutes = Math.max(0, minutesBetween(scheduledEnd, input.checkOutAt));
  return { lateMinutes, earlyDepartureMinutes, overtimeMinutes };
}

export async function resolveAcademicYear(context: AuthContext, academicYearId?: string) {
  const year = academicYearId
    ? await withSqliteRetry(() =>
        prisma.academicYear.findFirst({
          where: { id: academicYearId, organizationId: context.user.organizationId },
        }),
      )
    : await withSqliteRetry(() =>
        prisma.academicYear.findFirst({
          where: { organizationId: context.user.organizationId, isActive: true },
          orderBy: { startsOn: 'desc' },
        }),
      );
  if (!year) throw hrError(404, 'academic_year_not_found', 'Academic year was not found');
  return year;
}

export async function nextHrNumber(
  client: HrClient,
  input: {
    organizationId: string;
    key: string;
    prefix: string;
    padding?: number;
    scope?: string;
  },
): Promise<string> {
  const sequenceKey = `hr:${input.key}:${input.scope ?? 'organization'}`;
  await client.numberSequence.upsert({
    where: { organizationId_key: { organizationId: input.organizationId, key: sequenceKey } },
    create: { organizationId: input.organizationId, key: sequenceKey, nextValue: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { organizationId_key: { organizationId: input.organizationId, key: sequenceKey } },
    data: { nextValue: { increment: 1 } },
  });
  return `${input.prefix}-${String(updated.nextValue - 1).padStart(input.padding ?? 5, '0')}`;
}

export async function recordHrAudit(
  client: HrClient,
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

export const employeeInclude = {
  branch: true,
  department: true,
  jobTitle: true,
  jobGrade: true,
  employmentType: true,
  employmentStatus: true,
  workSchedule: true,
  user: {
    select: {
      id: true,
      email: true,
      nameEn: true,
      nameAr: true,
      isActive: true,
    },
  },
  reportingManager: {
    select: { id: true, employeeNumber: true, nameEn: true, nameAr: true },
  },
} satisfies Prisma.HrEmployeeInclude;

export type HrEmployeeRecord = Prisma.HrEmployeeGetPayload<{ include: typeof employeeInclude }>;

export async function getEmployee(
  context: AuthContext,
  employeeId: string,
  client: HrClient = prisma,
): Promise<HrEmployeeRecord> {
  const employee = await client.hrEmployee.findFirst({
    where: { id: employeeId, organizationId: context.user.organizationId },
    include: employeeInclude,
  });
  if (!employee) throw hrError(404, 'employee_not_found', 'Employee was not found');
  await requireBranch(context, employee.branchId);
  return employee;
}

export async function getEmployeeForUser(
  context: AuthContext,
  client: HrClient = prisma,
): Promise<HrEmployeeRecord> {
  const employee = await client.hrEmployee.findFirst({
    where: { organizationId: context.user.organizationId, userId: context.user.id },
    include: employeeInclude,
  });
  if (!employee) {
    throw hrError(404, 'employee_not_found', 'No employee record is linked to this account');
  }
  return employee;
}

export async function assertDepartmentBranch(
  context: AuthContext,
  departmentId: string | null | undefined,
  branchId: string,
  client: HrClient = prisma,
): Promise<void> {
  if (!departmentId) return;
  const department = await client.hrDepartment.findFirst({
    where: { id: departmentId, organizationId: context.user.organizationId, branchId },
    select: { id: true },
  });
  if (!department) {
    throw hrError(400, 'invalid_department', 'Department does not belong to the employee branch');
  }
}

export async function assertHrConfig<T extends { organizationId: string }>(
  client: HrClient,
  finder: () => Promise<T | null>,
  code = 'invalid_configuration',
): Promise<T> {
  const row = await finder();
  if (!row) throw hrError(400, code, 'The referenced HR configuration was not found');
  return row;
}

export function overlapWhere(input: {
  organizationId: string;
  employeeId: string;
  effectiveFrom: Date;
  effectiveTo?: Date | null;
  excludeId?: string;
}): Prisma.HrEmploymentAssignmentWhereInput {
  return {
    organizationId: input.organizationId,
    employeeId: input.employeeId,
    isPrimary: true,
    ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
    AND: [
      {
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: input.effectiveFrom } }],
      },
      {
        effectiveFrom: {
          lt: input.effectiveTo ?? new Date('9999-12-31T00:00:00.000Z'),
        },
      },
    ],
  };
}

export function employeeName(
  employee: { nameEn: string; nameAr: string | null },
  locale: 'en' | 'ar',
): string {
  return locale === 'ar' ? (employee.nameAr ?? employee.nameEn) : employee.nameEn;
}
