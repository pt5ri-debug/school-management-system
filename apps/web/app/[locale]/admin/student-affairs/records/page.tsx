import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listBranches } from '@/lib/academic/service';
import { listStudentAffairsRecords } from '@/lib/student-affairs/records';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StudentAffairsRecordsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.record.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const branchFilter = first(query.branchId) ?? '';
  const statusFilter = first(query.status) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const [branches, result] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    listStudentAffairsRecords(context, {
      search,
      branchId: branchFilter || undefined,
      status: statusFilter || undefined,
      page,
      pageSize: 25,
    }),
  ]);
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (branchFilter) params.set('branchId', branchFilter);
    if (statusFilter) params.set('status', statusFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/student-affairs/records?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.recordsTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.recordsSubtitle}</p>
      </header>
      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.search}</span>
          <input
            name="search"
            defaultValue={search}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.branch}</span>
          <select
            name="branchId"
            defaultValue={branchFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{dictionary.admin.admissions.fields.allBranches}</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {locale === 'ar' ? branch.nameAr : branch.nameEn} ({branch.code})
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.status}</span>
          <select
            name="status"
            defaultValue={statusFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allStatuses}</option>
            {[
              'ACTIVE',
              'INACTIVE',
              'SUSPENDED',
              'WITHDRAWN',
              'TRANSFERRED',
              'GRADUATED',
              'ARCHIVED',
            ].map((value) => (
              <option key={value} value={value}>
                {labels.statuses[value as keyof typeof labels.statuses]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2 sm:col-span-2">
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.fields.search}
          </button>
          <Link
            href={`/${locale}/admin/student-affairs/records`}
            className="rounded-lg border border-ink/15 px-4 py-2 text-sm text-ink/70"
          >
            {dictionary.admin.admissions.actions.clear}
          </Link>
        </div>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-left text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.student}</th>
              <th className="px-4 py-3">{labels.fields.studentNumber}</th>
              <th className="px-4 py-3">{labels.fields.branch}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {result.items.map((record) => (
              <tr key={record.id}>
                <td className="px-4 py-3 font-medium text-ink">
                  {locale === 'ar' ? record.nameAr || record.nameEn : record.nameEn}
                  {record.currentEnrollment ? (
                    <span className="block text-xs font-normal text-ink/55">
                      {record.currentEnrollment.gradeNameEn} ·{' '}
                      {record.currentEnrollment.sectionNameEn}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-ink/70">{record.studentNumber}</td>
                <td className="px-4 py-3 text-ink/70">
                  {locale === 'ar' ? record.branchNameAr : record.branchNameEn}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">
                    {labels.statuses[record.status as keyof typeof labels.statuses] ??
                      record.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/${locale}/admin/student-affairs/records/${record.id}`}
                    className="font-semibold text-brand"
                  >
                    {labels.actions.viewRecord}
                  </Link>
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink/55">
                  {labels.fields.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm text-ink/65">
        <span>
          {labels.fields.page} {result.page} / {Math.max(1, result.totalPages)} · {result.total}
        </span>
        <div className="flex gap-2">
          {result.page > 1 ? (
            <Link
              href={pageHref(result.page - 1)}
              className="rounded-lg border border-ink/15 px-3 py-1.5"
            >
              {dictionary.admin.admissions.actions.previous}
            </Link>
          ) : null}
          {result.page < result.totalPages ? (
            <Link
              href={pageHref(result.page + 1)}
              className="rounded-lg border border-ink/15 px-3 py-1.5"
            >
              {dictionary.admin.admissions.actions.next}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
