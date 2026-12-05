import { assertCurrencyPrecision } from './currency';

const DECIMAL_PATTERN = /^-?\d+(?:\.\d+)?$/;

export function isDecimalString(value: string): boolean {
  return DECIMAL_PATTERN.test(value);
}

/**
 * Converts a base-10 amount string into integer minor units without using
 * floating-point arithmetic. Amounts with more fractional digits than the
 * currency precision are rejected instead of rounded implicitly.
 */
export function toMinorUnits(amount: string, precision: number): bigint {
  assertCurrencyPrecision(precision);
  if (!DECIMAL_PATTERN.test(amount)) {
    throw new TypeError('Amount must be a plain base-10 decimal string');
  }

  const negative = amount.startsWith('-');
  const unsigned = negative ? amount.slice(1) : amount;
  const [integerPart = '0', fractionalPart = ''] = unsigned.split('.');

  if (fractionalPart.length > precision) {
    throw new RangeError('Amount has more fractional digits than the currency precision allows');
  }

  const paddedFraction = fractionalPart.padEnd(precision, '0');
  const minorUnits = BigInt(`${integerPart}${paddedFraction}`);
  return negative ? -minorUnits : minorUnits;
}

/** Renders integer minor units as a plain base-10 string with fixed precision. */
export function fromMinorUnits(minorUnits: bigint, precision: number): string {
  assertCurrencyPrecision(precision);
  const negative = minorUnits < 0n;
  const digits = (negative ? -minorUnits : minorUnits).toString().padStart(precision + 1, '0');
  const integerPart = digits.slice(0, digits.length - precision);
  const fractionalPart = precision === 0 ? '' : `.${digits.slice(-precision)}`;
  return `${negative ? '-' : ''}${integerPart}${fractionalPart}`;
}
