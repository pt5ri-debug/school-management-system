import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listGuardians } from '@/lib/admissions/people';
import { listBranches } from '@/lib/academic/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function GuardiansPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'guardian.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const [branches, result] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    listGuardians(context, { search, page, pageSize: 25 }),
  ]);
  const branchOptions = branches.map((branch) => ({
    value: branch.id,
    label: `${locale === 'ar' ? branch.nameAr : branch.nameEn} (${branch.code})`,
  }));
  const createFields: AcademicFormField[] = [
    {
      name: 'branchId',
      label: labels.fields.branch,
      type: 'select',
      nullable: true,
      options: branchOptions,
    },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', nullable: true },
    { name: 'phone', label: labels.fields.phone, type: 'text', nullable: true },
    { name: 'email', label: labels.fields.email, type: 'text', nullable: true },
    { name: 'address', label: labels.fields.address, type: 'textarea', nullable: true },
    { name: 'occupation', label: labels.fields.occupation, type: 'text', nullable: true },
  ];
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    params.set('page', String(nextPage));
    return `/${locale}/admin/guardians?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.guardiansTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.guardiansSubtitle}</p>
      </header>
      {hasPermission(context, 'guardian.manage') ? (
        <details className="rounded-2xl border border-ink/10 bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold text-brand">
            {labels.actions.createGuardian}
          </summary>
          <div className="mt-4">
            <AcademicForm
              endpoint="/api/v1/admin/guardians"
              method="POST"
              csrfToken={await getServerCsrfToken()}
              fields={createFields}
              labels={{
                save: labels.actions.save,
                saved: labels.messages.saved,
                actionFailed: labels.messages.actionFailed,
                select: labels.fields.branch,
                none: labels.fields.allBranches,
              }}
              submitLabel={labels.actions.createGuardian}
            />
          </div>
        </details>
      ) : null}
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink/10 bg-card p-4"
      >
        <label className="min-w-64 flex-1 space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.search}</span>
          <input
            name="search"
            defaultValue={search}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <button
          type="submit"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          {labels.actions.apply}
        </button>
        <Link
          href={`/${locale}/admin/guardians`}
          className="rounded-lg border border-ink/15 px-4 py-2 text-sm text-ink/70"
        >
          {labels.actions.clear}
        </Link>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/60">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.guardianNumber}</th>
              <th className="px-4 py-3 text-start">{labels.fields.guardian}</th>
              <th className="px-4 py-3 text-start">{labels.fields.phone}</th>
              <th className="px-4 py-3 text-start">{labels.fields.linkedStudents}</th>
              <th className="px-4 py-3 text-start">{labels.fields.status}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((guardian) => (
              <tr key={guardian.id} className="border-t border-ink/5">
                <td className="px-4 py-3 font-medium text-brand">
                  <Link href={`/${locale}/admin/guardians/${guardian.id}`}>
                    {guardian.guardianNumber}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <Link
                    className="font-medium text-ink hover:text-brand"
                    href={`/${locale}/admin/guardians/${guardian.id}`}
                  >
                    {locale === 'ar' ? guardian.nameAr : guardian.nameEn}
                  </Link>
                  <div className="text-xs text-ink/50">{guardian.email}</div>
                </td>
                <td className="px-4 py-3">{guardian.phone ?? '—'}</td>
                <td className="px-4 py-3">
                  {guardian.linkedStudents.length > 0
                    ? guardian.linkedStudents.map((student) => (
                        <Link
                          key={student.studentId}
                          className="me-2 text-brand"
                          href={`/${locale}/admin/students/${student.studentId}`}
                        >
                          {student.studentNumber}
                        </Link>
                      ))
                    : '—'}
                </td>
                <td className="px-4 py-3">
                  {guardian.isActive ? labels.fields.active : labels.statuses.INACTIVE}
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
