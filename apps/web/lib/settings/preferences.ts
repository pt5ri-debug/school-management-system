import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { userPreferenceSchema } from './schemas';
import { parseJsonObject } from './shared';

const DEFAULT_PREFERENCES = {
  preferredLocale: null,
  landingPage: null,
  dateFormat: null,
  timeFormat: null,
  tableDensity: 'comfortable',
  theme: 'light',
  reportFilters: {},
} as const;

export async function getUserPreferences(context: AuthContext) {
  const row = await withSqliteRetry(() =>
    prisma.userPreference.findUnique({
      where: {
        organizationId_userId: {
          organizationId: context.user.organizationId,
          userId: context.user.id,
        },
      },
    }),
  );
  if (!row) return { ...DEFAULT_PREFERENCES, version: 0 };
  return {
    preferredLocale: row.preferredLocale,
    landingPage: row.landingPage,
    dateFormat: row.dateFormat,
    timeFormat: row.timeFormat,
    tableDensity: row.tableDensity,
    theme: row.theme,
    reportFilters: parseJsonObject(row.reportFiltersJson),
    version: row.version,
  };
}

export async function updateUserPreferences(context: AuthContext, input: unknown) {
  const parsed = userPreferenceSchema.parse(input);
  const existing = await prisma.userPreference.findUnique({
    where: {
      organizationId_userId: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
      },
    },
  });
  const row = await withSqliteRetry(() =>
    prisma.userPreference.upsert({
      where: {
        organizationId_userId: {
          organizationId: context.user.organizationId,
          userId: context.user.id,
        },
      },
      create: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
        preferredLocale: parsed.preferredLocale ?? null,
        landingPage: parsed.landingPage ?? null,
        dateFormat: parsed.dateFormat ?? null,
        timeFormat: parsed.timeFormat ?? null,
        tableDensity: parsed.tableDensity ?? 'comfortable',
        theme: parsed.theme ?? 'light',
        reportFiltersJson: JSON.stringify(parsed.reportFilters ?? {}),
      },
      update: {
        ...(parsed.preferredLocale !== undefined
          ? { preferredLocale: parsed.preferredLocale }
          : {}),
        ...(parsed.landingPage !== undefined ? { landingPage: parsed.landingPage } : {}),
        ...(parsed.dateFormat !== undefined ? { dateFormat: parsed.dateFormat } : {}),
        ...(parsed.timeFormat !== undefined ? { timeFormat: parsed.timeFormat } : {}),
        ...(parsed.tableDensity !== undefined ? { tableDensity: parsed.tableDensity } : {}),
        ...(parsed.theme !== undefined ? { theme: parsed.theme } : {}),
        ...(parsed.reportFilters !== undefined
          ? { reportFiltersJson: JSON.stringify(parsed.reportFilters) }
          : {}),
        version: { increment: 1 },
      },
    }),
  );
  return {
    preferredLocale: row.preferredLocale,
    landingPage: row.landingPage,
    dateFormat: row.dateFormat,
    timeFormat: row.timeFormat,
    tableDensity: row.tableDensity,
    theme: row.theme,
    reportFilters: parseJsonObject(row.reportFiltersJson),
    version: row.version,
    previousVersion: existing?.version ?? 0,
  };
}
