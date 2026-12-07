import {
  LIBRARY_PERMISSIONS,
  LIBRARY_REPORT_TYPES,
  type LibraryReportType,
} from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import { first } from '@/lib/library/page-utils';
import { runLibraryReport } from '@/lib/library/reports';
import { LibraryHeader, LibraryPageHeader, LibraryTable } from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.reportsView]);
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
  const type = (first(query.type) ?? 'CATALOG') as LibraryReportType;
  const report = await runLibraryReport(context, {
    type,
    branchId,
    from: first(query.from),
    to: first(query.to),
    status: first(query.status),
    pageSize: 100,
  });
  const exportQuery = new URLSearchParams({
    type,
    ...(branchId ? { branchId } : {}),
    ...(first(query.from) ? { from: first(query.from)! } : {}),
    ...(first(query.to) ? { to: first(query.to)! } : {}),
  }).toString();

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="reports" />
      <LibraryPageHeader title={t.reportsTitle} subtitle={t.reportsSubtitle} />
      <form
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4"
      >
        <label className="text-xs font-medium text-slate-600">
          {t.labels.type}
          <select
            name="type"
            defaultValue={type}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {LIBRARY_REPORT_TYPES.map((reportType) => (
              <option key={reportType} value={reportType}>
                {reportType.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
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
        <label className="text-xs font-medium text-slate-600">
          {t.labels.from}
          <input
            type="date"
            name="from"
            defaultValue={first(query.from) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.labels.to}
          <input
            type="date"
            name="to"
            defaultValue={first(query.to) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
          {t.actions.search}
        </button>
        <a
          href={`/api/v1/admin/library/reports/export?${exportQuery}`}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"
        >
          {t.actions.export}
        </a>
      </form>
      <p className="text-xs text-slate-500">{t.messages.csvNote}</p>
      <LibraryTable
        columns={report.columns.map((column) =>
          locale === 'ar' ? column.labelAr : column.labelEn,
        )}
        rows={report.rows.map((row) =>
          report.columns.map((column) => String(row[column.key] ?? '—')),
        )}
        empty={t.messages.noData}
      />
      <p className="text-xs text-slate-500">
        {report.total} {t.labels.total}
      </p>
    </section>
  );
}
