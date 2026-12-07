import { describe, expect, it } from 'vitest';
import {
  branchScopeSchema,
  createDecimalStringSchema,
  decimalStringSchema,
  ianaTimeZoneSchema,
  isSupportedIso4217Currency,
  iso4217CurrencyCodeSchema,
  localeSchema,
  sqliteConnectionStringSchema,
  uuidSchema,
} from './schemas';

describe('locale schema', () => {
  it('accepts only Arabic and English', () => {
    expect(localeSchema.parse('ar')).toBe('ar');
    expect(localeSchema.parse('en')).toBe('en');
    expect(localeSchema.safeParse('fr').success).toBe(false);
  });
});

describe('IANA time zone schema', () => {
  it('accepts IANA zones and rejects invalid names', () => {
    expect(ianaTimeZoneSchema.parse('Asia/Riyadh')).toBe('Asia/Riyadh');
    expect(ianaTimeZoneSchema.parse('UTC')).toBe('UTC');
    expect(ianaTimeZoneSchema.safeParse('Mars/Olympus').success).toBe(false);
    expect(ianaTimeZoneSchema.safeParse('').success).toBe(false);
  });
});

describe('ISO 4217 currency schema', () => {
  it('accepts supported uppercase codes', () => {
    expect(isSupportedIso4217Currency('SAR')).toBe(true);
    expect(isSupportedIso4217Currency('USD')).toBe(true);
    expect(iso4217CurrencyCodeSchema.parse('KWD')).toBe('KWD');
  });

  it('rejects malformed and unknown codes', () => {
    expect(isSupportedIso4217Currency('sar')).toBe(false);
    expect(isSupportedIso4217Currency('ZZZ')).toBe(false);
    expect(iso4217CurrencyCodeSchema.safeParse('US').success).toBe(false);
    expect(iso4217CurrencyCodeSchema.safeParse('ZZZ').success).toBe(false);
  });
});

describe('decimal string schema', () => {
  it('accepts plain decimals and rejects exponent notation', () => {
    expect(decimalStringSchema.safeParse('1234.56').success).toBe(true);
    expect(decimalStringSchema.safeParse('-0.05').success).toBe(true);
    expect(decimalStringSchema.safeParse('1e3').success).toBe(false);
    expect(decimalStringSchema.safeParse('abc').success).toBe(false);
  });

  it('enforces scale and integer digit limits', () => {
    const schema = createDecimalStringSchema({ maxScale: 2, maxIntegerDigits: 6 });
    expect(schema.safeParse('123456.78').success).toBe(true);
    expect(schema.safeParse('1234567.78').success).toBe(false);
    expect(schema.safeParse('1.234').success).toBe(false);
  });

  it('can disallow negative amounts', () => {
    const schema = createDecimalStringSchema({ allowNegative: false });
    expect(schema.safeParse('-1.00').success).toBe(false);
  });
});

describe('scope and connection schemas', () => {
  it('requires valid UUIDs for branch scope', () => {
    const scope = {
      organizationId: '123e4567-e89b-42d3-a456-426614174000',
      branchId: '123e4567-e89b-42d3-a456-426614174001',
    };
    expect(branchScopeSchema.parse(scope)).toEqual(scope);
    expect(branchScopeSchema.safeParse({ organizationId: scope.organizationId }).success).toBe(
      false,
    );
    expect(uuidSchema.safeParse('not-a-uuid').success).toBe(false);
  });

  it('accepts relative, absolute and Windows SQLite URLs', () => {
    expect(sqliteConnectionStringSchema.safeParse('file:../data/school.db').success).toBe(true);
    expect(sqliteConnectionStringSchema.safeParse('file:/var/lib/school.db').success).toBe(true);
    expect(sqliteConnectionStringSchema.safeParse('file:C:/SchoolData/school.db').success).toBe(
      true,
    );
    expect(sqliteConnectionStringSchema.safeParse('postgresql://localhost/db').success).toBe(false);
  });
});
