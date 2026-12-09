import 'server-only';
import { ar, en } from '@sms/i18n';
import type { Locale } from '@sms/i18n';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import type { AuthContext } from '../security/session';
import {
  LOCALIZATION_NAMESPACES,
  PROTECTED_TRANSLATION_PREFIXES,
  SETTINGS_AUDIT_ACTIONS,
  SETTINGS_PERMISSIONS,
  type SettingValueType,
} from './constants';
import { localizationEntrySchema } from './schemas';
import {
  recordConfigurationChange,
  requireAllBranches,
  requirePermission,
  settingsError,
} from './shared';

function flattenDictionary(
  value: unknown,
  prefix = '',
  output: Record<string, string> = {},
): Record<string, string> {
  if (typeof value === 'string') {
    output[prefix] = value;
    return output;
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flattenDictionary(child, prefix ? `${prefix}.${key}` : key, output);
    }
  }
  return output;
}

function isProtectedKey(namespace: string, key: string): boolean {
  if (!LOCALIZATION_NAMESPACES.includes(namespace as (typeof LOCALIZATION_NAMESPACES)[number])) {
    return true;
  }
  return PROTECTED_TRANSLATION_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export async function listLocalizationEntries(
  context: AuthContext,
  filters: { namespace?: string; locale?: string; search?: string } = {},
) {
  requirePermission(context, SETTINGS_PERMISSIONS.translationManage);
  const entries = await withSqliteRetry(() =>
    prisma.localizationEntry.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(filters.namespace ? { namespace: filters.namespace } : {}),
        ...(filters.locale ? { locale: filters.locale } : {}),
        ...(filters.search
          ? {
              OR: [{ key: { contains: filters.search } }, { value: { contains: filters.search } }],
            }
          : {}),
      },
      orderBy: [{ namespace: 'asc' }, { key: 'asc' }, { locale: 'asc' }],
      take: 500,
    }),
  );
  return entries.map((entry) => ({
    id: entry.id,
    namespace: entry.namespace,
    key: entry.key,
    locale: entry.locale,
    value: entry.value,
    isProtected: entry.isProtected,
    version: entry.version,
    updatedAt: entry.updatedAt.toISOString(),
  }));
}

export async function upsertLocalizationEntry(context: AuthContext, input: unknown) {
  requirePermission(context, SETTINGS_PERMISSIONS.translationManage);
  requireAllBranches(context);
  const parsed = localizationEntrySchema.parse(input);
  if (isProtectedKey(parsed.namespace, parsed.key)) {
    throw settingsError(
      400,
      'protected_translation',
      'System dictionary keys cannot be overridden from business translation settings',
    );
  }
  const existing = await prisma.localizationEntry.findUnique({
    where: {
      organizationId_namespace_key_locale: {
        organizationId: context.user.organizationId,
        namespace: parsed.namespace,
        key: parsed.key,
        locale: parsed.locale,
      },
    },
  });
  const entry = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const saved = await tx.localizationEntry.upsert({
        where: {
          organizationId_namespace_key_locale: {
            organizationId: context.user.organizationId,
            namespace: parsed.namespace,
            key: parsed.key,
            locale: parsed.locale,
          },
        },
        create: {
          organizationId: context.user.organizationId,
          namespace: parsed.namespace,
          key: parsed.key,
          locale: parsed.locale,
          value: parsed.value,
          updatedBy: context.user.id,
        },
        update: {
          value: parsed.value,
          version: { increment: 1 },
          updatedBy: context.user.id,
        },
      });
      await recordConfigurationChange(tx, context, {
        scope: 'ORGANIZATION',
        scopeId: context.user.organizationId,
        key: `translation.${parsed.namespace}.${parsed.key}.${parsed.locale}`,
        valueType: 'string' satisfies SettingValueType,
        previousValue: existing?.value ?? null,
        newValue: parsed.value,
        reason: 'Business translation update',
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SETTINGS_AUDIT_ACTIONS.translationChanged,
        entityType: 'LocalizationEntry',
        entityId: saved.id,
        details: {
          namespace: parsed.namespace,
          key: parsed.key,
          locale: parsed.locale,
          action: existing ? 'updated' : 'created',
        },
      });
      return saved;
    }),
  );
  return {
    id: entry.id,
    namespace: entry.namespace,
    key: entry.key,
    locale: entry.locale,
    value: entry.value,
    version: entry.version,
    updatedAt: entry.updatedAt.toISOString(),
  };
}

export async function deleteLocalizationEntry(context: AuthContext, entryId: string) {
  requirePermission(context, SETTINGS_PERMISSIONS.translationManage);
  requireAllBranches(context);
  const existing = await prisma.localizationEntry.findFirst({
    where: { id: entryId, organizationId: context.user.organizationId },
  });
  if (!existing) throw settingsError(404, 'not_found', 'Translation override was not found');
  if (existing.isProtected || isProtectedKey(existing.namespace, existing.key)) {
    throw settingsError(409, 'protected_translation', 'Protected translations cannot be deleted');
  }
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.localizationEntry.delete({ where: { id: existing.id } });
      await recordConfigurationChange(tx, context, {
        scope: 'ORGANIZATION',
        scopeId: context.user.organizationId,
        key: `translation.${existing.namespace}.${existing.key}.${existing.locale}`,
        valueType: 'string',
        previousValue: existing.value,
        newValue: null,
        reason: 'Business translation override removed',
      });
    }),
  );
}

export async function getTranslationCompleteness(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.translationManage);
  const stats = await getTranslationStats(context.user.organizationId);
  return stats;
}

export async function getTranslationStats(organizationId: string) {
  const enKeys = flattenDictionary(en);
  const arKeys = flattenDictionary(ar);
  const enSet = new Set(Object.keys(enKeys));
  const arSet = new Set(Object.keys(arKeys));
  const missingInAr = [...enSet].filter((key) => !arSet.has(key)).sort();
  const missingInEn = [...arSet].filter((key) => !enSet.has(key)).sort();
  const overrides = await withSqliteRetry(() =>
    prisma.localizationEntry.groupBy({
      by: ['namespace', 'locale'],
      where: { organizationId },
      _count: { _all: true },
    }),
  );
  return {
    builtIn: {
      enKeys: enSet.size,
      arKeys: arSet.size,
      missingInAr,
      missingInEn,
      complete: missingInAr.length === 0 && missingInEn.length === 0,
    },
    overrides: overrides.map((row) => ({
      namespace: row.namespace,
      locale: row.locale,
      count: row._count._all,
    })),
  };
}

export async function getBusinessTranslation(
  context: AuthContext,
  namespace: string,
  key: string,
  locale: Locale,
): Promise<string | null> {
  const entry = await prisma.localizationEntry.findFirst({
    where: {
      organizationId: context.user.organizationId,
      namespace,
      key,
      locale,
    },
  });
  if (entry) return entry.value;
  const fallbackLocale: Locale = locale === 'ar' ? 'en' : 'ar';
  const fallback = await prisma.localizationEntry.findFirst({
    where: {
      organizationId: context.user.organizationId,
      namespace,
      key,
      locale: fallbackLocale,
    },
  });
  return fallback?.value ?? null;
}
