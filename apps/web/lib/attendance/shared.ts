import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { hasAnyPermission, hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { DEFAULT_ATTENDANCE_CONFIG } from './constants';
import { dateOnly } from './dates';

export type TransactionClient = Prisma.TransactionClient;
export type AttendanceConfigClient =
  Pick<PrismaClient, 'attendanceConfiguration'> | Prisma.TransactionClient;

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function requirePermissionForService(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw new SecurityError(403, 'forbidden', 'You are not authorized to perform this action');
  }
}

export function requireAnyPermissionForService(
  context: AuthContext,
  permissions: readonly string[],
): void {
  if (!hasAnyPermission(context, permissions)) {
    throw new SecurityError(403, 'forbidden', 'You are not authorized to perform this action');
  }
}

export function notFound(message = 'The record was not found'): SecurityError {
  return new SecurityError(404, 'not_found', message);
}

export function conflict(message: string, code = 'conflict'): SecurityError {
  return new SecurityError(409, code, message);
}

export function badRequest(message: string, code = 'invalid_request'): SecurityError {
  return new SecurityError(400, code, message);
}

export function forbidden(
  message = 'You are not authorized to perform this action',
): SecurityError {
  return new SecurityError(403, 'forbidden', message);
}

export function normalizePage(query: { page?: number; pageSize?: number }): {
  page: number;
  pageSize: number;
  skip: number;
} {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize ?? 25)));
  return { page, pageSize, skip: (page - 1) * pageSize };
}

export function toPage<T>(items: T[], total: number, page: number, pageSize: number): Page<T> {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
  };
}

export function accessibleBranchIds(context: AuthContext): string[] | null {
  return context.allBranches ? null : [...context.branchIds];
}

export function assertContextBranch(context: AuthContext, branchId: string): void {
  if (!context.allBranches && !context.branchIds.has(branchId)) {
    throw notFound('The record was not found');
  }
}

export async function assertBranch(
  context: AuthContext,
  branchId: string,
): Promise<{ id: string; nameEn: string; nameAr: string }> {
  assertContextBranch(context, branchId);
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: branchId, organizationId: context.user.organizationId, isActive: true },
      select: { id: true, nameEn: true, nameAr: true },
    }),
  );
  if (!branch) throw notFound('Branch was not found');
  return branch;
}

export async function assertAcademicYear(
  context: AuthContext,
  academicYearId: string,
): Promise<{ id: string; startsOn: Date; endsOn: Date; name: string }> {
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: academicYearId, organizationId: context.user.organizationId },
      select: { id: true, startsOn: true, endsOn: true, name: true },
    }),
  );
  if (!year) throw notFound('Academic year was not found');
  return year;
}

export async function assertSection(
  context: AuthContext,
  sectionId: string,
  expected?: { branchId?: string; academicYearId?: string },
) {
  const section = await withSqliteRetry(() =>
    prisma.section.findFirst({
      where: {
        id: sectionId,
        organizationId: context.user.organizationId,
        ...(expected?.branchId ? { branchId: expected.branchId } : {}),
        ...(expected?.academicYearId ? { academicYearId: expected.academicYearId } : {}),
      },
      include: { branch: true, academicYear: true, grade: true },
    }),
  );
  if (!section) throw notFound('Section was not found');
  assertContextBranch(context, section.branchId);
  return section;
}

export async function getOrCreateConfig(
  client: AttendanceConfigClient,
  organizationId: string,
  branchId: string,
) {
  return client.attendanceConfiguration.upsert({
    where: { organizationId_branchId: { organizationId, branchId } },
    create: {
      organizationId,
      branchId,
      ...DEFAULT_ATTENDANCE_CONFIG,
    },
    update: {},
  });
}

export function configView(config: {
  branchId: string;
  mode: string;
  schoolStartTime: string;
  schoolEndTime: string;
  lateThresholdMinutes: number;
  earlyDepartureThresholdMinutes: number;
  requireCompleteRegister: boolean;
  allowReopen: boolean;
  repeatedAbsenceThreshold: number;
  consecutiveAbsenceThreshold: number;
  notifyGuardiansOnAbsence: boolean;
  notifyGuardiansOnLate: boolean;
  notifyGuardiansOnEarlyLeave: boolean;
}) {
  return {
    branchId: config.branchId,
    mode: config.mode,
    schoolStartTime: config.schoolStartTime,
    schoolEndTime: config.schoolEndTime,
    lateThresholdMinutes: config.lateThresholdMinutes,
    earlyDepartureThresholdMinutes: config.earlyDepartureThresholdMinutes,
    requireCompleteRegister: config.requireCompleteRegister,
    allowReopen: config.allowReopen,
    repeatedAbsenceThreshold: config.repeatedAbsenceThreshold,
    consecutiveAbsenceThreshold: config.consecutiveAbsenceThreshold,
    notifyGuardiansOnAbsence: config.notifyGuardiansOnAbsence,
    notifyGuardiansOnLate: config.notifyGuardiansOnLate,
    notifyGuardiansOnEarlyLeave: config.notifyGuardiansOnEarlyLeave,
  };
}

export async function recordAttendanceAudit(
  tx: TransactionClient,
  context: AuthContext,
  input: {
    branchId: string;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await recordAuditEvent(tx, {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    actorType: 'user',
    actorId: context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: input.details ?? null,
  });
}

export function handleWriteError(error: unknown, fallback: string): never {
  if (error instanceof SecurityError) throw error;
  const message = error instanceof Error ? error.message : '';
  if (message.includes('UNIQUE constraint failed') || message.includes('Unique constraint')) {
    throw conflict('A record with the same unique value already exists');
  }
  if (
    message.includes('FOREIGN KEY constraint failed') ||
    message.includes('foreign key') ||
    message.includes('must reference') ||
    message.includes('does not match') ||
    message.includes('immutable') ||
    message.includes('append-only') ||
    message.includes('permanent records') ||
    message.includes('invalid attendance') ||
    message.includes('finalized')
  ) {
    throw conflict(message);
  }
  console.error('Attendance write failed without exposing internal details.');
  throw new SecurityError(500, 'server_error', fallback);
}

export function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function dayRange(value: string | Date): { from: Date; to: Date } {
  const from = dateOnly(value);
  const to = new Date(from);
  to.setUTCHours(23, 59, 59, 999);
  return { from, to };
}
