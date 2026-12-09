import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { SecurityError } from '@/lib/security/errors';
import { formatMinor } from '@/lib/reporting/shared';
import { getOwnerPortal } from '@/lib/dashboard/owner';
import { OwnerSubnav } from '@/components/owner/owner-subnav';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    from?: string | string[];
    to?: string | string[];
    academicYearId?: string | string[];
  }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).dashboard.ownerTitle };
}

function cardValue(
  value: number,
  unit: string,
  precision: number,
  currency: string,
  locale: string,
) {
  if (unit === 'currency') return `${formatMinor(value, precision)} ${currency}`;
  if (unit === 'percent') return `${value.toLocaleString(locale)}%`;
  return value.toLocaleString(locale);
}

export default async function OwnerPortalPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const labels = getDictionary(locale).dashboard;
  const query = await searchParams;
  const input = {
    from: typeof query.from === 'string' ? query.from : null,
    to: typeof query.to === 'string' ? query.to : null,
    academicYearId: typeof query.academicYearId === 'string' ? query.academicYearId : null,
  };
  let portal;
  try {
    portal = await getOwnerPortal(context, input);
  } catch (error) {
    if (error instanceof SecurityError && (error.status === 403 || error.status === 404)) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
          <h2 className="text-lg font-semibold text-rose-900">{labels.accessDenied}</h2>
          <p className="mt-2 text-sm text-rose-800">{error.message}</p>
          <Link
            href={`/${locale}/admin`}
            className="mt-4 inline-block text-sm font-semibold text-rose-900 underline"
          >
            {labels.nav.dashboard}
          </Link>
        </div>
      );
    }
    throw error;
  }
  const categoryLabels: Record<string, { en: string; ar: string }> = {
    ACADEMIC: { en: 'Academic', ar: 'الأكاديمي' },
    FINANCE: { en: 'Finance', ar: 'المالية' },
    HR: { en: 'People', ar: 'الأفراد' },
    OPERATIONS: { en: 'Operations', ar: 'العمليات' },
    LIBRARY: { en: 'Library', ar: 'المكتبة' },
    TRANSPORTATION: { en: 'Transportation', ar: 'النقل' },
    QUALITY: { en: 'Quality', ar: 'الجودة' },
  };
  const categories = [...new Set(portal.executive.cards.map((card) => card.category))];
  return (
    <div className="space-y-6">
      <OwnerSubnav locale={locale} />
      <section className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          {labels.ownerTitle}
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-ink">
          {locale === 'ar' ? portal.organization.nameAr : portal.organization.nameEn}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/60">{labels.ownerSubtitle}</p>
        <form method="get" className="mt-4 flex flex-wrap items-end gap-3 text-sm">
          <label>
            {labels.generatedAt}
            <input
              type="date"
              name="from"
              defaultValue={input.from ?? ''}
              className="mt-1 block rounded-xl border border-ink/15 px-3 py-2"
            />
          </label>
          <label>
            &nbsp;
            <input
              type="date"
              name="to"
              defaultValue={input.to ?? ''}
              className="mt-1 block rounded-xl border border-ink/15 px-3 py-2"
            />
          </label>
          <button type="submit" className="rounded-xl bg-brand px-4 py-2 font-semibold text-white">
            {labels.refresh}
          </button>
          <Link
            href={`/${locale}/admin/reporting`}
            className="rounded-xl border border-ink/10 px-4 py-2 font-semibold text-ink/70"
          >
            {labels.owner.reportCatalog}
          </Link>
        </form>
        <p className="mt-3 text-xs text-ink/45">
          {labels.owner.scope}: {portal.scope.branchIds.length} {labels.branch} ·{' '}
          {new Date(portal.generatedAt).toLocaleString(locale)}
        </p>
      </section>

      {categories.map((category) => (
        <section key={category} className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-[0.16em] text-ink/50">
            {locale === 'ar'
              ? (categoryLabels[category]?.ar ?? category)
              : (categoryLabels[category]?.en ?? category)}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {portal.executive.cards
              .filter((card) => card.category === category)
              .map((card) => (
                <div
                  key={card.key}
                  className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
                >
                  <p className="text-sm text-ink/55">
                    {locale === 'ar' ? card.labelAr : card.labelEn}
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-ink">
                    {cardValue(
                      card.value,
                      card.unit,
                      portal.currencyPrecision,
                      portal.executive.baseCurrencyCode,
                      locale,
                    )}
                  </p>
                </div>
              ))}
          </div>
        </section>
      ))}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.owner.branchComparison}</h3>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b border-ink/10 text-start text-xs uppercase tracking-[0.12em] text-ink/45">
                <th className="py-2 text-start">{labels.branch}</th>
                <th className="py-2 text-end">{labels.owner.groupOverview}</th>
              </tr>
            </thead>
            <tbody>
              {portal.branches.map((branch) => (
                <tr key={branch.id} className="border-b border-ink/5">
                  <td className="py-2">{locale === 'ar' ? branch.nameAr : branch.nameEn}</td>
                  <td className="py-2 text-end font-semibold">
                    {branch.students.toLocaleString(locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-ink/45">
            Active students by branch. Finance is not allocated per branch on this page.
          </p>
        </section>

        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.owner.quality}</h3>
          {portal.quality ? (
            <ul className="mt-4 divide-y divide-ink/10 text-sm">
              {portal.quality.checks.map((check) => (
                <li key={check.key} className="flex items-center justify-between gap-3 py-2">
                  <span>{locale === 'ar' ? check.titleAr : check.titleEn}</span>
                  <span
                    className={
                      check.count > 0
                        ? 'font-semibold text-amber-800'
                        : 'font-semibold text-emerald-700'
                    }
                  >
                    {check.count.toLocaleString(locale)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink/50">{labels.owner.qualityUnavailable}</p>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.owner.followUps}</h3>
          {portal.followUps.length === 0 ? (
            <p className="mt-4 text-sm text-ink/50">{labels.owner.noFollowUps}</p>
          ) : (
            <ul className="mt-4 divide-y divide-ink/10 text-sm">
              {portal.followUps.map((item) => (
                <li key={item.id} className="py-3">
                  <p className="font-medium text-ink">
                    {item.reference} · {item.subject}
                  </p>
                  <p className="mt-1 text-xs text-ink/50">
                    {item.priority} · {item.status} ·{' '}
                    {locale === 'ar' ? item.branchNameAr : item.branchNameEn}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.owner.announcements}</h3>
          {portal.announcements.length === 0 ? (
            <p className="mt-4 text-sm text-ink/50">{labels.owner.noAnnouncements}</p>
          ) : (
            <ul className="mt-4 divide-y divide-ink/10 text-sm">
              {portal.announcements.map((item) => (
                <li key={item.id} className="py-3">
                  <p className="font-medium text-ink">
                    {locale === 'ar' ? item.titleAr : item.titleEn}
                  </p>
                  <p className="mt-1 text-xs text-ink/50">
                    {item.reference} ·{' '}
                    {item.publishedAt ? new Date(item.publishedAt).toLocaleString(locale) : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-ink">{labels.owner.notes}</h3>
        <ul className="mt-3 space-y-2 text-sm text-ink/60">
          {[...portal.notes, ...portal.executive.notes].map((note) => (
            <li key={note}>• {note}</li>
          ))}
        </ul>
        <Link
          href={`/${locale}/admin/reporting`}
          className="mt-4 inline-block text-sm font-semibold text-brand hover:underline"
        >
          {labels.owner.reports}
        </Link>
      </section>
    </div>
  );
}
