import 'server-only';
import { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import type { AuthContext } from '../security/session';
import { SETTINGS_AUDIT_ACTIONS, SETTINGS_PERMISSIONS, type SettingValueType } from './constants';
import {
  brandingSettingsSchema,
  branchSettingsSchema,
  localizationEntrySchema,
  localizationSettingsSchema,
  numberingSchemeSchema,
  organizationProfileSchema,
  printingSettingsSchema,
  referenceCategorySchema,
  referenceValueSchema,
  regionalSettingsSchema,
} from './schemas';
import { BRANCH_FIELDS, ORG_FIELDS, type FieldMap } from './organization';
import {
  branchScopeKey,
  recordConfigurationChange,
  requireAllBranches,
  requirePermission,
  settingsError,
} from './shared';

const branchCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,32}$/, 'Use a valid branch code');

const organizationImportSchema = organizationProfileSchema
  .extend(localizationSettingsSchema.shape)
  .extend(regionalSettingsSchema.shape)
  .extend(brandingSettingsSchema.shape)
  .extend(printingSettingsSchema.shape);

const branchImportSchema = branchSettingsSchema.extend({ code: branchCodeSchema });

const numberingImportSchema = numberingSchemeSchema
  .omit({ branchId: true })
  .extend({ branchCode: branchCodeSchema.nullable().optional() });

const referenceValueImportSchema = referenceValueSchema.omit({ categoryId: true });

const referenceCategoryImportSchema = referenceCategorySchema.omit({ branchId: true }).extend({
  branchCode: branchCodeSchema.nullable().optional(),
  values: z.array(referenceValueImportSchema).max(500).optional(),
});

export const configurationImportSchema = z
  .object({
    formatVersion: z.literal(1).optional(),
    organization: organizationImportSchema.optional(),
    branches: z.array(branchImportSchema).max(200).optional(),
    numberingSchemes: z.array(numberingImportSchema).max(500).optional(),
    referenceData: z.array(referenceCategoryImportSchema).max(200).optional(),
    localization: z.array(localizationEntrySchema).max(5000).optional(),
  })
  .strict();

type ImportInput = z.infer<typeof configurationImportSchema>;
type Change = {
  section: 'organization' | 'branch' | 'numbering' | 'reference' | 'localization';
  scope: string;
  key: string;
  before: unknown;
  after: unknown;
};

function currentValue(row: Record<string, unknown>, field: FieldMap): unknown {
  return field.deserialize ? field.deserialize(row[field.column]) : (row[field.column] ?? null);
}

function collectFieldChanges(
  section: Change['section'],
  scope: string,
  row: Record<string, unknown>,
  input: Record<string, unknown>,
  fields: FieldMap[],
): Change[] {
  const changes: Change[] = [];
  for (const field of fields) {
    if (!(field.input in input) || field.input === 'logoAttachmentId') continue;
    const before = currentValue(row, field);
    const after = input[field.input];
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      changes.push({ section, scope, key: field.key, before, after });
    }
  }
  return changes;
}

async function branchMap(context: AuthContext) {
  const branches = await withSqliteRetry(() =>
    prisma.branch.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
      },
      select: { id: true, code: true },
    }),
  );
  return new Map(branches.map((branch) => [branch.code, branch.id]));
}

export async function exportConfiguration(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.export);
  requireAllBranches(context);
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: context.user.organizationId },
  });
  const branches = await prisma.branch.findMany({
    where: {
      organizationId: context.user.organizationId,
      ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
    },
    orderBy: { code: 'asc' },
  });
  const branchCodes = new Map(branches.map((branch) => [branch.id, branch.code]));
  const schemes = await prisma.numberingScheme.findMany({
    where: {
      organizationId: context.user.organizationId,
      ...(context.allBranches
        ? {}
        : { OR: [{ branchId: null }, { branchId: { in: [...context.branchIds] } }] }),
    },
    orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
  });
  const categories = await prisma.referenceDataCategory.findMany({
    where: {
      organizationId: context.user.organizationId,
      ...(context.allBranches
        ? {}
        : { OR: [{ branchId: null }, { branchId: { in: [...context.branchIds] } }] }),
    },
    include: { values: { orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }] } },
    orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
  });
  const localization = await prisma.localizationEntry.findMany({
    where: { organizationId: context.user.organizationId },
    orderBy: [{ namespace: 'asc' }, { key: 'asc' }, { locale: 'asc' }],
  });
  const orgRecord = organization as unknown as Record<string, unknown>;
  const organizationExport: Record<string, unknown> = {};
  for (const field of ORG_FIELDS) {
    if (field.input === 'logoAttachmentId') continue;
    organizationExport[field.input] = currentValue(orgRecord, field);
  }
  return {
    formatVersion: 1 as const,
    exportedAt: new Date().toISOString(),
    organization: organizationExport,
    branches: branches.map((branch) => {
      const row = branch as unknown as Record<string, unknown>;
      const output: Record<string, unknown> = { code: branch.code };
      for (const field of BRANCH_FIELDS) {
        if (field.input === 'logoAttachmentId') continue;
        output[field.input] = currentValue(row, field);
      }
      return output;
    }),
    numberingSchemes: schemes.map((scheme) => ({
      branchCode: scheme.branchId ? (branchCodes.get(scheme.branchId) ?? null) : null,
      code: scheme.code,
      nameEn: scheme.nameEn,
      nameAr: scheme.nameAr,
      entityType: scheme.entityType,
      prefix: scheme.prefix,
      includeBranchCode: scheme.includeBranchCode,
      includeAcademicYear: scheme.includeAcademicYear,
      separator: scheme.separator,
      minWidth: scheme.minWidth,
      resetPolicy: scheme.resetPolicy,
      isActive: scheme.isActive,
    })),
    referenceData: categories.map((category) => ({
      scope: category.branchId ? 'BRANCH' : 'ORGANIZATION',
      branchCode: category.branchId ? (branchCodes.get(category.branchId) ?? null) : null,
      code: category.code,
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      descriptionEn: category.descriptionEn,
      descriptionAr: category.descriptionAr,
      displayOrder: category.displayOrder,
      isActive: category.isActive,
      values: category.values.map((value) => ({
        code: value.code,
        labelEn: value.labelEn,
        labelAr: value.labelAr,
        descriptionEn: value.descriptionEn,
        descriptionAr: value.descriptionAr,
        displayOrder: value.displayOrder,
        isActive: value.isActive,
        effectiveFrom: value.effectiveFrom?.toISOString().slice(0, 10) ?? null,
        effectiveTo: value.effectiveTo?.toISOString().slice(0, 10) ?? null,
      })),
    })),
    localization: localization.map((entry) => ({
      namespace: entry.namespace,
      key: entry.key,
      locale: entry.locale,
      value: entry.value,
    })),
  };
}

async function buildPreview(context: AuthContext, input: ImportInput) {
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: context.user.organizationId },
  });
  const branches = await branchMap(context);
  const changes: Change[] = [];
  const errors: string[] = [];
  if (input.organization) {
    changes.push(
      ...collectFieldChanges(
        'organization',
        context.user.organizationId,
        organization as unknown as Record<string, unknown>,
        input.organization as Record<string, unknown>,
        ORG_FIELDS,
      ),
    );
  }
  const importedBranchCodes = new Set<string>();
  for (const branch of input.branches ?? []) {
    if (importedBranchCodes.has(branch.code)) {
      errors.push(`Duplicate branch code in import: ${branch.code}`);
      continue;
    }
    importedBranchCodes.add(branch.code);
    const branchId = branches.get(branch.code);
    if (!branchId) {
      errors.push(`Branch ${branch.code} does not exist and cannot be created by import`);
      continue;
    }
    const row = await prisma.branch.findUniqueOrThrow({ where: { id: branchId } });
    changes.push(
      ...collectFieldChanges(
        'branch',
        branch.code,
        row as unknown as Record<string, unknown>,
        branch as Record<string, unknown>,
        BRANCH_FIELDS,
      ),
    );
  }
  const importedSchemes = new Set<string>();
  for (const scheme of input.numberingSchemes ?? []) {
    const branchId = scheme.branchCode ? branches.get(scheme.branchCode) : null;
    if (!branchId) requireAllBranches(context);
    if (scheme.branchCode && !branchId) {
      errors.push(`Numbering scheme ${scheme.code} references unknown branch ${scheme.branchCode}`);
      continue;
    }
    const scopeKey = branchScopeKey(branchId ?? null);
    const uniqueKey = `${scopeKey}:${scheme.code}`;
    if (importedSchemes.has(uniqueKey)) {
      errors.push(`Duplicate numbering scheme in import: ${scheme.code}`);
      continue;
    }
    importedSchemes.add(uniqueKey);
    const existing = await prisma.numberingScheme.findFirst({
      where: {
        organizationId: context.user.organizationId,
        scopeKey,
        code: scheme.code,
      },
    });
    changes.push({
      section: 'numbering',
      scope: scopeKey,
      key: scheme.code,
      before: existing
        ? {
            nameEn: existing.nameEn,
            nameAr: existing.nameAr,
            prefix: existing.prefix,
            minWidth: existing.minWidth,
            resetPolicy: existing.resetPolicy,
            isActive: existing.isActive,
          }
        : null,
      after: {
        nameEn: scheme.nameEn,
        nameAr: scheme.nameAr,
        prefix: scheme.prefix,
        minWidth: scheme.minWidth,
        resetPolicy: scheme.resetPolicy,
        isActive: scheme.isActive,
      },
    });
  }
  const importedCategories = new Set<string>();
  for (const category of input.referenceData ?? []) {
    const branchId = category.branchCode ? branches.get(category.branchCode) : null;
    if (!branchId) requireAllBranches(context);
    if (category.branchCode && !branchId) {
      errors.push(
        `Reference category ${category.code} references unknown branch ${category.branchCode}`,
      );
      continue;
    }
    const scopeKey = branchScopeKey(branchId ?? null);
    const uniqueKey = `${scopeKey}:${category.code}`;
    if (importedCategories.has(uniqueKey)) {
      errors.push(`Duplicate reference category in import: ${category.code}`);
      continue;
    }
    importedCategories.add(uniqueKey);
    const existing = await prisma.referenceDataCategory.findFirst({
      where: { organizationId: context.user.organizationId, scopeKey, code: category.code },
      include: { values: true },
    });
    if (existing?.isSystem) {
      errors.push(`System reference category ${category.code} cannot be overwritten by import`);
      continue;
    }
    changes.push({
      section: 'reference',
      scope: scopeKey,
      key: category.code,
      before: existing
        ? { nameEn: existing.nameEn, nameAr: existing.nameAr, valueCount: existing.values.length }
        : null,
      after: {
        nameEn: category.nameEn,
        nameAr: category.nameAr,
        valueCount: category.values?.length ?? 0,
      },
    });
  }
  const importedTranslations = new Set<string>();
  for (const entry of input.localization ?? []) {
    const uniqueKey = `${entry.namespace}:${entry.key}:${entry.locale}`;
    if (importedTranslations.has(uniqueKey)) {
      errors.push(`Duplicate translation override in import: ${uniqueKey}`);
      continue;
    }
    importedTranslations.add(uniqueKey);
    const existing = await prisma.localizationEntry.findUnique({
      where: {
        organizationId_namespace_key_locale: {
          organizationId: context.user.organizationId,
          namespace: entry.namespace,
          key: entry.key,
          locale: entry.locale,
        },
      },
    });
    if (existing?.isProtected) {
      errors.push(`Protected translation ${uniqueKey} cannot be overwritten`);
      continue;
    }
    changes.push({
      section: 'localization',
      scope: 'ORGANIZATION',
      key: uniqueKey,
      before: existing?.value ?? null,
      after: entry.value,
    });
  }
  return { changes, errors };
}

export async function previewConfigurationImport(context: AuthContext, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.import);
  const parsed = configurationImportSchema.parse(input);
  const touchesOrganization =
    Boolean(parsed.organization) ||
    (parsed.localization?.length ?? 0) > 0 ||
    (parsed.referenceData ?? []).some((category) => !category.branchCode) ||
    (parsed.numberingSchemes ?? []).some((scheme) => !scheme.branchCode);
  if (touchesOrganization) requireAllBranches(context);
  const preview = await buildPreview(context, parsed);
  return {
    valid: preview.errors.length === 0,
    errors: preview.errors,
    changes: preview.changes,
    summary: {
      organization: preview.changes.filter((change) => change.section === 'organization').length,
      branches: preview.changes.filter((change) => change.section === 'branch').length,
      numbering: preview.changes.filter((change) => change.section === 'numbering').length,
      reference: preview.changes.filter((change) => change.section === 'reference').length,
      localization: preview.changes.filter((change) => change.section === 'localization').length,
    },
  };
}

async function applyOrganizationImport(
  context: AuthContext,
  input: ImportInput,
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
) {
  if (!input.organization) return;
  const organization = await tx.organization.findUniqueOrThrow({
    where: { id: context.user.organizationId },
  });
  const data: Record<string, unknown> = {};
  const changes: Change[] = collectFieldChanges(
    'organization',
    context.user.organizationId,
    organization as unknown as Record<string, unknown>,
    input.organization as Record<string, unknown>,
    ORG_FIELDS,
  );
  for (const change of changes) {
    const field = ORG_FIELDS.find((candidate) => candidate.key === change.key);
    if (!field) continue;
    data[field.column] = field.serialize ? field.serialize(change.after) : change.after;
    await recordConfigurationChange(tx, context, {
      scope: 'ORGANIZATION',
      scopeId: context.user.organizationId,
      key: change.key,
      valueType: field.type,
      previousValue: change.before,
      newValue: change.after,
      outcome: 'IMPORTED',
      reason: 'Configuration import',
    });
  }
  if (Object.keys(data).length > 0) {
    await tx.organization.update({ where: { id: context.user.organizationId }, data });
  }
}

async function applyBranchImport(
  context: AuthContext,
  input: ImportInput,
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
) {
  const branches = await branchMap(context);
  for (const branch of input.branches ?? []) {
    const branchId = branches.get(branch.code);
    if (!branchId)
      throw settingsError(400, 'unknown_branch', `Branch ${branch.code} was not found`);
    const row = await tx.branch.findUniqueOrThrow({ where: { id: branchId } });
    const changes = collectFieldChanges(
      'branch',
      branch.code,
      row as unknown as Record<string, unknown>,
      branch as Record<string, unknown>,
      BRANCH_FIELDS,
    );
    const data: Record<string, unknown> = {};
    for (const change of changes) {
      const field = BRANCH_FIELDS.find((candidate) => candidate.key === change.key);
      if (!field) continue;
      data[field.column] = field.serialize ? field.serialize(change.after) : change.after;
      await recordConfigurationChange(tx, context, {
        scope: 'BRANCH',
        scopeId: branchId,
        branchId,
        key: change.key,
        valueType: field.type,
        previousValue: change.before,
        newValue: change.after,
        outcome: 'IMPORTED',
        reason: 'Configuration import',
      });
    }
    if (Object.keys(data).length > 0) {
      await tx.branch.update({ where: { id: branchId }, data });
    }
  }
}

async function applyNumberingImport(
  context: AuthContext,
  input: ImportInput,
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
) {
  const branches = await branchMap(context);
  for (const scheme of input.numberingSchemes ?? []) {
    const branchId = scheme.branchCode ? branches.get(scheme.branchCode) : null;
    if (scheme.branchCode && !branchId) {
      throw settingsError(400, 'unknown_branch', `Branch ${scheme.branchCode} was not found`);
    }
    const scopeKey = branchScopeKey(branchId ?? null);
    const existing = await tx.numberingScheme.findFirst({
      where: {
        organizationId: context.user.organizationId,
        scopeKey,
        code: scheme.code,
      },
    });
    const data = {
      nameEn: scheme.nameEn,
      nameAr: scheme.nameAr,
      prefix: scheme.prefix ?? '',
      includeBranchCode: scheme.includeBranchCode ?? false,
      includeAcademicYear: scheme.includeAcademicYear ?? false,
      separator: scheme.separator ?? '-',
      minWidth: scheme.minWidth ?? 6,
      resetPolicy: scheme.resetPolicy ?? 'NEVER',
      isActive: scheme.isActive ?? true,
    };
    if (existing) {
      const updated = await tx.numberingScheme.update({
        where: { id: existing.id },
        data: { ...data, updatedBy: context.user.id },
      });
      await recordConfigurationChange(tx, context, {
        scope: branchId ? 'BRANCH' : 'ORGANIZATION',
        scopeId: branchId ?? context.user.organizationId,
        branchId,
        key: `numbering.${scheme.code}`,
        valueType: 'json' satisfies SettingValueType,
        previousValue: existing,
        newValue: updated,
        outcome: 'IMPORTED',
        reason: 'Configuration import',
      });
    } else {
      const created = await tx.numberingScheme.create({
        data: {
          organizationId: context.user.organizationId,
          branchId,
          scopeKey,
          code: scheme.code,
          entityType: scheme.entityType,
          ...data,
          createdBy: context.user.id,
        },
      });
      await recordConfigurationChange(tx, context, {
        scope: branchId ? 'BRANCH' : 'ORGANIZATION',
        scopeId: branchId ?? context.user.organizationId,
        branchId,
        key: `numbering.${scheme.code}`,
        valueType: 'json' satisfies SettingValueType,
        previousValue: null,
        newValue: created,
        outcome: 'IMPORTED',
        reason: 'Configuration import',
      });
    }
  }
}

async function applyReferenceImport(
  context: AuthContext,
  input: ImportInput,
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
) {
  const branches = await branchMap(context);
  for (const category of input.referenceData ?? []) {
    const branchId = category.branchCode ? branches.get(category.branchCode) : null;
    if (category.branchCode && !branchId) {
      throw settingsError(400, 'unknown_branch', `Branch ${category.branchCode} was not found`);
    }
    const scopeKey = branchScopeKey(branchId ?? null);
    let existing = await tx.referenceDataCategory.findFirst({
      where: { organizationId: context.user.organizationId, scopeKey, code: category.code },
    });
    if (existing?.isSystem) {
      throw settingsError(
        409,
        'system_reference',
        `System reference category ${category.code} cannot be imported`,
      );
    }
    if (existing) {
      existing = await tx.referenceDataCategory.update({
        where: { id: existing.id },
        data: {
          nameEn: category.nameEn,
          nameAr: category.nameAr,
          descriptionEn: category.descriptionEn ?? null,
          descriptionAr: category.descriptionAr ?? null,
          displayOrder: category.displayOrder ?? existing.displayOrder,
          isActive: category.isActive ?? existing.isActive,
          updatedBy: context.user.id,
        },
      });
    } else {
      existing = await tx.referenceDataCategory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId,
          scopeKey,
          code: category.code,
          nameEn: category.nameEn,
          nameAr: category.nameAr,
          descriptionEn: category.descriptionEn ?? null,
          descriptionAr: category.descriptionAr ?? null,
          displayOrder: category.displayOrder ?? 0,
          isActive: category.isActive ?? true,
          createdBy: context.user.id,
        },
      });
    }
    for (const value of category.values ?? []) {
      const current = await tx.referenceDataValue.findFirst({
        where: {
          organizationId: context.user.organizationId,
          categoryId: existing.id,
          code: value.code,
        },
      });
      if (current?.isSystem) continue;
      const valueData = {
        labelEn: value.labelEn,
        labelAr: value.labelAr,
        descriptionEn: value.descriptionEn ?? null,
        descriptionAr: value.descriptionAr ?? null,
        displayOrder: value.displayOrder ?? 0,
        isActive: value.isActive ?? true,
        effectiveFrom: value.effectiveFrom
          ? new Date(`${value.effectiveFrom}T00:00:00.000Z`)
          : null,
        effectiveTo: value.effectiveTo ? new Date(`${value.effectiveTo}T00:00:00.000Z`) : null,
      };
      if (current) {
        await tx.referenceDataValue.update({
          where: { id: current.id },
          data: { ...valueData, updatedBy: context.user.id },
        });
      } else {
        await tx.referenceDataValue.create({
          data: {
            organizationId: context.user.organizationId,
            categoryId: existing.id,
            code: value.code,
            ...valueData,
            createdBy: context.user.id,
          },
        });
      }
    }
    await recordConfigurationChange(tx, context, {
      scope: branchId ? 'BRANCH' : 'ORGANIZATION',
      scopeId: branchId ?? context.user.organizationId,
      branchId,
      key: `reference.category.${category.code}`,
      valueType: 'json',
      previousValue: null,
      newValue: {
        nameEn: category.nameEn,
        nameAr: category.nameAr,
        values: category.values?.length ?? 0,
      },
      outcome: 'IMPORTED',
      reason: 'Configuration import',
    });
  }
}

async function applyLocalizationImport(
  context: AuthContext,
  input: ImportInput,
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
) {
  for (const entry of input.localization ?? []) {
    requireAllBranches(context);
    const existing = await tx.localizationEntry.findUnique({
      where: {
        organizationId_namespace_key_locale: {
          organizationId: context.user.organizationId,
          namespace: entry.namespace,
          key: entry.key,
          locale: entry.locale,
        },
      },
    });
    if (existing?.isProtected) {
      throw settingsError(
        409,
        'protected_translation',
        'Protected translations cannot be imported',
      );
    }
    await tx.localizationEntry.upsert({
      where: {
        organizationId_namespace_key_locale: {
          organizationId: context.user.organizationId,
          namespace: entry.namespace,
          key: entry.key,
          locale: entry.locale,
        },
      },
      create: {
        organizationId: context.user.organizationId,
        namespace: entry.namespace,
        key: entry.key,
        locale: entry.locale,
        value: entry.value,
        updatedBy: context.user.id,
      },
      update: {
        value: entry.value,
        version: { increment: 1 },
        updatedBy: context.user.id,
      },
    });
    await recordConfigurationChange(tx, context, {
      scope: 'ORGANIZATION',
      scopeId: context.user.organizationId,
      key: `translation.${entry.namespace}.${entry.key}.${entry.locale}`,
      valueType: 'string',
      previousValue: existing?.value ?? null,
      newValue: entry.value,
      outcome: 'IMPORTED',
      reason: 'Configuration import',
    });
  }
}

export async function applyConfigurationImport(context: AuthContext, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.import);
  const parsed = configurationImportSchema.parse(input);
  if (parsed.organization) requireAllBranches(context);
  const preview = await buildPreview(context, parsed);
  if (preview.errors.length > 0) {
    throw settingsError(400, 'invalid_import', preview.errors.join('; '));
  }
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await applyOrganizationImport(context, parsed, tx);
      await applyBranchImport(context, parsed, tx);
      await applyNumberingImport(context, parsed, tx);
      await applyReferenceImport(context, parsed, tx);
      await applyLocalizationImport(context, parsed, tx);
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SETTINGS_AUDIT_ACTIONS.configurationImported,
        entityType: 'Organization',
        entityId: context.user.organizationId,
        details: { changes: preview.changes.length },
      });
    }),
  );
  const summary = {
    organization: preview.changes.filter((change) => change.section === 'organization').length,
    branches: preview.changes.filter((change) => change.section === 'branch').length,
    numbering: preview.changes.filter((change) => change.section === 'numbering').length,
    reference: preview.changes.filter((change) => change.section === 'reference').length,
    localization: preview.changes.filter((change) => change.section === 'localization').length,
  };
  return { applied: true, changes: preview.changes.length, summary };
}

export async function getExportSummary(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.export);
  requireAllBranches(context);
  const [branches, schemes, categories, localization] = await withSqliteRetry(() =>
    Promise.all([
      prisma.branch.count({ where: { organizationId: context.user.organizationId } }),
      prisma.numberingScheme.count({ where: { organizationId: context.user.organizationId } }),
      prisma.referenceDataCategory.count({
        where: { organizationId: context.user.organizationId },
      }),
      prisma.localizationEntry.count({ where: { organizationId: context.user.organizationId } }),
    ]),
  );
  return { branches, schemes, categories, localization };
}
