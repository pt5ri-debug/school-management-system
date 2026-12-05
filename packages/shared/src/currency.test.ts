import { describe, expect, it } from 'vitest';
import { assertCurrencyPrecision, isCurrencyCodeFormat, isRoundingMode } from './currency';
import { isSchoolStage } from './school-stages';

describe('currency metadata', () => {
  it('validates ISO 4217 alphabetic format', () => {
    expect(isCurrencyCodeFormat('SAR')).toBe(true);
    expect(isCurrencyCodeFormat('sar')).toBe(false);
    expect(isCurrencyCodeFormat('SA')).toBe(false);
  });

  it('accepts only documented rounding modes', () => {
    expect(isRoundingMode('half_even')).toBe(true);
    expect(isRoundingMode('bankers')).toBe(false);
  });

  it('rejects unsupported precision values', () => {
    expect(() => assertCurrencyPrecision(2)).not.toThrow();
    expect(() => assertCurrencyPrecision(5)).toThrow(RangeError);
    expect(() => assertCurrencyPrecision(-1)).toThrow(RangeError);
  });
});

describe('school stages', () => {
  it('recognizes the four supported stages', () => {
    expect(isSchoolStage('kindergarten')).toBe(true);
    expect(isSchoolStage('secondary')).toBe(true);
    expect(isSchoolStage('university')).toBe(false);
  });
});
