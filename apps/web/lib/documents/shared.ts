import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { DOCUMENT_PERMISSIONS, DOCUMENT_MAX_PAGE_SIZE } from './constants';

export type DocumentClient = Prisma.TransactionClient | PrismaClient;

export function documentError(status: number, code: string, message: string, details?: unknown) {
  return new SecurityError(status, code, message, details);
}

export function assertPermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw documentError(403, 'forbidden', 'You do not have permission for this action');
  }
}

export function canViewAnyDocument(context: AuthContext): boolean {
  return (
    context.permissions.has(DOCUMENT_PERMISSIONS.documentView) ||
    context.permissions.has(DOCUMENT_PERMISSIONS.dashboardView)
  );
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

export function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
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
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function stringArray(value: unknown, label: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw documentError(400, 'invalid_request', `${label} must be an array of strings`);
  }
  return value.map((item) => item.trim()).filter(Boolean);
}

export function optionalString(value: unknown, max = 500): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string')
    throw documentError(400, 'invalid_request', 'A text value is invalid');
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

export function requiredString(value: unknown, label: string, max = 500): string {
  const text = optionalString(value, max);
  if (!text) throw documentError(400, 'invalid_request', `${label} is required`);
  return text;
}

export function parseDate(value: unknown, label: string, required = false): Date | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw documentError(400, 'invalid_date', `${label} is required`);
    return null;
  }
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw documentError(400, 'invalid_date', `${label} is invalid`);
  }
  return date;
}

export function dateOnly(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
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
  const safePageSize = Math.min(DOCUMENT_MAX_PAGE_SIZE, Math.max(1, pageSize ?? 25));
  return {
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function nextDocumentReference(
  client: DocumentClient,
  organizationId: string,
  prefix: string,
): Promise<string> {
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'DOC';
  const sequenceKey = `documents:${organizationId}`;
  await client.numberSequence.upsert({
    where: { organizationId_key: { organizationId, key: sequenceKey } },
    create: { organizationId, key: sequenceKey, nextValue: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { organizationId_key: { organizationId, key: sequenceKey } },
    data: { nextValue: { increment: 1 } },
  });
  return `${safePrefix}-${String(updated.nextValue - 1).padStart(6, '0')}`;
}

export async function recordDocumentAudit(
  client: DocumentClient,
  context: AuthContext,
  input: {
    branchId?: string | null;
    documentId?: string | null;
    action: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await recordAuditEvent(client, {
    organizationId: context.user.organizationId,
    branchId: input.branchId ?? null,
    actorType: 'user',
    actorId: context.user.id,
    action: input.action,
    entityType: 'document',
    entityId: input.documentId ?? null,
    details: input.details ?? null,
  });
}

export function normalizeTag(value: string): string {
  return value.trim().toLowerCase().slice(0, 64);
}
