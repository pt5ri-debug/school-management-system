import Link from 'next/link';
import type { Dictionary, Locale } from '@sms/i18n';
import { LanguageSwitcher } from './language-switcher';

export function SiteHeader({ locale, dictionary }: { locale: Locale; dictionary: Dictionary }) {
  return (
    <header className="sticky top-0 z-20 border-b border-ink/10 bg-sand/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href={`/${locale}`} className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-xs font-bold tracking-wide text-white">
            SMS
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink">
              {dictionary.common.appName}
            </span>
            <span className="block text-xs text-ink/55">{dictionary.common.phaseLabel}</span>
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-4">
          <nav
            aria-label={dictionary.nav.primary}
            className="hidden items-center gap-4 text-sm text-ink/70 md:flex"
          >
            <a href="#capabilities" className="transition hover:text-brand">
              {dictionary.nav.overview}
            </a>
            <a href="#status" className="transition hover:text-brand">
              {dictionary.nav.status}
            </a>
            <Link href={`/${locale}/notifications`} className="transition hover:text-brand">
              {dictionary.nav.notifications}
            </Link>
            <Link href={`/${locale}/admin`} className="transition hover:text-brand">
              {dictionary.nav.admin}
            </Link>
            <Link href={`/${locale}/login`} className="transition hover:text-brand">
              {dictionary.nav.signIn}
            </Link>
          </nav>
          <LanguageSwitcher locale={locale} label={dictionary.common.switchLanguage} />
        </div>
      </div>
    </header>
  );
}
