import Link from 'next/link';
import { getFinanceReport } from '@/lib/finance/reports';
import { FINANCE_REPORT_TYPES } from '@/lib/finance/constants';
import {
  getFinanceOptions,
  branchOptions,
  yearOptions,
  studentOptions,
} from '@/lib/finance/page-options';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { EmptyState, FinanceForbidden, FinanceHeader } from '@/components/finance/finance-ui';
import type { FinanceReportType } from '@/lib/finance/constants';

export const dynamic = 'force-dynamic';

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const page = await requireFinancePage(params, ['finance.report.view', 'finance.dashboard.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary } = page;
  const labels = dictionary.admin.finance;
  const query = await searchParams;
  const type = (single(query.type) ?? 'OUTSTANDING_FEES') as FinanceReportType;
  const options = await getFinanceOptions(context);
  let report: Awaited<ReturnType<typeof getFinanceReport>> | null = null;
  let error: string | null = null;
  try {
    report = await getFinanceReport(context, {
      type,
      branchId: single(query.branchId),
      academicYearId: single(query.academicYearId),
      studentId: single(query.studentId),
      from: single(query.from) ? new Date(single(query.from) as string) : undefined,
      to: single(query.to) ? new Date(single(query.to) as string) : undefined,
      page: 1,
      pageSize: 100,
    });
  } catch (cause) {
    error = cause instanceof Error ? cause.message : labels.messages.actionFailed;
  }
  const accountReport = report && 'account' in report ? report.account : null;
  const rows =
    report && 'rows' in report && Array.isArray(report.rows)
      ? (report.rows as Array<Record<string, unknown>>)
      : [];
  const columns = rows.length > 0 ? Object.keys(rows[0] ?? {}) : [];
  const exportQuery = new URLSearchParams({ type });
  for (const key of ['branchId', 'academicYearId', 'studentId', 'from', 'to']) {
    const value = single(query[key]);
    if (value) exportQuery.set(key, value);
  }
  return (
    <div>
      <FinanceHeader
        title={labels.nav.reports}
        subtitle={labels.overview.reportsText}
        locale={locale}
        labels={labels}
      />
      <form
        method="get"
        className="mb-6 grid gap-3 rounded-2xl border border-ink/10 bg-white p-5 sm:grid-cols-3"
      >
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.reportType}</span>
          <select
            name="type"
            defaultValue={type}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          >
            {FINANCE_REPORT_TYPES.map((value) => (
              <option key={value} value={value}>
                {labels.reports[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.branch}</span>
          <select
            name="branchId"
            defaultValue={single(query.branchId) ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          >
            <option value="">—</option>
            {branchOptions(options, locale).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.academicYear}</span>
          <select
            name="academicYearId"
            defaultValue={single(query.academicYearId) ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          >
            <option value="">—</option>
            {yearOptions(options).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.student}</span>
          <select
            name="studentId"
            defaultValue={single(query.studentId) ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          >
            <option value="">—</option>
            {studentOptions(options, locale).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.from}</span>
          <input
            type="date"
            name="from"
            defaultValue={single(query.from) ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.to}</span>
          <input
            type="date"
            name="to"
            defaultValue={single(query.to) ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          />
        </label>
        <div className="flex items-end gap-3 sm:col-span-3">
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.actions.view}
          </button>
          <Link
            href={`/api/v1/admin/finance/reports/export?${exportQuery.toString()}`}
            className="rounded-lg border border-ink/15 px-4 py-2 text-sm font-semibold"
          >
            {labels.actions.export}
          </Link>
        </div>
      </form>
      {error ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {!report ? null : accountReport ? (
        <section className="rounded-2xl border border-ink/10 bg-white p-5">
          <h3 className="mb-3 text-lg font-semibold">
            {locale === 'ar' ? accountReport.student.nameAr : accountReport.student.nameEn}
          </h3>
          <dl className="grid gap-3 sm:grid-cols-3">
            {Object.entries(accountReport.summary).map(([key, value]) => (
              <div key={key} className="rounded-lg border border-ink/10 p-3">
                <dt className="text-xs uppercase text-ink/50">{key}</dt>
                <dd className="mt-1 font-mono tabular-nums">{String(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : rows.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                {columns.map((column) => (
                  <th key={column} className="px-3 py-2 text-start">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-t border-ink/5">
                  {columns.map((column) => (
                    <td key={column} className="px-3 py-2">
                      {row[column] instanceof Date
                        ? (row[column] as Date).toISOString().slice(0, 10)
                        : typeof row[column] === 'object'
                          ? JSON.stringify(row[column])
                          : String(row[column] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
