import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  REPORTING_AUDIT_ACTIONS,
  REPORTING_LIMITS,
  REPORTING_PERMISSIONS,
  type ReportingCategory,
  REPORTING_CATEGORY_PERMISSIONS,
} from './constants';

export class ReportingError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ReportingError';
  }
}

export function reportingError(status: number, code: string, message: string): ReportingError {
  return new ReportingError(status, code, message);
}

export function assertPermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw reportingError(403, 'forbidden', 'You do not have permission to perform this action');
  }
}

export function assertCategoryPermission(context: AuthContext, category: ReportingCategory): void {
  assertPermission(context, REPORTING_CATEGORY_PERMISSIONS[category]);
}

export async function accessibleBranchIds(context: AuthContext): Promise<string[]> {
  if (context.allBranches) {
    const branches = await withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true },
        orderBy: { nameEn: 'asc' },
      }),
    );
    return branches.map((branch) => branch.id);
  }
  return [...context.branchIds];
}

export async function requireBranch(context: AuthContext, branchId: string): Promise<void> {
  if (context.allBranches) {
    const branch = await withSqliteRetry(() =>
      prisma.branch.findFirst({
        where: { id: branchId, organizationId: context.user.organizationId, isActive: true },
        select: { id: true },
      }),
    );
    if (!branch) throw reportingError(404, 'branch_not_found', 'Branch was not found');
    return;
  }
  if (!context.branchIds.has(branchId)) {
    throw reportingError(403, 'branch_forbidden', 'You cannot access this branch');
  }
}

export interface ReportingScope {
  branchId: string | null;
  branchIds: string[];
  from: Date;
  to: Date;
  fromKey: string;
  toKey: string;
  academicYearId: string | null;
  termId: string | null;
}

function startOfDay(value: Date): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function endOfDay(value: Date): Date {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate(), 23, 59, 59, 999),
  );
}

export function dateKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function resolveScope(
  context: AuthContext,
  input: {
    branchId?: string | null;
    from?: string | null;
    to?: string | null;
    academicYearId?: string | null;
    termId?: string | null;
    defaultRangeDays?: number;
  },
): Promise<ReportingScope> {
  if (input.branchId) await requireBranch(context, input.branchId);
  const branchIds = input.branchId ? [input.branchId] : await accessibleBranchIds(context);
  if (branchIds.length === 0) {
    throw reportingError(403, 'branch_forbidden', 'No accessible branch is available');
  }
  const now = new Date();
  const defaultDays = Math.min(
    Math.max(input.defaultRangeDays ?? REPORTING_LIMITS.defaultRangeDays, 1),
    REPORTING_LIMITS.maxRangeDays,
  );
  const to = endOfDay(parseDateOnly(input.to) ?? now);
  const from = startOfDay(
    parseDateOnly(input.from) ?? new Date(to.getTime() - (defaultDays - 1) * 86_400_000),
  );
  if (from > to)
    throw reportingError(400, 'invalid_range', 'The start date must precede the end date');
  const maxMs = REPORTING_LIMITS.maxRangeDays * 86_400_000;
  if (to.getTime() - from.getTime() > maxMs) {
    throw reportingError(
      400,
      'range_too_large',
      `Reporting ranges are limited to ${REPORTING_LIMITS.maxRangeDays} days`,
    );
  }
  return {
    branchId: input.branchId ?? null,
    branchIds,
    from,
    to,
    fromKey: dateKey(from),
    toKey: dateKey(to),
    academicYearId: input.academicYearId ?? null,
    termId: input.termId ?? null,
  };
}

export function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function parseJsonObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function pageParams(page?: number, pageSize?: number) {
  const safePage = Number.isFinite(page) && (page ?? 0) > 0 ? Math.floor(page as number) : 1;
  const safeSize =
    Number.isFinite(pageSize) && (pageSize ?? 0) > 0
      ? Math.min(Math.floor(pageSize as number), 100)
      : 25;
  return { skip: (safePage - 1) * safeSize, take: safeSize, page: safePage, pageSize: safeSize };
}

type AuditClient = Pick<PrismaClient, 'auditLog'> | Prisma.TransactionClient;

export async function recordReportingAudit(
  client: AuditClient,
  input: {
    context: AuthContext;
    branchId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await recordAuditEvent(client, {
    organizationId: input.context.user.organizationId,
    branchId: input.branchId ?? null,
    actorType: 'user',
    actorId: input.context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    details: input.details ?? null,
  });
}

export function scopePayload(scope: ReportingScope): Record<string, unknown> {
  return {
    branchId: scope.branchId,
    branchIds: scope.branchIds,
    from: scope.fromKey,
    to: scope.toKey,
    academicYearId: scope.academicYearId,
    termId: scope.termId,
  };
}

export function formatMinor(minor: number, precision = 2): string {
  const negative = minor < 0;
  const value = Math.abs(minor);
  const divisor = 10 ** precision;
  const whole = Math.floor(value / divisor);
  const fraction = String(value % divisor).padStart(precision, '0');
  return `${negative ? '-' : ''}${whole}${precision > 0 ? `.${fraction}` : ''}`;
}

export function reportingAuditAction(key: keyof typeof REPORTING_AUDIT_ACTIONS): string {
  return REPORTING_AUDIT_ACTIONS[key];
}

export function canViewAnyReport(context: AuthContext): boolean {
  return Object.values(REPORTING_CATEGORY_PERMISSIONS).some((permission) =>
    context.permissions.has(permission),
  );
}

export const reportingPermissionList = REPORTING_PERMISSIONS;
