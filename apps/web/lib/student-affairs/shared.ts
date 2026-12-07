import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { DEFAULT_DOCUMENT_TEMPLATES, DEFAULT_REQUEST_TYPES } from './constants';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AffairsListQuery {
  search?: string;
  page?: number;
  pageSize?: number;
  branchId?: string;
  studentId?: string;
  status?: string;
  requestTypeId?: string;
  academicYearId?: string;
  from?: string;
  to?: string;
}

export type TransactionClient = Prisma.TransactionClient;
export type QueryClient = Pick<
  PrismaClient,
  'studentAffairsRequestType' | 'officialDocumentTemplate'
>;

export function requirePermissionForService(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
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

export function normalizePage(query: AffairsListQuery): {
  page: number;
  pageSize: number;
  skip: number;
} {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize ?? 20)));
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

export function branchScope(
  context: AuthContext,
  requestedBranchId?: string | null,
): { branchId?: string | { in: string[] } } {
  if (requestedBranchId) return { branchId: requestedBranchId };
  const ids = accessibleBranchIds(context);
  return ids ? { branchId: { in: ids } } : {};
}

export function assertContextBranch(context: AuthContext, branchId: string): void {
  if (!context.allBranches && !context.branchIds.has(branchId)) {
    throw notFound('The record was not found');
  }
}

export async function loadStudent(
  context: AuthContext,
  studentId: string,
): Promise<Prisma.StudentGetPayload<{ include: { personProfile: true; branch: true } }>> {
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: { personProfile: true, branch: true },
    }),
  );
  if (!student) throw notFound('Student was not found');
  assertContextBranch(context, student.branchId);
  return student;
}

export async function nextNumber(
  tx: TransactionClient,
  organizationId: string,
  key: string,
): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ next_value: number | bigint }>>`
    INSERT INTO "number_sequences" ("organization_id", "key", "next_value", "updated_at")
    VALUES (${organizationId}, ${key}, 1, CURRENT_TIMESTAMP)
    ON CONFLICT ("organization_id", "key")
    DO UPDATE SET "next_value" = "next_value" + 1, "updated_at" = CURRENT_TIMESTAMP
    RETURNING "next_value"
  `;
  const value = rows[0]?.next_value;
  return typeof value === 'bigint' ? Number(value) : Number(value ?? 1);
}

export function formatNumber(prefix: string, sequence: number, year: number): string {
  return `${prefix}-${year}-${String(sequence).padStart(6, '0')}`;
}

export async function ensureStudentAffairsSettings(
  client: QueryClient,
  organizationId: string,
): Promise<void> {
  for (const requestType of DEFAULT_REQUEST_TYPES) {
    await client.studentAffairsRequestType.upsert({
      where: { organizationId_code: { organizationId, code: requestType.code } },
      create: {
        organizationId,
        code: requestType.code,
        nameEn: requestType.nameEn,
        nameAr: requestType.nameAr,
        category: requestType.category,
        requiresApproval: requestType.requiresApproval,
        displayOrder: requestType.displayOrder,
      },
      update: {},
    });
  }
  for (const template of DEFAULT_DOCUMENT_TEMPLATES) {
    await client.officialDocumentTemplate.upsert({
      where: { organizationId_code: { organizationId, code: template.code } },
      create: {
        organizationId,
        code: template.code,
        nameEn: template.nameEn,
        nameAr: template.nameAr,
        documentType: template.documentType,
        titleEn: template.titleEn,
        titleAr: template.titleAr,
        bodyEn: template.bodyEn,
        bodyAr: template.bodyAr,
        displayOrder: template.displayOrder,
      },
      update: {},
    });
  }
}

export async function recordAffairsAudit(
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
    message.includes('cannot exceed capacity') ||
    message.includes('immutable') ||
    message.includes('append-only') ||
    message.includes('permanent records')
  ) {
    throw conflict(message);
  }
  console.error('Student affairs write failed without exposing internal details.');
  throw new SecurityError(500, 'server_error', fallback);
}

export function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}
