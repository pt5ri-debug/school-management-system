import { describe, expect, it } from 'vitest';
import {
  convertToBaseMinor,
  divideAndRound,
  formatDocumentNumber,
  parseExchangeRate,
  percentageOfMinor,
  splitEvenly,
} from '@/lib/finance/money';

describe('finance money helpers', () => {
  it('parses exact exchange rates without floating point', () => {
    expect(parseExchangeRate('3.7500')).toEqual({ numerator: 37500n, scale: 4 });
    expect(() => parseExchangeRate('0')).toThrow();
    expect(() => parseExchangeRate('1e3')).toThrow();
    expect(() => parseExchangeRate('-1')).toThrow();
  });

  it('converts quote-currency minor units into base-currency minor units', () => {
    expect(
      convertToBaseMinor({
        amountMinor: 37_500,
        rate: '3.75',
        transactionPrecision: 2,
        basePrecision: 2,
        roundingMode: 'half_up',
      }),
    ).toBe(10_000);
    expect(
      convertToBaseMinor({
        amountMinor: 1,
        rate: '3',
        transactionPrecision: 2,
        basePrecision: 2,
        roundingMode: 'half_up',
      }),
    ).toBe(0);
  });

  it('rounds only once using the requested mode', () => {
    expect(divideAndRound(5n, 2n, 'half_up')).toBe(3n);
    expect(divideAndRound(5n, 2n, 'half_even')).toBe(2n);
    expect(divideAndRound(5n, 2n, 'down')).toBe(2n);
    expect(divideAndRound(5n, 2n, 'up')).toBe(3n);
  });

  it('calculates percentages in basis points and splits installments exactly', () => {
    expect(percentageOfMinor(10_000, 1_250)).toBe(1_250);
    const parts = splitEvenly(10_000, 3);
    expect(parts).toEqual([3_333, 3_333, 3_334]);
    expect(parts.reduce((sum, part) => sum + part, 0)).toBe(10_000);
  });

  it('formats document numbers with padding', () => {
    expect(formatDocumentNumber('INV', 7, 5)).toBe('INV-00007');
  });
});
