'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { replaceLocaleInPath, type Locale } from '@sms/i18n';

export function LanguageSwitcher({ locale, label }: { locale: Locale; label: string }) {
  const pathname = usePathname() || `/${locale}`;
  const targetLocale: Locale = locale === 'ar' ? 'en' : 'ar';
  const href = replaceLocaleInPath(pathname, targetLocale);

  return (
    <Link
      href={href}
      hrefLang={targetLocale}
      lang={targetLocale}
      className="rounded-lg border border-ink/15 bg-card px-3 py-2 text-sm font-medium text-ink transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {label}
    </Link>
  );
}
