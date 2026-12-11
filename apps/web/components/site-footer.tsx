import Link from 'next/link';
import type { Dictionary, Locale } from '@sms/i18n';
import type { InstitutionBranding } from '@/lib/branding/branding';

export function SiteFooter({
  dictionary,
  locale,
  branding,
}: {
  dictionary: Dictionary;
  locale: Locale;
  branding: InstitutionBranding;
}) {
  const isArabic = locale === 'ar';
  const name =
    (isArabic ? branding.nameAr : branding.nameEn) || dictionary.common.institutionFallback;
  const slogan =
    (isArabic ? branding.sloganAr : branding.sloganEn) ||
    dictionary.common.institutionSloganFallback;
  const address = isArabic ? branding.addressAr : branding.addressEn;
  const hasContact = Boolean(branding.phone || branding.email || address);
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10 bg-ink text-white/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="lg:col-span-2">
          <p className="text-lg font-semibold text-white">{name}</p>
          <p className="mt-2 text-sm font-medium text-amber-300">{slogan}</p>
          <p className="mt-4 max-w-xl text-sm leading-7 text-white/60">
            {dictionary.home.footer.description}
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">{dictionary.home.footer.navigation}</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li>
              <a href="#about" className="transition hover:text-amber-300">
                {dictionary.home.nav.about}
              </a>
            </li>
            <li>
              <a href="#services" className="transition hover:text-amber-300">
                {dictionary.home.nav.services}
              </a>
            </li>
            <li>
              <a href="#stages" className="transition hover:text-amber-300">
                {dictionary.home.nav.stages}
              </a>
            </li>
            <li>
              <Link href={`/${locale}/login`} className="transition hover:text-amber-300">
                {dictionary.home.nav.signIn}
              </Link>
            </li>
          </ul>
        </div>
        {hasContact ? (
          <div>
            <p className="text-sm font-semibold text-white">{dictionary.home.footer.contact}</p>
            <ul className="mt-4 space-y-2 text-sm text-white/60">
              {address ? <li>{address}</li> : null}
              {branding.phone ? <li dir="ltr">{branding.phone}</li> : null}
              {branding.email ? <li dir="ltr">{branding.email}</li> : null}
            </ul>
          </div>
        ) : null}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            © {year} {name}. {dictionary.home.footer.rights}
          </p>
          <p>{dictionary.home.footer.tagline}</p>
        </div>
      </div>
    </footer>
  );
}
