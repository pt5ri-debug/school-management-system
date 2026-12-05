import { describe, expect, it } from 'vitest';
import { fromMinorUnits, isDecimalString, toMinorUnits } from './money';

describe('money helpers', () => {
  it('converts decimal strings to minor units without floating-point math', () => {
    expect(toMinorUnits('1234.56', 2)).toBe(123456n);
    expect(toMinorUnits('-0.05', 2)).toBe(-5n);
    expect(toMinorUnits('7', 2)).toBe(700n);
    expect(toMinorUnits('1000', 0)).toBe(1000n);
    expect(toMinorUnits('1.234', 3)).toBe(1234n);
  });

  it('rejects fractional digits beyond the configured precision', () => {
    expect(() => toMinorUnits('1.005', 2)).toThrow(RangeError);
  });

  it('rejects exponent notation and malformed values', () => {
    expect(isDecimalString('1e3')).toBe(false);
    expect(() => toMinorUnits('1e3', 2)).toThrow(TypeError);
    expect(() => toMinorUnits('abc', 2)).toThrow(TypeError);
  });

  it('renders minor units with fixed precision', () => {
    expect(fromMinorUnits(123456n, 2)).toBe('1234.56');
    expect(fromMinorUnits(-5n, 2)).toBe('-0.05');
    expect(fromMinorUnits(7n, 2)).toBe('0.07');
    expect(fromMinorUnits(1000n, 0)).toBe('1000');
  });

  it('round-trips amounts', () => {
    expect(fromMinorUnits(toMinorUnits('987654.32', 2), 2)).toBe('987654.32');
  });
});
