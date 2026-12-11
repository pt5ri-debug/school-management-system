import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import { inspectLogoImage } from '../branding/image';
import { getEnvironment } from '../env';
import { assertBranchAccess, hasAnyPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { deleteUpload, readUpload, saveUpload, StorageError } from '../storage';
import {
  MAX_LOGO_BYTES,
  SETTINGS_AUDIT_ACTIONS,
  SETTINGS_PERMISSIONS,
  SETTING_DEFINITION_MAP,
  type SettingValueType,
} from './constants';
import {
  assertValidTimeZone,
  branchSettingsSchema,
  brandingSettingsSchema,
  localizationSettingsSchema,
  organizationProfileSchema,
  printingSettingsSchema,
  regionalSettingsSchema,
} from './schemas';
import {
  optionalString,
  parseJsonArray,
  recordConfigurationChange,
  requireAllBranches,
  requireAnyPermission,
  requirePermission,
  settingsError,
} from './shared';

type OrganizationRow = Prisma.OrganizationGetPayload<{ include: { logoAttachment: true } }>;
type BranchRow = Prisma.BranchGetPayload<{ include: { logoAttachment: true } }>;

export interface FieldMap {
  key: string;
  input: string;
  column: string;
  type: SettingValueType;
  serialize?: (value: unknown) => unknown;
  deserialize?: (value: unknown) => unknown;
}

export const ORG_FIELDS: FieldMap[] = [
  { key: 'organization.nameEn', input: 'nameEn', column: 'nameEn', type: 'string' },
  { key: 'organization.nameAr', input: 'nameAr', column: 'nameAr', type: 'string' },
  { key: 'organization.shortNameEn', input: 'shortNameEn', column: 'shortNameEn', type: 'string' },
  { key: 'organization.shortNameAr', input: 'shortNameAr', column: 'shortNameAr', type: 'string' },
  { key: 'organization.sloganEn', input: 'sloganEn', column: 'sloganEn', type: 'string' },
  { key: 'organization.sloganAr', input: 'sloganAr', column: 'sloganAr', type: 'string' },
  { key: 'organization.legalNameEn', input: 'legalNameEn', column: 'legalNameEn', type: 'string' },
  { key: 'organization.legalNameAr', input: 'legalNameAr', column: 'legalNameAr', type: 'string' },
  {
    key: 'organization.registrationNumber',
    input: 'registrationNumber',
    column: 'registrationNumber',
    type: 'string',
  },
  { key: 'organization.phone', input: 'phone', column: 'phone', type: 'string' },
  { key: 'organization.email', input: 'email', column: 'email', type: 'string' },
  { key: 'organization.website', input: 'website', column: 'website', type: 'string' },
  { key: 'organization.addressEn', input: 'addressEn', column: 'addressEn', type: 'string' },
  { key: 'organization.addressAr', input: 'addressAr', column: 'addressAr', type: 'string' },
  {
    key: 'localization.defaultLocale',
    input: 'defaultLocale',
    column: 'defaultLocale',
    type: 'enum',
  },
  {
    key: 'localization.supportedLocales',
    input: 'supportedLocales',
    column: 'supportedLocalesJson',
    type: 'json',
    serialize: (value) => JSON.stringify(value),
    deserialize: (value) => parseJsonArray(String(value ?? '')),
  },
  {
    key: 'localization.documentLanguage',
    input: 'documentLanguage',
    column: 'documentLanguage',
    type: 'enum',
  },
  { key: 'regional.timeZone', input: 'timeZone', column: 'timeZone', type: 'string' },
  { key: 'regional.dateFormat', input: 'dateFormat', column: 'dateFormat', type: 'enum' },
  { key: 'regional.timeFormat', input: 'timeFormat', column: 'timeFormat', type: 'enum' },
  { key: 'regional.calendar', input: 'calendar', column: 'calendar', type: 'enum' },
  { key: 'regional.numberFormat', input: 'numberFormat', column: 'numberFormat', type: 'enum' },
  { key: 'regional.weekStartsOn', input: 'weekStartsOn', column: 'weekStartsOn', type: 'integer' },
  { key: 'branding.theme', input: 'theme', column: 'theme', type: 'enum' },
  {
    key: 'branding.loginMessageEn',
    input: 'loginMessageEn',
    column: 'loginMessageEn',
    type: 'string',
  },
  {
    key: 'branding.loginMessageAr',
    input: 'loginMessageAr',
    column: 'loginMessageAr',
    type: 'string',
  },
  { key: 'printing.paperSize', input: 'printPaperSize', column: 'printPaperSize', type: 'enum' },
  {
    key: 'printing.orientation',
    input: 'printOrientation',
    column: 'printOrientation',
    type: 'enum',
  },
  { key: 'printing.marginMm', input: 'printMarginMm', column: 'printMarginMm', type: 'integer' },
  { key: 'printing.headerEn', input: 'printHeaderEn', column: 'printHeaderEn', type: 'string' },
  { key: 'printing.headerAr', input: 'printHeaderAr', column: 'printHeaderAr', type: 'string' },
  { key: 'printing.footerEn', input: 'printFooterEn', column: 'printFooterEn', type: 'string' },
  { key: 'printing.footerAr', input: 'printFooterAr', column: 'printFooterAr', type: 'string' },
  {
    key: 'printing.showPageNumbers',
    input: 'printShowPageNumbers',
    column: 'printShowPageNumbers',
    type: 'boolean',
  },
];

export const BRANCH_FIELDS: FieldMap[] = [
  { key: 'branch.nameEn', input: 'nameEn', column: 'nameEn', type: 'string' },
  { key: 'branch.nameAr', input: 'nameAr', column: 'nameAr', type: 'string' },
  { key: 'branch.phone', input: 'phone', column: 'phone', type: 'string' },
  { key: 'branch.email', input: 'email', column: 'email', type: 'string' },
  { key: 'branch.addressEn', input: 'addressEn', column: 'addressEn', type: 'string' },
  { key: 'branch.addressAr', input: 'addressAr', column: 'addressAr', type: 'string' },
  { key: 'branch.defaultLocale', input: 'defaultLocale', column: 'defaultLocale', type: 'enum' },
  {
    key: 'branch.workingDays',
    input: 'workingDays',
    column: 'workingDaysJson',
    type: 'json',
    serialize: (value) => JSON.stringify(value),
    deserialize: (value) => {
      try {
        const parsed = JSON.parse(String(value ?? '[]')) as unknown;
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },
  },
  { key: 'branch.opensAt', input: 'opensAt', column: 'opensAt', type: 'time' },
  { key: 'branch.closesAt', input: 'closesAt', column: 'closesAt', type: 'time' },
  { key: 'branch.dateFormat', input: 'dateFormat', column: 'dateFormat', type: 'enum' },
  {
    key: 'branch.printHeaderEn',
    input: 'printHeaderEn',
    column: 'printHeaderEn',
    type: 'string',
  },
  {
    key: 'branch.printHeaderAr',
    input: 'printHeaderAr',
    column: 'printHeaderAr',
    type: 'string',
  },
  {
    key: 'branch.printFooterEn',
    input: 'printFooterEn',
    column: 'printFooterEn',
    type: 'string',
  },
  {
    key: 'branch.printFooterAr',
    input: 'printFooterAr',
    column: 'printFooterAr',
    type: 'string',
  },
  {
    key: 'branch.documentNumberPrefix',
    input: 'documentNumberPrefix',
    column: 'documentNumberPrefix',
    type: 'string',
  },
];

function logoView(
  attachment: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null,
  scope: 'organization' | 'branch',
  branchId?: string | null,
) {
  if (!attachment) return null;
  const params = new URLSearchParams({ scope });
  if (branchId) params.set('branchId', branchId);
  return {
    id: attachment.id,
    fileName: attachment.originalName,
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    url: `/api/v1/admin/settings/branding/logo?${params.toString()}`,
  };
}

export function organizationView(row: OrganizationRow) {
  return {
    id: row.id,
    slug: row.slug,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    shortNameEn: row.shortNameEn,
    shortNameAr: row.shortNameAr,
    sloganEn: row.sloganEn,
    sloganAr: row.sloganAr,
    legalNameEn: row.legalNameEn,
    legalNameAr: row.legalNameAr,
    registrationNumber: row.registrationNumber,
    phone: row.phone,
    email: row.email,
    website: row.website,
    addressEn: row.addressEn,
    addressAr: row.addressAr,
    defaultLocale: row.defaultLocale,
    supportedLocales: parseJsonArray(row.supportedLocalesJson),
    timeZone: row.timeZone,
    baseCurrencyCode: row.baseCurrencyCode,
    currencyPrecision: row.currencyPrecision,
    roundingMode: row.roundingMode,
    dateFormat: row.dateFormat,
    timeFormat: row.timeFormat,
    calendar: row.calendar,
    numberFormat: row.numberFormat,
    weekStartsOn: row.weekStartsOn,
    documentLanguage: row.documentLanguage,
    theme: row.theme,
    loginMessageEn: row.loginMessageEn,
    loginMessageAr: row.loginMessageAr,
    printPaperSize: row.printPaperSize,
    printOrientation: row.printOrientation,
    printMarginMm: row.printMarginMm,
    printHeaderEn: row.printHeaderEn,
    printHeaderAr: row.printHeaderAr,
    printFooterEn: row.printFooterEn,
    printFooterAr: row.printFooterAr,
    printShowPageNumbers: row.printShowPageNumbers,
    logo: logoView(row.logoAttachment, 'organization'),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function branchView(row: BranchRow) {
  return {
    id: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    phone: row.phone,
    email: row.email,
    addressEn: row.addressEn,
    addressAr: row.addressAr,
    isActive: row.isActive,
    defaultLocale: row.defaultLocale,
    workingDays: (() => {
      try {
        const parsed = JSON.parse(row.workingDaysJson) as unknown;
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
    opensAt: row.opensAt,
    closesAt: row.closesAt,
    dateFormat: row.dateFormat,
    printHeaderEn: row.printHeaderEn,
    printHeaderAr: row.printHeaderAr,
    printFooterEn: row.printFooterEn,
    printFooterAr: row.printFooterAr,
    documentNumberPrefix: row.documentNumberPrefix,
    logo: logoView(row.logoAttachment, 'branch', row.id),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getOrganizationSettings(context: AuthContext) {
  requireAnyPermission(context, [
    SETTINGS_PERMISSIONS.organizationView,
    SETTINGS_PERMISSIONS.dashboardView,
    SETTINGS_PERMISSIONS.organizationEdit,
    SETTINGS_PERMISSIONS.languageManage,
    SETTINGS_PERMISSIONS.regionalManage,
    SETTINGS_PERMISSIONS.printingManage,
    SETTINGS_PERMISSIONS.brandingManage,
  ]);
  const row = await withSqliteRetry(() =>
    prisma.organization.findUniqueOrThrow({
      where: { id: context.user.organizationId },
      include: { logoAttachment: true },
    }),
  );
  return organizationView(row);
}

export async function listBranchSettings(context: AuthContext) {
  requireAnyPermission(context, [
    SETTINGS_PERMISSIONS.branchView,
    SETTINGS_PERMISSIONS.branchEdit,
    SETTINGS_PERMISSIONS.dashboardView,
  ]);
  const rows = await withSqliteRetry(() =>
    prisma.branch.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
      },
      include: { logoAttachment: true },
      orderBy: { code: 'asc' },
    }),
  );
  return rows.map(branchView);
}

export async function getBranchSettings(context: AuthContext, branchId: string) {
  requireAnyPermission(context, [
    SETTINGS_PERMISSIONS.branchView,
    SETTINGS_PERMISSIONS.branchEdit,
    SETTINGS_PERMISSIONS.dashboardView,
  ]);
  await assertBranchAccess(context, branchId);
  const row = await withSqliteRetry(() =>
    prisma.branch.findFirstOrThrow({
      where: { id: branchId, organizationId: context.user.organizationId },
      include: { logoAttachment: true },
    }),
  );
  return branchView(row);
}

async function updateFields(
  context: AuthContext,
  input: Record<string, unknown>,
  fields: FieldMap[],
  permission: string,
  scope: 'ORGANIZATION' | 'BRANCH',
  scopeId: string,
  branchId: string | null,
  reason: string | null,
  auditAction: string,
  mutate: (tx: Prisma.TransactionClient, data: Record<string, unknown>) => Promise<void>,
  outcome: 'APPLIED' | 'RESTORED' | 'IMPORTED' = 'APPLIED',
): Promise<void> {
  requirePermission(context, permission);
  if (scope === 'ORGANIZATION') requireAllBranches(context);
  if (scope === 'BRANCH') await assertBranchAccess(context, branchId);
  const row =
    scope === 'ORGANIZATION'
      ? await withSqliteRetry(() =>
          prisma.organization.findUniqueOrThrow({ where: { id: context.user.organizationId } }),
        )
      : await withSqliteRetry(() =>
          prisma.branch.findFirstOrThrow({
            where: { id: scopeId, organizationId: context.user.organizationId },
          }),
        );
  const data: Record<string, unknown> = {};
  const changes: Array<{ key: string; type: SettingValueType; before: unknown; after: unknown }> =
    [];
  for (const field of fields) {
    if (!(field.input in input)) continue;
    const next = field.serialize ? field.serialize(input[field.input]) : input[field.input];
    const before = field.deserialize
      ? field.deserialize((row as unknown as Record<string, unknown>)[field.column])
      : (row as unknown as Record<string, unknown>)[field.column];
    if (JSON.stringify(before) === JSON.stringify(next)) continue;
    data[field.column] = next;
    changes.push({ key: field.key, type: field.type, before, after: next });
  }
  if (changes.length === 0) return;
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await mutate(tx, data);
      for (const change of changes) {
        await recordConfigurationChange(tx, context, {
          scope,
          scopeId,
          branchId,
          key: change.key,
          valueType: change.type,
          previousValue: change.before,
          newValue: change.after,
          reason,
          outcome,
          sensitive: SETTING_DEFINITION_MAP.get(change.key)?.securitySensitive ?? false,
        });
      }
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: auditAction,
        entityType: scope === 'ORGANIZATION' ? 'Organization' : 'Branch',
        entityId: scopeId,
        details: { keys: changes.map((change) => change.key) },
      });
    }),
  );
}

export async function updateOrganizationProfile(
  context: AuthContext,
  input: unknown,
  reason: string | null = null,
) {
  const parsed = organizationProfileSchema.parse(input);
  await updateFields(
    context,
    parsed,
    ORG_FIELDS,
    SETTINGS_PERMISSIONS.organizationEdit,
    'ORGANIZATION',
    context.user.organizationId,
    null,
    reason,
    SETTINGS_AUDIT_ACTIONS.organizationUpdated,
    (tx, data) =>
      tx.organization.update({ where: { id: context.user.organizationId }, data }).then(() => {}),
  );
  return getOrganizationSettings(context);
}

export async function updateLocalizationSettings(
  context: AuthContext,
  input: unknown,
  reason: string | null = null,
) {
  const parsed = localizationSettingsSchema.parse(input);
  await updateFields(
    context,
    parsed,
    ORG_FIELDS,
    SETTINGS_PERMISSIONS.languageManage,
    'ORGANIZATION',
    context.user.organizationId,
    null,
    reason,
    SETTINGS_AUDIT_ACTIONS.localizationUpdated,
    (tx, data) =>
      tx.organization.update({ where: { id: context.user.organizationId }, data }).then(() => {}),
  );
  return getOrganizationSettings(context);
}

export async function updateRegionalSettings(
  context: AuthContext,
  input: unknown,
  reason: string | null = null,
) {
  const parsed = regionalSettingsSchema.parse(input);
  if (parsed.timeZone && !assertValidTimeZone(parsed.timeZone)) {
    throw settingsError(400, 'invalid_time_zone', 'The time zone is not recognized');
  }
  await updateFields(
    context,
    parsed,
    ORG_FIELDS,
    SETTINGS_PERMISSIONS.regionalManage,
    'ORGANIZATION',
    context.user.organizationId,
    null,
    reason,
    SETTINGS_AUDIT_ACTIONS.regionalUpdated,
    (tx, data) =>
      tx.organization.update({ where: { id: context.user.organizationId }, data }).then(() => {}),
  );
  return getOrganizationSettings(context);
}

export async function updateBrandingSettings(
  context: AuthContext,
  input: unknown,
  reason: string | null = null,
) {
  const parsed = brandingSettingsSchema.parse(input);
  await updateFields(
    context,
    parsed,
    ORG_FIELDS,
    SETTINGS_PERMISSIONS.brandingManage,
    'ORGANIZATION',
    context.user.organizationId,
    null,
    reason,
    SETTINGS_AUDIT_ACTIONS.brandingUpdated,
    (tx, data) =>
      tx.organization.update({ where: { id: context.user.organizationId }, data }).then(() => {}),
  );
  return getOrganizationSettings(context);
}

export async function updatePrintingSettings(
  context: AuthContext,
  input: unknown,
  reason: string | null = null,
) {
  const parsed = printingSettingsSchema.parse(input);
  await updateFields(
    context,
    parsed,
    ORG_FIELDS,
    SETTINGS_PERMISSIONS.printingManage,
    'ORGANIZATION',
    context.user.organizationId,
    null,
    reason,
    SETTINGS_AUDIT_ACTIONS.organizationUpdated,
    (tx, data) =>
      tx.organization.update({ where: { id: context.user.organizationId }, data }).then(() => {}),
  );
  return getOrganizationSettings(context);
}

export async function updateBranchSettings(
  context: AuthContext,
  branchId: string,
  input: unknown,
  reason: string | null = null,
) {
  const parsed = branchSettingsSchema.parse(input);
  await updateFields(
    context,
    parsed,
    BRANCH_FIELDS,
    SETTINGS_PERMISSIONS.branchEdit,
    'BRANCH',
    branchId,
    branchId,
    reason,
    SETTINGS_AUDIT_ACTIONS.branchUpdated,
    (tx, data) =>
      tx.branch
        .update({
          where: {
            organizationId_id: { organizationId: context.user.organizationId, id: branchId },
          },
          data,
        })
        .then(() => {}),
  );
  return getBranchSettings(context, branchId);
}

const LOGO_EXTENSIONS: Record<string, readonly string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
};

async function validateLogo(file: unknown): Promise<File> {
  if (!(file instanceof File)) throw settingsError(400, 'file_required', 'A logo file is required');
  const limit = getEnvironment().MAX_LOGO_BYTES ?? MAX_LOGO_BYTES;
  if (file.size > limit) {
    throw settingsError(
      413,
      'too_large',
      `The logo exceeds the ${Math.round(limit / 1024)} KB limit`,
    );
  }
  const allowedExtensions = LOGO_EXTENSIONS[file.type];
  if (!allowedExtensions) {
    throw settingsError(415, 'unsupported_type', 'Only PNG, JPEG, and WebP logos are allowed');
  }
  const extension = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
  if (!allowedExtensions.includes(extension)) {
    throw settingsError(415, 'extension_mismatch', 'The logo extension does not match its type');
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const image = inspectLogoImage(bytes);
  if (!image || image.mimeType !== file.type) {
    throw settingsError(
      415,
      'invalid_image',
      'The logo content is not a valid PNG, JPEG, or WebP image',
    );
  }
  if (image.width < 16 || image.height < 16) {
    throw settingsError(400, 'image_too_small', 'The logo must be at least 16 by 16 pixels');
  }
  if (image.width > 4096 || image.height > 4096) {
    throw settingsError(400, 'image_too_large', 'The logo must not exceed 4096 by 4096 pixels');
  }
  return file;
}

export async function uploadLogo(
  context: AuthContext,
  form: FormData,
  scope: 'organization' | 'branch',
  branchId: string | null,
) {
  requirePermission(context, SETTINGS_PERMISSIONS.brandingManage);
  if (scope === 'branch') {
    if (!branchId) throw settingsError(400, 'branch_required', 'A branch is required');
    await assertBranchAccess(context, branchId);
  } else {
    requireAllBranches(context);
  }
  const file = await validateLogo(form.get('file'));
  let stored: Awaited<ReturnType<typeof saveUpload>>;
  try {
    stored = await saveUpload(file, {
      organizationId: context.user.organizationId,
      branchId: branchId ?? undefined,
    });
  } catch (error) {
    if (error instanceof StorageError) {
      throw settingsError(400, error.code, error.message);
    }
    throw error;
  }
  try {
    const result = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const attachment = await tx.attachment.create({
          data: {
            organizationId: context.user.organizationId,
            branchId,
            originalName: stored.originalName,
            storedName: stored.storedName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            storagePath: stored.storagePath,
          },
        });
        const previous =
          scope === 'organization'
            ? await tx.organization.findUniqueOrThrow({
                where: { id: context.user.organizationId },
                select: { logoAttachmentId: true },
              })
            : await tx.branch.findFirstOrThrow({
                where: { id: branchId ?? '', organizationId: context.user.organizationId },
                select: { logoAttachmentId: true },
              });
        if (scope === 'organization') {
          await tx.organization.update({
            where: { id: context.user.organizationId },
            data: { logoAttachmentId: attachment.id },
          });
        } else {
          await tx.branch.update({
            where: {
              organizationId_id: {
                organizationId: context.user.organizationId,
                id: branchId ?? '',
              },
            },
            data: { logoAttachmentId: attachment.id },
          });
        }
        await recordConfigurationChange(tx, context, {
          scope: scope === 'organization' ? 'ORGANIZATION' : 'BRANCH',
          scopeId: scope === 'organization' ? context.user.organizationId : (branchId ?? ''),
          branchId,
          key: scope === 'organization' ? 'organization.logo' : 'branch.logo',
          valueType: 'string',
          previousValue: previous.logoAttachmentId,
          newValue: attachment.id,
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SETTINGS_AUDIT_ACTIONS.brandingUpdated,
          entityType: scope === 'organization' ? 'Organization' : 'Branch',
          entityId: scope === 'organization' ? context.user.organizationId : (branchId ?? ''),
          details: { logoAttachmentId: attachment.id },
        });
        return { attachment, previousId: previous.logoAttachmentId };
      }),
    );
    if (result.previousId && result.previousId !== result.attachment.id) {
      const old = await prisma.attachment
        .findFirst({
          where: { id: result.previousId, organizationId: context.user.organizationId },
        })
        .catch(() => null);
      if (old) {
        await prisma.attachment.delete({ where: { id: old.id } }).catch(() => undefined);
        await deleteUpload(old.storagePath).catch(() => undefined);
      }
    }
    return scope === 'organization'
      ? getOrganizationSettings(context)
      : getBranchSettings(context, branchId ?? '');
  } catch (error) {
    await deleteUpload(stored.storagePath).catch(() => undefined);
    throw error;
  }
}

export async function getLogoFile(
  context: AuthContext,
  scope: 'organization' | 'branch',
  branchId: string | null,
) {
  if (scope === 'organization') {
    requireAnyPermission(context, [
      SETTINGS_PERMISSIONS.organizationView,
      SETTINGS_PERMISSIONS.brandingManage,
      SETTINGS_PERMISSIONS.dashboardView,
    ]);
  } else {
    if (!branchId) throw settingsError(400, 'branch_required', 'A branch is required');
    await assertBranchAccess(context, branchId);
    requireAnyPermission(context, [
      SETTINGS_PERMISSIONS.branchView,
      SETTINGS_PERMISSIONS.brandingManage,
      SETTINGS_PERMISSIONS.dashboardView,
    ]);
  }
  const row =
    scope === 'organization'
      ? await prisma.organization.findUniqueOrThrow({
          where: { id: context.user.organizationId },
          select: { logoAttachmentId: true },
        })
      : await prisma.branch.findFirstOrThrow({
          where: { id: branchId ?? '', organizationId: context.user.organizationId },
          select: { logoAttachmentId: true },
        });
  if (!row.logoAttachmentId) throw settingsError(404, 'logo_not_found', 'No logo is configured');
  const attachment = await prisma.attachment.findFirst({
    where: { id: row.logoAttachmentId, organizationId: context.user.organizationId },
  });
  if (!attachment) throw settingsError(404, 'logo_not_found', 'No logo is configured');
  const bytes = await readUpload(attachment.storagePath);
  return {
    bytes,
    mimeType: attachment.mimeType,
    fileName: attachment.originalName,
    sizeBytes: attachment.sizeBytes,
  };
}

export async function removeLogo(
  context: AuthContext,
  scope: 'organization' | 'branch',
  branchId: string | null,
) {
  requirePermission(context, SETTINGS_PERMISSIONS.brandingManage);
  if (scope === 'branch') {
    if (!branchId) throw settingsError(400, 'branch_required', 'A branch is required');
    await assertBranchAccess(context, branchId);
  } else {
    requireAllBranches(context);
  }
  const previous =
    scope === 'organization'
      ? await prisma.organization.findUniqueOrThrow({
          where: { id: context.user.organizationId },
          select: { logoAttachmentId: true },
        })
      : await prisma.branch.findFirstOrThrow({
          where: { id: branchId ?? '', organizationId: context.user.organizationId },
          select: { logoAttachmentId: true },
        });
  if (!previous.logoAttachmentId) return;
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (scope === 'organization') {
        await tx.organization.update({
          where: { id: context.user.organizationId },
          data: { logoAttachmentId: null },
        });
      } else {
        await tx.branch.update({
          where: {
            organizationId_id: { organizationId: context.user.organizationId, id: branchId ?? '' },
          },
          data: { logoAttachmentId: null },
        });
      }
      await recordConfigurationChange(tx, context, {
        scope: scope === 'organization' ? 'ORGANIZATION' : 'BRANCH',
        scopeId: scope === 'organization' ? context.user.organizationId : (branchId ?? ''),
        branchId,
        key: scope === 'organization' ? 'organization.logo' : 'branch.logo',
        valueType: 'string',
        previousValue: previous.logoAttachmentId,
        newValue: null,
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SETTINGS_AUDIT_ACTIONS.brandingUpdated,
        entityType: scope === 'organization' ? 'Organization' : 'Branch',
        entityId: scope === 'organization' ? context.user.organizationId : (branchId ?? ''),
        details: { logoRemoved: true },
      });
    }),
  );
  const old = await prisma.attachment
    .findFirst({
      where: { id: previous.logoAttachmentId, organizationId: context.user.organizationId },
    })
    .catch(() => null);
  if (old) {
    await prisma.attachment.delete({ where: { id: old.id } }).catch(() => undefined);
    await deleteUpload(old.storagePath).catch(() => undefined);
  }
}

export async function getEffectiveOrganizationDisplay(context: AuthContext) {
  const row = await withSqliteRetry(() =>
    prisma.organization.findUniqueOrThrow({ where: { id: context.user.organizationId } }),
  );
  return {
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    shortNameEn: row.shortNameEn,
    shortNameAr: row.shortNameAr,
    sloganEn: row.sloganEn,
    sloganAr: row.sloganAr,
    defaultLocale: row.defaultLocale,
    supportedLocales: parseJsonArray(row.supportedLocalesJson),
    timeZone: row.timeZone,
    baseCurrencyCode: row.baseCurrencyCode,
    currencyPrecision: row.currencyPrecision,
    dateFormat: row.dateFormat,
    timeFormat: row.timeFormat,
    calendar: row.calendar,
    numberFormat: row.numberFormat,
    weekStartsOn: row.weekStartsOn,
    documentLanguage: row.documentLanguage,
  };
}

export function canViewBranding(context: AuthContext): boolean {
  return hasAnyPermission(context, [
    SETTINGS_PERMISSIONS.organizationView,
    SETTINGS_PERMISSIONS.brandingManage,
    SETTINGS_PERMISSIONS.dashboardView,
  ]);
}

export function organizationFieldForKey(key: string): FieldMap | null {
  return ORG_FIELDS.find((field) => field.key === key) ?? null;
}

export function branchFieldForKey(key: string): FieldMap | null {
  return BRANCH_FIELDS.find((field) => field.key === key) ?? null;
}

export async function restoreOrganizationField(
  context: AuthContext,
  key: string,
  value: unknown,
  reason: string,
): Promise<void> {
  const field = organizationFieldForKey(key);
  if (!field || key === 'organization.logo') {
    throw settingsError(409, 'not_restorable', 'This organization setting cannot be restored');
  }
  await updateFields(
    context,
    { [field.input]: value },
    ORG_FIELDS,
    SETTINGS_PERMISSIONS.restore,
    'ORGANIZATION',
    context.user.organizationId,
    null,
    reason,
    SETTINGS_AUDIT_ACTIONS.configurationRestored,
    (tx, data) =>
      tx.organization.update({ where: { id: context.user.organizationId }, data }).then(() => {}),
    'RESTORED',
  );
}

export async function restoreBranchField(
  context: AuthContext,
  branchId: string,
  key: string,
  value: unknown,
  reason: string,
): Promise<void> {
  const field = branchFieldForKey(key);
  if (!field || key === 'branch.logo') {
    throw settingsError(409, 'not_restorable', 'This branch setting cannot be restored');
  }
  await updateFields(
    context,
    { [field.input]: value },
    BRANCH_FIELDS,
    SETTINGS_PERMISSIONS.restore,
    'BRANCH',
    branchId,
    branchId,
    reason,
    SETTINGS_AUDIT_ACTIONS.configurationRestored,
    (tx, data) =>
      tx.branch
        .update({
          where: {
            organizationId_id: { organizationId: context.user.organizationId, id: branchId },
          },
          data,
        })
        .then(() => {}),
    'RESTORED',
  );
}

export { optionalString };
