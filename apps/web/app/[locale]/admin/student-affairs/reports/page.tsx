import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listBranches } from '@/lib/academic/service';
import { getReportOverview } from '@/lib/student-affairs/reports';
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

export default async function StudentAffairsReportsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.report.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const branchId = first(query.branchId) ?? '';
  const from = first(query.from) ?? '';
  const to = first(query.to) ?? '';
  const [branches, report] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    getReportOverview(context, {
      branchId: branchId || undefined,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    }),
  ]);
  const exportParams = new URLSearchParams();
  if (branchId) exportParams.set('branchId', branchId);
  if (from) exportParams.set('from', from);
  if (to) exportParams.set('to', to);
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-ink">{labels.reportsTitle}</h2>
          <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.reportsSubtitle}</p>
        </div>
        {hasPermission(context, 'student-affairs.report.export') ? (
          <a
            href={`/api/v1/admin/student-affairs/reports/export?${exportParams.toString()}`}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            CSV
          </a>
        ) : null}
      </header>
      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.branch}</span>
          <select
            name="branchId"
            defaultValue={branchId}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{dictionary.admin.admissions.fields.allBranches}</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {locale === 'ar' ? branch.nameAr : branch.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.from}</span>
          <input
            type="date"
            name="from"
            defaultValue={from}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.to}</span>
          <input
            type="date"
            name="to"
            defaultValue={to}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.fields.search}
          </button>
        </div>
      </form>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-ink/45">
            {labels.fields.totalStudents}
          </p>
          <p className="mt-2 text-3xl font-semibold text-ink">{report.students.total}</p>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-ink/45">
            {labels.fields.pendingRequests}
          </p>
          <p className="mt-2 text-3xl font-semibold text-ink">{report.requests.pending}</p>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-ink/45">
            {labels.fields.overdueRequests}
          </p>
          <p className="mt-2 text-3xl font-semibold text-ink">{report.requests.overdue}</p>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-ink/45">{labels.certificatesTitle}</p>
          <p className="mt-2 text-3xl font-semibold text-ink">{report.activity.documentsIssued}</p>
        </div>
      </section>
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.branch}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {report.students.byBranch.map((entry) => (
              <li key={entry.branchId} className="flex justify-between rounded-lg bg-white p-3">
                <span>{locale === 'ar' ? entry.branchNameAr : entry.branchNameEn}</span>
                <span className="font-semibold">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.status}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {report.students.byStatus.map((entry) => (
              <li key={entry.status} className="flex justify-between rounded-lg bg-white p-3">
                <span>
                  {labels.statuses[entry.status as keyof typeof labels.statuses] ?? entry.status}
                </span>
                <span className="font-semibold">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.requestType}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {report.requests.byType.map((entry) => (
              <li
                key={entry.requestTypeId}
                className="flex justify-between rounded-lg bg-white p-3"
              >
                <span>{locale === 'ar' ? entry.nameAr : entry.nameEn}</span>
                <span className="font-semibold">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.transfersTitle}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex justify-between rounded-lg bg-white p-3">
              <span>{labels.transfersTitle}</span>
              <span className="font-semibold">{report.activity.transfers}</span>
            </li>
            <li className="flex justify-between rounded-lg bg-white p-3">
              <span>{labels.withdrawalsTitle}</span>
              <span className="font-semibold">{report.activity.withdrawals}</span>
            </li>
            <li className="flex justify-between rounded-lg bg-white p-3">
              <span>{labels.readmissionsTitle}</span>
              <span className="font-semibold">{report.activity.reAdmissions}</span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
