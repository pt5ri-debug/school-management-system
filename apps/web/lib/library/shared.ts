import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';

export type LibraryClient = Prisma.TransactionClient | PrismaClient;

export function libraryError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): SecurityError {
  return new SecurityError(status, code, message, details);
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

export function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeIsbn(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.replace(/[^0-9Xx]/g, '').toUpperCase();
  return normalized || null;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function dateOnly(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function parseDateInput(value: string | undefined | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw libraryError(400, 'invalid_date', 'A valid date is required');
  }
  return date;
}

export async function getLibrary(context: AuthContext, libraryId: string) {
  const library = await withSqliteRetry(() =>
    prisma.library.findFirst({
      where: { id: libraryId, organizationId: context.user.organizationId },
    }),
  );
  if (!library) throw libraryError(404, 'library_not_found', 'Library was not found');
  await requireBranch(context, library.branchId);
  return library;
}

export async function resolveLibrary(context: AuthContext, libraryId?: string) {
  if (libraryId) return getLibrary(context, libraryId);
  const branchIds = await accessibleBranchIds(context);
  const library = await withSqliteRetry(() =>
    prisma.library.findFirst({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
  );
  if (!library) throw libraryError(404, 'library_not_found', 'No library is configured');
  return library;
}

export async function nextLibraryNumber(
  client: LibraryClient,
  input: { organizationId: string; branchId: string; prefix: string },
): Promise<string> {
  const key = `library:${input.branchId}:${input.prefix}`;
  await client.numberSequence.upsert({
    where: { organizationId_key: { organizationId: input.organizationId, key } },
    create: { organizationId: input.organizationId, key, nextValue: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { organizationId_key: { organizationId: input.organizationId, key } },
    data: { nextValue: { increment: 1 } },
  });
  return `${input.prefix}-${String(updated.nextValue - 1).padStart(5, '0')}`;
}

export async function recordLibraryAudit(
  client: LibraryClient,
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

export function dateRangeFilter(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  const filter: Prisma.DateTimeFilter = {};
  if (from) filter.gte = dateOnly(from);
  if (to) filter.lte = addDays(dateOnly(to), 1);
  return Object.keys(filter).length > 0 ? filter : undefined;
}

export function parseCsvList(value: string | undefined | null): string[] {
  if (!value) return [];
  return [
    ...new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}
