import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess, hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { FACILITIES_PERMISSIONS } from './constants';

export type FacilityClient = Prisma.TransactionClient | PrismaClient;

export function maintenanceError(status: number, code: string, message: string, details?: unknown) {
  return new SecurityError(status, code, message, details);
}

export function assertPermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw maintenanceError(403, 'forbidden', 'You do not have permission for this action');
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

export function parseDate(value: Date | string, label = 'date'): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw maintenanceError(400, 'invalid_date', `A valid ${label} is required`);
  }
  return date;
}

export function dateOnly(value: Date | string): Date {
  const date = parseDate(value);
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

export async function nextFacilityNumber(
  client: FacilityClient,
  input: {
    organizationId: string;
    branchId: string;
    key: string;
    prefix: string;
    padding?: number;
  },
): Promise<string> {
  const sequenceKey = `maintenance:${input.key}:${input.branchId}`;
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

export async function recordMaintenanceEvent(
  client: FacilityClient,
  input: {
    context: AuthContext;
    branchId: string | null;
    entityType: string;
    entityId: string;
    action: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    reason?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await client.maintenanceEvent.create({
    data: {
      organizationId: input.context.user.organizationId,
      branchId: input.branchId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      reason: input.reason ?? null,
      actorId: input.context.user.id,
      details: input.details ? JSON.stringify(input.details) : null,
    },
  });
  await recordAuditEvent(client, {
    organizationId: input.context.user.organizationId,
    branchId: input.branchId,
    actorType: 'user',
    actorId: input.context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: {
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      reason: input.reason ?? null,
      ...(input.details ?? {}),
    },
  });
}

export async function getMaintenanceSetting(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  const existing = await withSqliteRetry(() =>
    prisma.maintenanceSetting.findFirst({
      where: { organizationId: context.user.organizationId, branchId },
    }),
  );
  if (existing) return existing;
  const organization = await withSqliteRetry(() =>
    prisma.organization.findUniqueOrThrow({
      where: { id: context.user.organizationId },
      select: { baseCurrencyCode: true },
    }),
  );
  return withSqliteRetry(() =>
    prisma.maintenanceSetting.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        currencyCode: organization.baseCurrencyCode,
        createdBy: context.user.id,
      },
    }),
  );
}

export async function assertEmployee(
  context: AuthContext,
  branchId: string,
  employeeId: string | null | undefined,
): Promise<void> {
  if (!employeeId) return;
  const employee = await withSqliteRetry(() =>
    prisma.hrEmployee.findFirst({
      where: {
        id: employeeId,
        organizationId: context.user.organizationId,
        branchId,
        isActive: true,
      },
      select: { id: true },
    }),
  );
  if (!employee) throw maintenanceError(404, 'employee_not_found', 'Employee was not found');
}

export async function assertFacility(
  context: AuthContext,
  branchId: string,
  facilityId: string | null | undefined,
): Promise<void> {
  if (!facilityId) return;
  const facility = await withSqliteRetry(() =>
    prisma.facility.findFirst({
      where: {
        id: facilityId,
        organizationId: context.user.organizationId,
        branchId,
        isActive: true,
      },
      select: { id: true },
    }),
  );
  if (!facility) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
}

export function employeePermissionGuard(context: AuthContext): void {
  if (!hasPermission(context, FACILITIES_PERMISSIONS.view)) {
    throw maintenanceError(403, 'forbidden', 'You do not have permission to view facilities');
  }
}
