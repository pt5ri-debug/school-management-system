export { ar } from './dictionaries/ar';
export { en, type Dictionary } from './dictionaries/en';
export { settingsAr, settingsEn } from './dictionaries/settings';
export { dashboardAr, dashboardEn } from './dictionaries/dashboard';
export { navigationAr, navigationEn } from './dictionaries/navigation';
export { monitoringAr, monitoringEn, type MonitoringDictionary } from './dictionaries/monitoring';
export * from './locales';

import { ar } from './dictionaries/ar';
import { en, type Dictionary } from './dictionaries/en';
import type { Locale } from './locales';

const dictionaries: Record<Locale, Dictionary> = { ar, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
