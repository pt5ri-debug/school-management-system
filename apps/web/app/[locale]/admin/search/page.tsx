import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { getGlobalSearch } from '@/lib/dashboard/search';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).dashboard.searchTitle };
}

export default async function SearchPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const labels = getDictionary(locale).dashboard;
  const rawQuery = (await searchParams).q;
  const query = typeof rawQuery === 'string' ? rawQuery : '';
  const result = await getGlobalSearch(context, query);
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-ink">{labels.searchTitle}</h2>
        <p className="mt-2 text-sm text-ink/60">{labels.searchHint}</p>
        <form method="get" className="mt-4 flex max-w-2xl gap-2">
          <label className="sr-only" htmlFor="global-search-page">
            {labels.searchTitle}
          </label>
          <input
            id="global-search-page"
            name="q"
            type="search"
            defaultValue={query}
            className="min-w-0 flex-1 rounded-xl border border-ink/15 px-3 py-2 text-sm"
            placeholder={labels.searchPlaceholder}
          />
          <button
            type="submit"
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.nav.search}
          </button>
        </form>
        <p className="mt-3 text-xs text-ink/45">
          {labels.generatedAt}: {new Date(result.generatedAt).toLocaleString(locale)}
        </p>
      </section>

      {result.note ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {result.note}
        </p>
      ) : null}

      {result.groups.map((group) => (
        <section key={group.key} className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">
            {locale === 'ar' ? group.labelAr : group.labelEn}
          </h3>
          <ul className="mt-4 divide-y divide-ink/10">
            {group.items.map((item) => (
              <li key={item.id} className="py-3">
                <Link
                  href={`/${locale}${item.href}`}
                  className="font-medium text-ink hover:text-brand"
                >
                  {locale === 'ar' ? item.labelAr : item.labelEn}
                </Link>
                <p className="mt-1 text-xs text-ink/50">
                  {locale === 'ar' ? item.metaAr : item.metaEn}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
