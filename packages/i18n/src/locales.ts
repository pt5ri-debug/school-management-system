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

/** Picks the supported language with the highest quality from an Accept-Language header. */
export function matchLocaleFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) {
    return DEFAULT_LOCALE;
  }

  const preferences: Array<{ locale: Locale; quality: number; order: number }> = [];

  header.split(',').forEach((part, order) => {
    const [tagPart, ...parameters] = part.split(';');
    const tag = tagPart?.trim().toLowerCase();
    if (!tag) {
      return;
    }

    const primary = tag.split('-').at(0);
    if (!isLocale(primary)) {
      return;
    }

    let quality = 1;
    for (const parameter of parameters) {
      const [key, value] = parameter.split('=');
      if (key?.trim().toLowerCase() !== 'q' || value === undefined) {
        continue;
      }
      const parsed = Number(value.trim());
      if (Number.isFinite(parsed)) {
        quality = Math.min(1, Math.max(0, parsed));
      }
    }

    if (quality > 0) {
      preferences.push({ locale: primary, quality, order });
    }
  });

  preferences.sort((left, right) => right.quality - left.quality || left.order - right.order);
  return preferences[0]?.locale ?? DEFAULT_LOCALE;
}
