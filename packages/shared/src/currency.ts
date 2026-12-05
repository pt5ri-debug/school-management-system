export const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;

export const ROUNDING_MODES = ['half_up', 'half_even', 'down', 'up'] as const;

export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const DEFAULT_CURRENCY_PRECISION = 2;

export interface CurrencyDefinition {
  /** ISO 4217 alphabetic code, for example SAR or USD. */
  code: string;
  nameEn: string;
  nameAr: string;
  /** Number of decimal places defined by ISO 4217 for this currency. */
  minorUnits: number;
}

export function isCurrencyCodeFormat(value: string): boolean {
  return CURRENCY_CODE_PATTERN.test(value);
}

export function isRoundingMode(value: unknown): value is RoundingMode {
  return typeof value === 'string' && (ROUNDING_MODES as readonly string[]).includes(value);
}

export function assertCurrencyPrecision(precision: number): void {
  if (!Number.isInteger(precision) || precision < 0 || precision > 4) {
    throw new RangeError('Currency precision must be an integer between 0 and 4');
  }
}
