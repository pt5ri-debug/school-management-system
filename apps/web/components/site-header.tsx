import Link from 'next/link';
import type { Dictionary, Locale } from '@sms/i18n';
import type { InstitutionBranding } from '@/lib/branding/branding';
import { BrandingLogo } from './branding-logo';
import { LanguageSwitcher } from './language-switcher';

export function SiteHeader({
  locale,
  dictionary,
  branding,
}: {
  locale: Locale;
  dictionary: Dictionary;
  branding: InstitutionBranding;
}) {
  const isArabic = locale === 'ar';
  const institutionName =
    (isArabic ? branding.nameAr : branding.nameEn) || dictionary.common.institutionFallback;
  const slogan =
    (isArabic ? branding.sloganAr : branding.sloganEn) ||
    dictionary.common.institutionSloganFallback;

  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-sand/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href={`/${locale}`}
          className="flex min-w-0 items-center gap-3 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <BrandingLogo name={institutionName} logoUrl={branding.logoUrl} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink sm:text-base">
              {institutionName}
            </span>
            <span className="block truncate text-xs text-ink/55">{slogan}</span>
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-4">
          <nav
            aria-label={dictionary.nav.primary}
            className="hidden items-center gap-5 text-sm text-ink/70 lg:flex"
          >
            <a href="#about" className="transition hover:text-brand focus-visible:text-brand">
              {dictionary.home.nav.about}
            </a>
            <a href="#services" className="transition hover:text-brand focus-visible:text-brand">
              {dictionary.home.nav.services}
            </a>
            <a href="#stages" className="transition hover:text-brand focus-visible:text-brand">
              {dictionary.home.nav.stages}
            </a>
            <Link
              href={`/${locale}/notifications`}
              className="transition hover:text-brand focus-visible:text-brand"
            >
              {dictionary.nav.notifications}
            </Link>
            <Link
              href={`/${locale}/admin`}
              className="transition hover:text-brand focus-visible:text-brand"
            >
              {dictionary.nav.admin}
            </Link>
          </nav>
          <Link
            href={`/${locale}/login`}
            className="rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-brand/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:px-4"
          >
            {dictionary.home.nav.signIn}
          </Link>
          <LanguageSwitcher locale={locale} label={dictionary.common.switchLanguage} />
        </div>
      </div>
    </header>
  );
}
