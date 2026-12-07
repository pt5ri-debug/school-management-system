import Link from 'next/link';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryDashboard } from '@/lib/library/settings';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import { first } from '@/lib/library/page-utils';
import { LibraryHeader, LibraryPageHeader, StatCard } from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.dashboardView]);
  if (!auth.allowed)
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.library.messages.forbidden}
      </p>
    );
  const { locale, context, dictionary } = auth;
  const t = dictionary.admin.library;
  const query = await searchParams;
  const options = await getLibraryPageOptions(context);
  const branchId = first(query.branchId) ?? options.branches[0]?.id;
  const dashboard = await getLibraryDashboard(context, branchId);

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="overview" />
      <LibraryPageHeader
        title={t.dashboardTitle}
        subtitle={t.dashboardSubtitle}
        actions={
          <form method="get" className="flex items-end gap-2">
            <label className="text-xs font-medium text-slate-600">
              {t.labels.branch}
              <select
                name="branchId"
                defaultValue={branchId ?? ''}
                className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {options.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {locale === 'ar' ? branch.nameAr : branch.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
              {t.actions.search}
            </button>
          </form>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t.labels.total} value={dashboard.titles} hint={t.catalogTitle} />
        <StatCard
          label={t.labels.available}
          value={dashboard.copies.AVAILABLE ?? 0}
          hint={t.copiesTitle}
        />
        <StatCard
          label={t.loansTitle}
          value={dashboard.activeLoans}
          hint={`${dashboard.overdueLoans} ${t.statuses.loan.OVERDUE}`}
        />
        <StatCard
          label={t.reservationsTitle}
          value={dashboard.reservations}
          hint={t.reservationsSubtitle}
        />
        <StatCard
          label={t.incidentsTitle}
          value={dashboard.openIncidents}
          hint={t.statuses.incident.OPEN}
        />
        <StatCard
          label={t.labels.charge}
          value={dashboard.charges}
          hint={t.statuses.charge.PENDING_APPROVAL}
        />
        <StatCard label={t.labels.library} value={dashboard.libraries} />
        <StatCard
          label={t.labels.copy}
          value={Object.values(dashboard.copies).reduce((sum, value) => sum + value, 0)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ['catalog', t.catalogTitle, LIBRARY_PERMISSIONS.catalogView],
          ['copies', t.copiesTitle, LIBRARY_PERMISSIONS.copiesView],
          ['borrowers', t.borrowersTitle, LIBRARY_PERMISSIONS.borrowersView],
          ['loans', t.loansTitle, LIBRARY_PERMISSIONS.loansView],
          ['reservations', t.reservationsTitle, LIBRARY_PERMISSIONS.reservationsView],
          ['incidents', t.incidentsTitle, LIBRARY_PERMISSIONS.incidentsView],
          ['reports', t.reportsTitle, LIBRARY_PERMISSIONS.reportsView],
          ['settings', t.settingsTitle],
        ].map(([key, label]) => (
          <Link
            key={key}
            href={`/${locale}/admin/library/${key}${branchId ? `?branchId=${branchId}` : ''}`}
            className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 hover:border-slate-400"
          >
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}
