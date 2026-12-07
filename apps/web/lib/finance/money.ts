import { fromMinorUnits } from '@sms/shared';

export type FinanceRoundingMode = 'half_up' | 'half_even' | 'down' | 'up';

const RATE_PATTERN = /^\d+(?:\.\d+)?$/;

export function parseExchangeRate(rate: string): { numerator: bigint; scale: number } {
  if (!RATE_PATTERN.test(rate)) {
    throw new RangeError('Exchange rate must be a positive plain decimal string');
  }
  const [integerPart = '0', fractionalPart = ''] = rate.split('.');
  const numerator = BigInt(`${integerPart}${fractionalPart}`);
  if (numerator <= 0n) {
    throw new RangeError('Exchange rate must be positive');
  }
  return { numerator, scale: fractionalPart.length };
}

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

export function divideAndRound(
  numerator: bigint,
  denominator: bigint,
  mode: FinanceRoundingMode = 'half_up',
): bigint {
  if (denominator <= 0n) throw new RangeError('Denominator must be positive');
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const quotient = absolute / denominator;
  const remainder = absolute % denominator;
  if (remainder === 0n) return negative ? -quotient : quotient;

  let rounded = quotient;
  if (mode === 'up') {
    rounded += 1n;
  } else if (mode === 'half_up') {
    if (remainder * 2n >= denominator) rounded += 1n;
  } else if (mode === 'half_even') {
    const doubled = remainder * 2n;
    if (doubled > denominator || (doubled === denominator && quotient % 2n === 1n)) {
      rounded += 1n;
    }
  }
  return negative ? -rounded : rounded;
}

/**
 * Converts a transaction-currency minor amount into organization base-currency
 * minor units. The configured rate means 1 base currency = rate transaction
 * currency, so the transaction amount is divided by the rate. Rounding happens
 * once at the requested precision.
 */
export function convertToBaseMinor(input: {
  amountMinor: number;
  rate: string;
  transactionPrecision: number;
  basePrecision: number;
  roundingMode?: FinanceRoundingMode;
}): number {
  const { numerator, scale } = parseExchangeRate(input.rate);
  let numeratorValue = BigInt(input.amountMinor) * pow10(scale);
  let denominatorValue = numerator;
  const precisionDifference = input.basePrecision - input.transactionPrecision;
  if (precisionDifference >= 0) {
    numeratorValue *= pow10(precisionDifference);
  } else {
    denominatorValue *= pow10(-precisionDifference);
  }
  return Number(divideAndRound(numeratorValue, denominatorValue, input.roundingMode));
}

export function percentageOfMinor(
  amountMinor: number,
  basisPoints: number,
  mode: FinanceRoundingMode = 'half_up',
): number {
  return Number(divideAndRound(BigInt(amountMinor) * BigInt(basisPoints), 10_000n, mode));
}

export function splitEvenly(totalMinor: number, parts: number): number[] {
  if (parts < 1) throw new RangeError('Installment count must be positive');
  const base = Math.trunc(totalMinor / parts);
  const remainder = totalMinor - base * parts;
  return Array.from({ length: parts }, (_, index) =>
    index === parts - 1 ? base + remainder : base,
  );
}

export function formatMoney(minor: number, precision: number): string {
  return fromMinorUnits(BigInt(minor), precision);
}

export function formatDocumentNumber(prefix: string, sequence: number, padding: number): string {
  return `${prefix}-${String(sequence).padStart(padding, '0')}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
