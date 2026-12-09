import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import { assertBranchAccess } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { SETTINGS_AUDIT_ACTIONS, SETTINGS_PERMISSIONS, type SettingValueType } from './constants';
import { numberingAllocationSchema, numberingSchemeSchema } from './schemas';
import {
  branchScopeKey,
  isUniqueViolation,
  mapUniqueError,
  recordConfigurationChange,
  requireAllBranches,
  requirePermission,
  settingsError,
} from './shared';

function periodKeyFor(policy: string, date: Date): string {
  if (policy === 'YEARLY') return String(date.getUTCFullYear());
  if (policy === 'MONTHLY') {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  return 'GLOBAL';
}

function schemeView(row: {
  id: string;
  branchId: string | null;
  code: string;
  nameEn: string;
  nameAr: string;
  entityType: string;
  prefix: string;
  includeBranchCode: boolean;
  includeAcademicYear: boolean;
  separator: string;
  minWidth: number;
  resetPolicy: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    branchId: row.branchId,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    entityType: row.entityType,
    prefix: row.prefix,
    includeBranchCode: row.includeBranchCode,
    includeAcademicYear: row.includeAcademicYear,
    separator: row.separator,
    minWidth: row.minWidth,
    resetPolicy: row.resetPolicy,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listNumberingSchemes(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.numberingView);
  const rows = await withSqliteRetry(() =>
    prisma.numberingScheme.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches
          ? {}
          : { OR: [{ branchId: null }, { branchId: { in: [...context.branchIds] } }] }),
      },
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    }),
  );
  return rows.map(schemeView);
}

export async function createNumberingScheme(context: AuthContext, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.numberingManage);
  const parsed = numberingSchemeSchema.parse(input);
  const branchId = parsed.branchId ?? null;
  if (branchId) {
    await assertBranchAccess(context, branchId);
  } else {
    requireAllBranches(context);
  }
  try {
    const row = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.numberingScheme.create({
          data: {
            organizationId: context.user.organizationId,
            branchId,
            scopeKey: branchScopeKey(branchId),
            code: parsed.code,
            nameEn: parsed.nameEn,
            nameAr: parsed.nameAr,
            entityType: parsed.entityType,
            prefix: parsed.prefix ?? '',
            includeBranchCode: parsed.includeBranchCode ?? false,
            includeAcademicYear: parsed.includeAcademicYear ?? false,
            separator: parsed.separator ?? '-',
            minWidth: parsed.minWidth ?? 6,
            resetPolicy: parsed.resetPolicy ?? 'NEVER',
            isActive: parsed.isActive ?? true,
            createdBy: context.user.id,
          },
        });
        await recordConfigurationChange(tx, context, {
          scope: branchId ? 'BRANCH' : 'ORGANIZATION',
          scopeId: branchId ?? context.user.organizationId,
          branchId,
          key: `numbering.${created.code}`,
          valueType: 'json' satisfies SettingValueType,
          previousValue: null,
          newValue: schemeView(created),
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SETTINGS_AUDIT_ACTIONS.numberingCreated,
          entityType: 'NumberingScheme',
          entityId: created.id,
          details: { code: created.code, entityType: created.entityType },
        });
        return created;
      }),
    );
    return schemeView(row);
  } catch (error) {
    mapUniqueError(error, 'A numbering scheme with this code already exists in this scope');
  }
}

export async function updateNumberingScheme(
  context: AuthContext,
  schemeId: string,
  input: unknown,
) {
  requirePermission(context, SETTINGS_PERMISSIONS.numberingManage);
  const parsed = numberingSchemeSchema.parse(input);
  const existing = await prisma.numberingScheme.findFirst({
    where: { id: schemeId, organizationId: context.user.organizationId },
  });
  if (!existing) throw settingsError(404, 'not_found', 'Numbering scheme was not found');
  if (existing.branchId) await assertBranchAccess(context, existing.branchId);
  else requireAllBranches(context);
  if (parsed.code !== existing.code) {
    throw settingsError(409, 'code_immutable', 'The numbering scheme code cannot be changed');
  }
  if (parsed.entityType !== existing.entityType) {
    throw settingsError(409, 'entity_immutable', 'The numbered entity type cannot be changed');
  }
  if ((parsed.branchId ?? null) !== existing.branchId) {
    throw settingsError(409, 'scope_immutable', 'The numbering scheme scope cannot be changed');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const row = await tx.numberingScheme.update({
        where: { id: existing.id },
        data: {
          nameEn: parsed.nameEn,
          nameAr: parsed.nameAr,
          prefix: parsed.prefix ?? '',
          includeBranchCode: parsed.includeBranchCode ?? false,
          includeAcademicYear: parsed.includeAcademicYear ?? false,
          separator: parsed.separator ?? '-',
          minWidth: parsed.minWidth ?? 6,
          resetPolicy: parsed.resetPolicy ?? 'NEVER',
          isActive: parsed.isActive ?? true,
          updatedBy: context.user.id,
        },
      });
      await recordConfigurationChange(tx, context, {
        scope: existing.branchId ? 'BRANCH' : 'ORGANIZATION',
        scopeId: existing.branchId ?? context.user.organizationId,
        branchId: existing.branchId,
        key: `numbering.${existing.code}`,
        valueType: 'json',
        previousValue: schemeView(existing),
        newValue: schemeView(row),
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: existing.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SETTINGS_AUDIT_ACTIONS.numberingUpdated,
        entityType: 'NumberingScheme',
        entityId: existing.id,
        details: { code: existing.code },
      });
      return row;
    }),
  );
  return schemeView(updated);
}

function formatReference(
  scheme: {
    prefix: string;
    includeBranchCode: boolean;
    includeAcademicYear: boolean;
    separator: string;
    minWidth: number;
    resetPolicy: string;
  },
  sequenceValue: number,
  branchCode: string | null,
  date: Date,
): string {
  const parts: string[] = [];
  if (scheme.prefix) parts.push(scheme.prefix);
  if (scheme.includeBranchCode && branchCode) parts.push(branchCode);
  if (scheme.includeAcademicYear) parts.push(String(date.getUTCFullYear()));
  parts.push(String(sequenceValue).padStart(scheme.minWidth, '0'));
  return parts.join(scheme.separator);
}

export async function allocateNumber(context: AuthContext, schemeCode: string, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.numberingManage);
  const parsed = numberingAllocationSchema.parse(input);
  const requestedBranchId = parsed.branchId ?? context.user.defaultBranchId ?? null;
  if (requestedBranchId) await assertBranchAccess(context, requestedBranchId);
  const date = parsed.at ? new Date(parsed.at) : new Date();
  if (Number.isNaN(date.getTime()))
    throw settingsError(400, 'invalid_date', 'Allocation date is invalid');
  const scheme = await prisma.numberingScheme.findFirst({
    where: {
      organizationId: context.user.organizationId,
      code: schemeCode,
      isActive: true,
      OR: requestedBranchId
        ? [{ branchId: null }, { branchId: requestedBranchId }]
        : [{ branchId: null }],
    },
    orderBy: { branchId: 'desc' },
  });
  if (!scheme) throw settingsError(404, 'not_found', 'An active numbering scheme was not found');
  if (scheme.branchId) await assertBranchAccess(context, scheme.branchId);
  const branch = scheme.includeBranchCode
    ? scheme.branchId
      ? await prisma.branch.findFirst({
          where: { id: scheme.branchId, organizationId: context.user.organizationId },
          select: { code: true },
        })
      : requestedBranchId
        ? await prisma.branch.findFirst({
            where: { id: requestedBranchId, organizationId: context.user.organizationId },
            select: { code: true },
          })
        : null
    : null;
  const periodKey = periodKeyFor(scheme.resetPolicy, date);
  const sequenceKey = `numbering:${scheme.id}:${periodKey}`;
  try {
    const issuance = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.numberSequence.upsert({
          where: {
            organizationId_key: { organizationId: context.user.organizationId, key: sequenceKey },
          },
          create: {
            organizationId: context.user.organizationId,
            key: sequenceKey,
            nextValue: 1,
          },
          update: {},
        });
        const sequence = await tx.numberSequence.update({
          where: {
            organizationId_key: { organizationId: context.user.organizationId, key: sequenceKey },
          },
          data: { nextValue: { increment: 1 } },
        });
        const sequenceValue = sequence.nextValue - 1;
        const reference = formatReference(scheme, sequenceValue, branch?.code ?? null, date);
        const created = await tx.numberingIssuance.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: scheme.branchId ?? requestedBranchId,
            schemeId: scheme.id,
            periodKey,
            sequenceValue,
            reference,
            entityType: scheme.entityType,
            entityId: parsed.entityId ?? null,
            issuedBy: context.user.id,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: created.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SETTINGS_AUDIT_ACTIONS.numberingIssued,
          entityType: 'NumberingIssuance',
          entityId: created.id,
          details: { scheme: scheme.code, reference, entityId: created.entityId },
        });
        return created;
      }),
    );
    return {
      id: issuance.id,
      reference: issuance.reference,
      sequenceValue: issuance.sequenceValue,
      periodKey: issuance.periodKey,
      schemeCode: scheme.code,
      entityType: issuance.entityType,
      entityId: issuance.entityId,
      issuedAt: issuance.issuedAt.toISOString(),
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw settingsError(
        409,
        'number_conflict',
        'The generated number conflicts with an existing issued number',
      );
    }
    throw error;
  }
}

export async function listNumberingIssuances(context: AuthContext, schemeId?: string) {
  requirePermission(context, SETTINGS_PERMISSIONS.numberingView);
  const rows = await withSqliteRetry(() =>
    prisma.numberingIssuance.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(schemeId ? { schemeId } : {}),
        ...(context.allBranches
          ? {}
          : { OR: [{ branchId: null }, { branchId: { in: [...context.branchIds] } }] }),
      },
      orderBy: { issuedAt: 'desc' },
      take: 200,
    }),
  );
  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    sequenceValue: row.sequenceValue,
    periodKey: row.periodKey,
    schemeId: row.schemeId,
    branchId: row.branchId,
    entityType: row.entityType,
    entityId: row.entityId,
    issuedAt: row.issuedAt.toISOString(),
  }));
}
