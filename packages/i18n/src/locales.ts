export const LOCALES = ['ar', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export type TextDirection = 'rtl' | 'ltr';

/**
 * Phase 0 has no organization context at the edge, so Arabic is the fallback.
 * Organizations will be able to configure their preferred default later.
 */
export const DEFAULT_LOCALE: Locale = 'ar';

export const LOCALE_DIRECTIONS: Record<Locale, TextDirection> = {
  ar: 'rtl',
  en: 'ltr',
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function getDirection(locale: Locale): TextDirection {
  return LOCALE_DIRECTIONS[locale];
}

export function localeFromPathname(pathname: string): Locale | null {
  const firstSegment = pathname.split('/').filter(Boolean).at(0);
  return isLocale(firstSegment) ? firstSegment : null;
}

export function replaceLocaleInPath(pathname: string, locale: Locale): string {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length > 0 && isLocale(segments[0])) {
    segments[0] = locale;
  } else {
    segments.unshift(locale);
  }
  return `/${segments.join('/')}`;
}

/** Picks the first supported language from an Accept-Language header. */
export function matchLocaleFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) {
    return DEFAULT_LOCALE;
  }

  for (const part of header.split(',')) {
    const tag = part.split(';').at(0)?.trim().toLowerCase();
    const primary = tag?.split('-').at(0);
    if (isLocale(primary)) {
      return primary;
    }
  }

  return DEFAULT_LOCALE;
}
