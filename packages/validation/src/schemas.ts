import { z } from 'zod';

const DECIMAL_PATTERN = /^-?\d+(?:\.\d+)?$/;
const POSITIVE_DECIMAL_PATTERN = /^\d+(?:\.\d+)?$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SQLITE_URL_PATTERN = /^file:(?:\/|[A-Za-z]:[\\/]|\.{1,2}[\\/]|[^/\\])[^\s]*$/;

let cachedIsoCurrencies: ReadonlySet<string> | undefined;

function getIsoCurrencies(): ReadonlySet<string> {
  if (cachedIsoCurrencies) {
    return cachedIsoCurrencies;
  }

  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'currency') => string[] };
  const values =
    typeof intl.supportedValuesOf === 'function' ? intl.supportedValuesOf('currency') : [];
  cachedIsoCurrencies = new Set(values);
  return cachedIsoCurrencies;
}

/**
 * Validates ISO 4217 alphabetic codes against the runtime's CLDR currency list.
 * The Currency table remains the authoritative reference for enabled currencies.
 */
export function isSupportedIso4217Currency(code: string): boolean {
  if (!/^[A-Z]{3}$/.test(code)) {
    return false;
  }
  const currencies = getIsoCurrencies();
  return currencies.size === 0 ? true : currencies.has(code);
}

export const localeSchema = z.enum(['ar', 'en']);

export function isValidIanaTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const ianaTimeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidIanaTimeZone, 'Time zone must be a valid IANA time zone');

export const iso4217CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Currency code must be three uppercase ISO 4217 letters')
  .refine(isSupportedIso4217Currency, 'Currency code is not a supported ISO 4217 code');

export const uuidSchema = z.string().regex(UUID_PATTERN, 'Identifier must be a UUID');

export const organizationScopeSchema = z.object({
  organizationId: uuidSchema,
});

export const branchScopeSchema = organizationScopeSchema.extend({
  branchId: uuidSchema,
});

export const sqliteConnectionStringSchema = z
  .string()
  .min(1, 'Database URL is required')
  .regex(SQLITE_URL_PATTERN, 'Database URL must use the file: SQLite scheme');

export interface DecimalStringOptions {
  maxScale?: number;
  maxIntegerDigits?: number;
  allowNegative?: boolean;
}

export function createDecimalStringSchema(options: DecimalStringOptions = {}) {
  const { maxScale, maxIntegerDigits = 18, allowNegative = true } = options;
  const pattern = allowNegative ? DECIMAL_PATTERN : POSITIVE_DECIMAL_PATTERN;

  return z.string().superRefine((value, ctx) => {
    if (!pattern.test(value)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Value must be a plain base-10 decimal string without exponent notation',
      });
      return;
    }

    const unsigned = value.startsWith('-') ? value.slice(1) : value;
    const [integerPart = '', fractionalPart = ''] = unsigned.split('.');

    if (integerPart.length > maxIntegerDigits) {
      ctx.addIssue({
        code: 'custom',
        message: `Value must have at most ${maxIntegerDigits} integer digits`,
      });
    }

    if (maxScale !== undefined && fractionalPart.length > maxScale) {
      ctx.addIssue({
        code: 'custom',
        message: `Value must have at most ${maxScale} fractional digits`,
      });
    }
  });
}

export const decimalStringSchema = createDecimalStringSchema();
