export { ar } from './dictionaries/ar';
export { en, type Dictionary } from './dictionaries/en';
export { settingsAr, settingsEn } from './dictionaries/settings';
export * from './locales';

import { ar } from './dictionaries/ar';
import { en, type Dictionary } from './dictionaries/en';
import type { Locale } from './locales';

const dictionaries: Record<Locale, Dictionary> = { ar, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
