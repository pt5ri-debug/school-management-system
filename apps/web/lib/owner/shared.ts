import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import { hasPermission } from '../security/authorization';
import { assertBranchAccess } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { createExchangeRateSnapshot } from '../finance/shared';
import { convertToBaseMinor } from '../finance/money';
import { DEFAULT_OWNER_CATEGORIES, OWNER_AUDIT_ACTIONS } from './constants';

export type OwnerClient = Prisma.TransactionClient | PrismaClient;

export function ownerError(status: number, code: string, message: string, details?: unknown) {
  return new SecurityError(status, code, message, details);
}

export async function ownerBranchIds(context: AuthContext): Promise<string[]> {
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

export async function requireOwnerBranch(context: AuthContext, branchId: string): Promise<void> {
  await assertBranchAccess(context, branchId);
}

export async function getOwnerGrant(client: OwnerClient, organizationId: string, userId: string) {
  return client.ownerAuthorityGrant.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export async function requireOwnerAuthority(
  context: AuthContext,
  permission: string,
): Promise<{ grantedBy: string; grantedAt: Date }> {
  if (!hasPermission(context, permission)) {
    throw ownerError(403, 'forbidden', 'You do not have owner authority permission');
  }
  const grant = await withSqliteRetry(() =>
    getOwnerGrant(prisma, context.user.organizationId, context.user.id),
  );
  if (!grant || !grant.isActive || grant.revokedAt) {
    throw ownerError(403, 'owner_authority_required', 'Explicit owner authority is required');
  }
  if (!context.allBranches) {
    throw ownerError(
      403,
      'owner_scope_required',
      'Owner authority requires organization-wide branch access',
    );
  }
  return { grantedBy: grant.grantedBy, grantedAt: grant.grantedAt };
}

export async function hasOwnerAuthority(
  context: AuthContext,
  permission: string,
): Promise<boolean> {
  if (!hasPermission(context, permission) || !context.allBranches) return false;
  const grant = await withSqliteRetry(() =>
    getOwnerGrant(prisma, context.user.organizationId, context.user.id),
  );
  return Boolean(grant?.isActive && !grant.revokedAt);
}

export async function ensureOwnerSettings(
  client: OwnerClient,
  organizationId: string,
  userId: string,
) {
  const existing = await client.ownerSetting.findUnique({ where: { organizationId } });
  if (existing) return existing;
  return client.ownerSetting.create({
    data: {
      organizationId,
      segregationOfDuties: true,
      allowSelfApproval: false,
      requireDecisionAck: true,
      requireExecutionProof: true,
      updatedBy: userId,
    },
  });
}

export async function ensureOwnerCategories(
  client: OwnerClient,
  organizationId: string,
  userId: string,
) {
  const existing = await client.ownerApprovalCategory.count({ where: { organizationId } });
  if (existing > 0) return;
  for (const category of DEFAULT_OWNER_CATEGORIES) {
    await client.ownerApprovalCategory.create({
      data: {
        organizationId,
        code: category.code,
        nameEn: category.nameEn,
        nameAr: category.nameAr,
        module: category.module,
        requiresBudget: category.requiresBudget,
        requiredLevels: category.requiredLevels,
        requiresConfidential: category.requiresConfidential,
        sortOrder: category.sortOrder,
        createdBy: userId,
      },
    });
  }
}

export async function resolveOwnerCategory(
  client: OwnerClient,
  organizationId: string,
  code: string,
  userId: string,
) {
  let category = await client.ownerApprovalCategory.findUnique({
    where: { organizationId_code: { organizationId, code } },
  });
  if (!category) {
    const defaults = DEFAULT_OWNER_CATEGORIES.find((item) => item.code === code);
    if (!defaults) throw ownerError(400, 'unknown_category', 'Approval category was not found');
    await ensureOwnerCategories(client, organizationId, userId);
    category = await client.ownerApprovalCategory.findUnique({
      where: { organizationId_code: { organizationId, code } },
    });
  }
  if (!category || !category.isActive) {
    throw ownerError(400, 'unknown_category', 'Approval category was not found');
  }
  return category;
}

export async function getEnabledCurrency(
  client: OwnerClient,
  organizationId: string,
  code: string,
) {
  const enabled = await client.organizationCurrency.findUnique({
    where: { organizationId_currencyCode: { organizationId, currencyCode: code } },
    include: { currency: true },
  });
  if (!enabled || !enabled.isEnabled) {
    throw ownerError(400, 'currency_not_enabled', 'The selected currency is not enabled');
  }
  return {
    code,
    precision: enabled.precisionOverride ?? enabled.currency.minorUnits,
    minorUnits: enabled.currency.minorUnits,
  };
}

export async function getOrganization(client: OwnerClient, organizationId: string) {
  const organization = await client.organization.findUnique({ where: { id: organizationId } });
  if (!organization) throw ownerError(404, 'not_found', 'Organization was not found');
  return organization;
}

export async function amountSnapshot(
  client: OwnerClient,
  input: {
    context: AuthContext;
    branchId: string;
    amountMinor?: number | null;
    currencyCode?: string | null;
    effectiveDate: Date;
  },
) {
  if (input.amountMinor === undefined || input.amountMinor === null) return null;
  const organization = await getOrganization(client, input.context.user.organizationId);
  const code = input.currencyCode ?? organization.baseCurrencyCode;
  const currency = await getEnabledCurrency(client, organization.id, code);
  const snapshot = await createExchangeRateSnapshot(client, {
    context: input.context,
    branchId: input.branchId,
    currencyCode: code,
    effectiveDate: input.effectiveDate,
  });
  const basePrecision = organization.currencyPrecision;
  return {
    currencyCode: code,
    exchangeRateSnapshotId: snapshot.id,
    exchangeRate: snapshot.rate,
    baseAmountMinor: convertToBaseMinor({
      amountMinor: input.amountMinor,
      rate: snapshot.rate,
      transactionPrecision: currency.precision,
      basePrecision,
      roundingMode: organization.roundingMode as 'half_up' | 'half_even' | 'down' | 'up',
    }),
  };
}

export async function nextOwnerReference(
  client: OwnerClient,
  organizationId: string,
  key: string,
  prefix: string,
  padding = 6,
): Promise<string> {
  await client.numberSequence.upsert({
    where: { organizationId_key: { organizationId, key } },
    create: { organizationId, key, nextValue: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { organizationId_key: { organizationId, key } },
    data: { nextValue: { increment: 1 } },
  });
  return `${prefix}-${String(updated.nextValue - 1).padStart(padding, '0')}`;
}

export async function recordOwnerAudit(
  client: OwnerClient,
  input: {
    context: AuthContext;
    branchId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
  },
) {
  await recordAuditEvent(client, {
    organizationId: input.context.user.organizationId,
    branchId: input.branchId ?? null,
    actorType: 'user',
    actorId: input.context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: input.details ?? null,
    category: 'owner_authority',
  });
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

export async function listAccessibleUsers(
  client: OwnerClient,
  organizationId: string,
  branchIds: readonly string[],
) {
  return client.user.findMany({
    where: {
      organizationId,
      isActive: true,
      ...(branchIds.length > 0
        ? {
            OR: [
              { allBranches: true },
              { branchAccess: { some: { branchId: { in: [...branchIds] } } } },
              { defaultBranchId: { in: [...branchIds] } },
            ],
          }
        : {}),
    },
    select: { id: true, email: true, nameEn: true, nameAr: true, allBranches: true },
    orderBy: { nameEn: 'asc' },
    take: 500,
  });
}

export async function pageMeta(total: number, page: number, pageSize: number) {
  return { total, page, pageSize, pageCount: Math.ceil(total / pageSize) };
}

export const OWNER_EVENTS = OWNER_AUDIT_ACTIONS;
