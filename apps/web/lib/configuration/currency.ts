import 'server-only';
import { isSupportedIso4217Currency } from '@sms/validation';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import type { updateCurrencySettingsSchema } from './schemas';
import type { z } from 'zod';

type UpdateCurrencySettingsInput = z.infer<typeof updateCurrencySettingsSchema>;

export interface CurrencyOptionView {
  code: string;
  nameEn: string;
  nameAr: string;
  minorUnits: number;
  isEnabled: boolean;
  precisionOverride: number | null;
}

export interface CurrencySettingsView {
  baseCurrencyCode: string;
  currencyPrecision: number;
  roundingMode: string;
  currencies: CurrencyOptionView[];
  availableCodes: string[];
}

function forbidden(message = 'You do not have permission to perform this action'): SecurityError {
  return new SecurityError(403, 'forbidden', message);
}

function currencyMetadata(code: string): { minorUnits: number; nameEn: string; nameAr: string } {
  let minorUnits = 2;
  try {
    minorUnits =
      new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions()
        .maximumFractionDigits ?? 2;
  } catch {
    minorUnits = 2;
  }
  const displayName = (locale: string) => {
    try {
      return new Intl.DisplayNames([locale], { type: 'currency' }).of(code) ?? code;
    } catch {
      return code;
    }
  };
  return { minorUnits, nameEn: displayName('en'), nameAr: displayName('ar') };
}

function requireAllBranches(context: AuthContext): void {
  if (!context.allBranches) {
    throw forbidden('This organization-wide action requires all-branch access');
  }
}

export async function getCurrencySettings(context: AuthContext): Promise<CurrencySettingsView> {
  if (
    !hasPermission(context, 'organization.view') &&
    !hasPermission(context, 'settings.currency.manage')
  ) {
    throw forbidden();
  }
  const [organization, currencies] = await Promise.all([
    withSqliteRetry(() =>
      prisma.organization.findUniqueOrThrow({ where: { id: context.user.organizationId } }),
    ),
    withSqliteRetry(() =>
      prisma.organizationCurrency.findMany({
        where: { organizationId: context.user.organizationId },
        include: { currency: true },
        orderBy: { currencyCode: 'asc' },
      }),
    ),
  ]);
  return {
    baseCurrencyCode: organization.baseCurrencyCode,
    currencyPrecision: organization.currencyPrecision,
    roundingMode: organization.roundingMode,
    currencies: currencies.map((entry) => ({
      code: entry.currency.code,
      nameEn: entry.currency.nameEn,
      nameAr: entry.currency.nameAr,
      minorUnits: entry.currency.minorUnits,
      isEnabled: entry.isEnabled,
      precisionOverride: entry.precisionOverride,
    })),
    availableCodes: Intl.supportedValuesOf('currency').filter(isSupportedIso4217Currency),
  };
}

export async function updateCurrencySettings(
  context: AuthContext,
  input: UpdateCurrencySettingsInput,
): Promise<CurrencySettingsView> {
  if (
    !hasPermission(context, 'organization.currency.manage') &&
    !hasPermission(context, 'settings.currency.manage')
  ) {
    throw forbidden();
  }
  requireAllBranches(context);
  const base = input.currencies.find((currency) => currency.code === input.baseCurrencyCode);
  if (!base || !base.isEnabled) {
    throw new SecurityError(400, 'invalid_base_currency', 'The base currency must be enabled');
  }
  const codes = input.currencies.map((currency) => currency.code);
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        for (const currency of input.currencies) {
          const metadata = currencyMetadata(currency.code);
          await tx.currency.upsert({
            where: { code: currency.code },
            create: {
              code: currency.code,
              nameEn: metadata.nameEn,
              nameAr: metadata.nameAr,
              minorUnits: metadata.minorUnits,
            },
            update: {
              nameEn: metadata.nameEn,
              nameAr: metadata.nameAr,
              minorUnits: metadata.minorUnits,
              isActive: true,
            },
          });
        }
        await tx.organizationCurrency.deleteMany({
          where: {
            organizationId: context.user.organizationId,
            currencyCode: { notIn: codes },
          },
        });
        for (const currency of input.currencies) {
          await tx.organizationCurrency.upsert({
            where: {
              organizationId_currencyCode: {
                organizationId: context.user.organizationId,
                currencyCode: currency.code,
              },
            },
            create: {
              organizationId: context.user.organizationId,
              currencyCode: currency.code,
              isEnabled: currency.isEnabled,
              precisionOverride: currency.precisionOverride ?? null,
            },
            update: {
              isEnabled: currency.isEnabled,
              precisionOverride: currency.precisionOverride ?? null,
            },
          });
        }
        await tx.organization.update({
          where: { id: context.user.organizationId },
          data: {
            baseCurrencyCode: input.baseCurrencyCode,
            currencyPrecision: input.currencyPrecision,
            roundingMode: input.roundingMode,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.organizationCurrencyUpdated,
          entityType: 'Organization',
          entityId: context.user.organizationId,
          details: {
            baseCurrencyCode: input.baseCurrencyCode,
            currencyPrecision: input.currencyPrecision,
            roundingMode: input.roundingMode,
            currencies: codes,
          },
        });
      }),
    );
    return getCurrencySettings(context);
  } catch (error) {
    if (error instanceof SecurityError) throw error;
    console.error('Currency configuration failed without exposing internal details.');
    throw new SecurityError(500, 'server_error', 'The currency settings could not be saved');
  }
}
