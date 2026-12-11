import { describe, expect, it } from 'vitest';
import { ar } from './dictionaries/ar';
import { en } from './dictionaries/en';
import {
  DEFAULT_LOCALE,
  getDictionary,
  getDirection,
  isLocale,
  localeFromPathname,
  matchLocaleFromAcceptLanguage,
  replaceLocaleInPath,
} from './index';

describe('locale helpers', () => {
  it('supports Arabic RTL and English LTR', () => {
    expect(getDirection('ar')).toBe('rtl');
    expect(getDirection('en')).toBe('ltr');
    expect(DEFAULT_LOCALE).toBe('ar');
  });

  it('validates supported locales', () => {
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it('negotiates a supported language from Accept-Language', () => {
    expect(matchLocaleFromAcceptLanguage('ar-SA,ar;q=0.9,en;q=0.8')).toBe('ar');
    expect(matchLocaleFromAcceptLanguage('fr-FR,en-US;q=0.7')).toBe('en');
    expect(matchLocaleFromAcceptLanguage('de-DE')).toBe(DEFAULT_LOCALE);
    expect(matchLocaleFromAcceptLanguage(null)).toBe(DEFAULT_LOCALE);
  });

  it('honours quality values and rejects q=0 languages', () => {
    expect(matchLocaleFromAcceptLanguage('fr-FR,en-US;q=0.7,ar;q=0.9')).toBe('ar');
    expect(matchLocaleFromAcceptLanguage('en-US;q=0.9,ar;q=0.8')).toBe('en');
    expect(matchLocaleFromAcceptLanguage('en;q=0, ar;q=0.5')).toBe('ar');
    expect(matchLocaleFromAcceptLanguage('fr;q=1, en;q=0.4, ar;q=0.8')).toBe('ar');
  });

  it('replaces or prefixes the locale segment safely', () => {
    expect(replaceLocaleInPath('/ar/status', 'en')).toBe('/en/status');
    expect(replaceLocaleInPath('/status', 'ar')).toBe('/ar/status');
    expect(replaceLocaleInPath('/', 'en')).toBe('/en');
    expect(localeFromPathname('/ar/status')).toBe('ar');
    expect(localeFromPathname('/status')).toBeNull();
  });

  it('exposes complete dictionaries for both languages', () => {
    expect(getDictionary('en').home.stages.items.secondary).toBe('Secondary');
    expect(getDictionary('ar').home.stages.items.secondary).toBe('المرحلة الثانوية');
    expect(Object.keys(getDictionary('ar'))).toEqual(Object.keys(getDictionary('en')));
    expect(ar.home.objectives.items).toHaveLength(en.home.objectives.items.length);
    expect(ar.home.beneficiaries.items).toHaveLength(en.home.beneficiaries.items.length);
    expect(ar.home.services.items).toHaveLength(en.home.services.items.length);
    expect(ar.home.benefits.items).toHaveLength(en.home.benefits.items.length);
  });
});
