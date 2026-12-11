import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listStudents } from '@/lib/admissions/people';
import { listBranches } from '@/lib/academic/service';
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

export default async function StudentsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'student.profile.view')) {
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
    listStudents(context, {
      search,
      branchId: branchFilter || undefined,
      status: statusFilter || undefined,
      page,
      pageSize: 25,
    }),
  ]);
  const branchOptions = branches.map((branch) => ({
    value: branch.id,
    label: `${locale === 'ar' ? branch.nameAr : branch.nameEn} (${branch.code})`,
  }));
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (branchFilter) params.set('branchId', branchFilter);
    if (statusFilter) params.set('status', statusFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/students?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-ink">{labels.studentsTitle}</h2>
          <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.studentsSubtitle}</p>
        </div>
        {hasPermission(context, 'student.profile.create') &&
        hasPermission(context, 'enrollment.create') &&
        hasPermission(context, 'guardian.manage') ? (
          <div className="flex flex-wrap gap-2">
            <Link
              className="rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm font-semibold text-brand"
              href={`/${locale}/admin/students/import`}
            >
              {labels.nav.importStudents}
            </Link>
            <Link
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
              href={`/${locale}/admin/students/new`}
            >
              {labels.actions.registerStudent}
            </Link>
          </div>
        ) : null}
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
            <option value="">{labels.fields.allBranches}</option>
            {branchOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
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
            {['ACTIVE', 'INACTIVE', 'GRADUATED', 'WITHDRAWN', 'ARCHIVED'].map((value) => (
              <option key={value} value={value}>
                {labels.statuses[value as keyof typeof labels.statuses]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.actions.apply}
          </button>
          <Link
            href={`/${locale}/admin/students`}
            className="rounded-lg border border-ink/15 px-4 py-2 text-sm text-ink/70"
          >
            {labels.actions.clear}
          </Link>
        </div>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/60">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.studentNumber}</th>
              <th className="px-4 py-3 text-start">{labels.fields.student}</th>
              <th className="px-4 py-3 text-start">{labels.fields.branch}</th>
              <th className="px-4 py-3 text-start">{labels.fields.currentEnrollment}</th>
              <th className="px-4 py-3 text-start">{labels.fields.status}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((student) => (
              <tr key={student.id} className="border-t border-ink/5">
                <td className="px-4 py-3 font-medium text-brand">
                  <Link href={`/${locale}/admin/students/${student.id}`}>
                    {student.studentNumber}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">
                    {locale === 'ar' ? student.nameAr : student.nameEn}
                  </div>
                  <div className="text-xs text-ink/50">{student.dateOfBirth.slice(0, 10)}</div>
                </td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? student.branchNameAr : student.branchNameEn}
                </td>
                <td className="px-4 py-3">
                  {student.currentEnrollment
                    ? `${student.currentEnrollment.gradeNameEn} · ${student.currentEnrollment.sectionNameEn}`
                    : '—'}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">
                    {labels.statuses[student.status as keyof typeof labels.statuses] ??
                      student.status}
                  </span>
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-ink/55">
                  {labels.messages.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm text-ink/60">
        <span>{result.total}</span>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link className="rounded-lg border border-ink/15 px-3 py-1.5" href={pageHref(page - 1)}>
              {labels.actions.previous}
            </Link>
          ) : null}
          {page < result.totalPages ? (
            <Link className="rounded-lg border border-ink/15 px-3 py-1.5" href={pageHref(page + 1)}>
              {labels.actions.next}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
