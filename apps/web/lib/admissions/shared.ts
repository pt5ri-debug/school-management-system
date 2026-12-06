import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { DEFAULT_ADMISSION_SETTINGS, DEFAULT_DOCUMENT_CATEGORIES } from './constants';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdmissionListQuery {
  search?: string;
  page?: number;
  pageSize?: number;
  branchId?: string;
  academicYearId?: string;
  gradeId?: string;
  sectionId?: string;
  status?: string;
  studentId?: string;
}

export type TransactionClient = Prisma.TransactionClient;
export type QueryClient = Pick<PrismaClient, 'admissionSetting' | 'admissionDocumentCategory'>;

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

export function normalizePage(query: AdmissionListQuery): {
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
): Prisma.BranchWhereInput | null {
  if (requestedBranchId) return { id: requestedBranchId };
  const ids = accessibleBranchIds(context);
  return ids ? { id: { in: ids } } : null;
}

export function branchIdScope(context: AuthContext, requestedBranchId?: string | null) {
  if (requestedBranchId) return requestedBranchId;
  return context.allBranches ? undefined : { in: [...context.branchIds] };
}

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

export function isForeignKeyError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return message.includes('FOREIGN KEY constraint failed') || message.includes('foreign key');
}

export function handleWriteError(error: unknown, fallback: string): never {
  if (error instanceof SecurityError) throw error;
  const message = error instanceof Error ? error.message : '';
  if (isUniqueConstraintError(error) || message.includes('UNIQUE constraint failed')) {
    throw conflict('A record with the same unique value already exists');
  }
  if (isForeignKeyError(error)) {
    throw conflict('A related record does not belong to this organization or branch');
  }
  if (
    message.includes('must reference') ||
    message.includes('does not match') ||
    message.includes('not offered') ||
    message.includes('cannot exceed capacity') ||
    message.includes('cannot close') ||
    message.includes('immutable') ||
    message.includes('append-only') ||
    message.includes('permanent records')
  ) {
    throw conflict(message);
  }
  console.error('Admission write failed without exposing internal details.');
  throw new SecurityError(500, 'server_error', fallback);
}

export async function nextSequence(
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

export function formatNumber(prefix: string, sequence: number, year?: number): string {
  const suffix = String(sequence).padStart(6, '0');
  return year ? `${prefix}-${year}-${suffix}` : `${prefix}-${suffix}`;
}

export async function ensureAdmissionSettings(client: QueryClient, organizationId: string) {
  const existing = await client.admissionSetting.findUnique({ where: { organizationId } });
  if (existing) return existing;
  return client.admissionSetting.upsert({
    where: { organizationId },
    create: { organizationId, ...DEFAULT_ADMISSION_SETTINGS },
    update: {},
  });
}

export async function ensureDocumentCategories(
  client: QueryClient,
  organizationId: string,
): Promise<void> {
  for (const category of DEFAULT_DOCUMENT_CATEGORIES) {
    await client.admissionDocumentCategory.upsert({
      where: { organizationId_code: { organizationId, code: category.code } },
      create: {
        organizationId,
        code: category.code,
        nameEn: category.nameEn,
        nameAr: category.nameAr,
        isRequired: category.isRequired,
        displayOrder: category.displayOrder,
      },
      update: {},
    });
  }
}

export function normalizeName(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export interface DuplicateCandidate {
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  dateOfBirth: string;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  match: 'NAME_AND_DOB' | 'NAME_ONLY';
}

export async function findPotentialStudentDuplicates(
  context: AuthContext,
  input: { nameEn: string; nameAr?: string | null; dateOfBirth: Date; excludeStudentId?: string },
): Promise<DuplicateCandidate[]> {
  const branchIds = accessibleBranchIds(context);
  const candidates = await withSqliteRetry(() =>
    prisma.student.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(branchIds ? { branchId: { in: branchIds } } : {}),
        ...(input.excludeStudentId ? { id: { not: input.excludeStudentId } } : {}),
        OR: [
          { dateOfBirth: input.dateOfBirth },
          { personProfile: { nameEn: { contains: input.nameEn } } },
          ...(input.nameAr ? [{ personProfile: { nameAr: { contains: input.nameAr } } }] : []),
        ],
      },
      include: { personProfile: true, branch: true },
      take: 25,
      orderBy: { createdAt: 'desc' },
    }),
  );

  const english = normalizeName(input.nameEn);
  const arabic = normalizeName(input.nameAr);
  return candidates
    .map((candidate) => {
      const candidateEn = normalizeName(candidate.personProfile.nameEn);
      const candidateAr = normalizeName(candidate.personProfile.nameAr);
      const nameMatches =
        (english.length > 0 && candidateEn === english) ||
        (arabic.length > 0 && candidateAr === arabic);
      if (!nameMatches) return null;
      const sameDate = candidate.dateOfBirth.getTime() === input.dateOfBirth.getTime();
      return {
        studentId: candidate.id,
        studentNumber: candidate.studentNumber,
        nameEn: candidate.personProfile.nameEn,
        nameAr: candidate.personProfile.nameAr,
        dateOfBirth: candidate.dateOfBirth.toISOString(),
        branchId: candidate.branchId,
        branchNameEn: candidate.branch.nameEn,
        branchNameAr: candidate.branch.nameAr,
        match: sameDate ? 'NAME_AND_DOB' : 'NAME_ONLY',
      } satisfies DuplicateCandidate;
    })
    .filter((candidate): candidate is DuplicateCandidate => candidate !== null);
}

export async function recordAdmissionAudit(
  tx: TransactionClient,
  context: AuthContext,
  input: {
    branchId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await recordAuditEvent(tx, {
    organizationId: context.user.organizationId,
    branchId: input.branchId ?? null,
    actorType: 'user',
    actorId: context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: input.details ?? null,
  });
}

export function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function textOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
