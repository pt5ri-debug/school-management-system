import { getInventorySummary, listCopies } from '@/lib/library/copies';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import { displayTitle, first, statusTone } from '@/lib/library/page-utils';
import {
  LibraryHeader,
  LibraryPageHeader,
  LibraryTable,
  StatCard,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryInventoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.copiesView]);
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
  if (!branchId) return <p className="p-6 text-sm text-slate-600">{t.messages.selectBranch}</p>;
  const [summary, copies] = await Promise.all([
    getInventorySummary(context, branchId),
    listCopies(context, { branchId, status: first(query.status), pageSize: 100 }),
  ]);

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="inventory" />
      <LibraryPageHeader title={t.inventoryTitle} subtitle={t.inventorySubtitle} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t.labels.total} value={summary.total} />
        {summary.byStatus.map((row) => (
          <StatCard
            key={row.status}
            label={t.statuses.copy[row.status as keyof typeof t.statuses.copy] ?? row.status}
            value={row._count._all}
          />
        ))}
      </div>
      <form
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4"
      >
        <label className="text-xs font-medium text-slate-600">
          {t.labels.branch}
          <select
            name="branchId"
            defaultValue={branchId}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {locale === 'ar' ? branch.nameAr : branch.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.labels.status}
          <select
            name="status"
            defaultValue={first(query.status) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {Object.entries(t.statuses.copy).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
          {t.actions.search}
        </button>
      </form>
      <LibraryTable
        columns={[
          t.labels.barcode,
          t.labels.title,
          t.labels.shelfLocation,
          t.labels.condition,
          t.labels.status,
        ]}
        rows={copies.items.map((copy) => [
          <span key="barcode" className="font-mono text-xs">
            {copy.barcode}
          </span>,
          displayTitle(copy.title, locale),
          copy.shelfLocation ?? '—',
          <StatusPill
            key="condition"
            label={
              t.statuses.condition[copy.condition as keyof typeof t.statuses.condition] ??
              copy.condition
            }
            tone={statusTone(copy.condition)}
          />,
          <StatusPill
            key="status"
            label={t.statuses.copy[copy.status as keyof typeof t.statuses.copy] ?? copy.status}
            tone={statusTone(copy.status)}
          />,
        ])}
        empty={t.messages.noCopies}
      />
    </section>
  );
}
