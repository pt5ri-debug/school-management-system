import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listStudents } from '@/lib/admissions/people';
import { listRequestTypes, listRequests } from '@/lib/student-affairs/requests';
import { STUDENT_AFFAIRS_REQUEST_STATUSES } from '@/lib/student-affairs/constants';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { AffairsForm } from '@/components/student-affairs/affairs-client';

export const dynamic = 'force-dynamic';
type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StudentAffairsRequestsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.request.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const status = first(query.status) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const [result, requestTypes, students] = await Promise.all([
    listRequests(context, { search, status: status || undefined, page, pageSize: 25 }),
    listRequestTypes(context),
    hasPermission(context, 'student.profile.view')
      ? listStudents(context, { pageSize: 100, status: 'ACTIVE' })
      : Promise.resolve({ items: [] }),
  ]);
  const csrfToken = await getServerCsrfToken();
  const statusLabel = (value: string) =>
    labels.statuses[value as keyof typeof labels.statuses] ?? value;
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    params.set('page', String(nextPage));
    return `/${locale}/admin/student-affairs/requests?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.requestsTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.requestsSubtitle}</p>
      </header>
      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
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
          <span className="block font-medium text-ink">{labels.fields.status}</span>
          <select
            name="status"
            defaultValue={status}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allStatuses}</option>
            {STUDENT_AFFAIRS_REQUEST_STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.fields.search}
          </button>
          <Link
            href={`/${locale}/admin/student-affairs/requests`}
            className="rounded-lg border border-ink/15 px-4 py-2 text-sm text-ink/70"
          >
            {dictionary.admin.admissions.actions.clear}
          </Link>
        </div>
      </form>
      {hasPermission(context, 'student-affairs.request.create') &&
      requestTypes.length > 0 &&
      students.items.length > 0 ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.actions.createRequest}</h3>
          <div className="mt-3">
            <AffairsForm
              endpoint="/api/v1/admin/student-affairs/requests"
              csrfToken={csrfToken}
              submitLabel={labels.actions.createRequest}
              successMessage={labels.messages.saved}
              fields={[
                {
                  name: 'studentId',
                  label: labels.fields.student,
                  type: 'select',
                  required: true,
                  options: students.items.map((student) => ({
                    value: student.id,
                    label: `${student.studentNumber} · ${student.nameEn}`,
                  })),
                },
                {
                  name: 'requestTypeId',
                  label: labels.fields.requestType,
                  type: 'select',
                  required: true,
                  options: requestTypes.map((type) => ({
                    value: type.id,
                    label: locale === 'ar' ? type.nameAr : type.nameEn,
                  })),
                },
                {
                  name: 'description',
                  label: labels.fields.description,
                  type: 'textarea',
                  required: true,
                },
                { name: 'dueDate', label: labels.fields.dueDate, type: 'date' },
              ]}
            />
          </div>
        </section>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-left text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.requestNumber}</th>
              <th className="px-4 py-3">{labels.fields.student}</th>
              <th className="px-4 py-3">{labels.fields.requestType}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {result.items.map((request) => (
              <tr key={request.id}>
                <td className="px-4 py-3 font-medium text-ink">{request.requestNumber}</td>
                <td className="px-4 py-3 text-ink/70">
                  {locale === 'ar'
                    ? request.studentNameAr || request.studentNameEn
                    : request.studentNameEn}
                </td>
                <td className="px-4 py-3 text-ink/70">
                  {locale === 'ar' ? request.typeNameAr : request.typeNameEn}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">
                    {statusLabel(request.status)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/${locale}/admin/student-affairs/requests/${request.id}`}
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
