import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listAcademicTerms, listAcademicYears } from '@/lib/academic/service';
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

export default async function AcademicTermsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'academic.term.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const yearFilter = first(query.academicYearId) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const years = hasPermission(context, 'academic.year.view')
    ? await listAcademicYears(context)
    : [];
  const result = await listAcademicTerms(context, {
    search,
    academicYearId: yearFilter || undefined,
    page,
    pageSize: 25,
  });
  const editing = first(query.edit)
    ? result.items.find((term) => term.id === first(query.edit))
    : undefined;
  const yearOptions = years.map((year) => ({ value: year.id, label: year.name }));
  const createFields: AcademicFormField[] = [
    {
      name: 'academicYearId',
      label: labels.fields.academicYear,
      type: 'select',
      required: true,
      options: yearOptions,
    },
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    { name: 'startsOn', label: labels.fields.startDate, type: 'date', required: true },
    { name: 'endsOn', label: labels.fields.endDate, type: 'date', required: true },
    { name: 'displayOrder', label: labels.fields.displayOrder, type: 'number', min: 0 },
    { name: 'isActive', label: labels.messages.active, type: 'checkbox' },
  ];
  const editFields: AcademicFormField[] = createFields.filter(
    (field) => field.name !== 'academicYearId',
  );
  const csrfToken = await getServerCsrfToken();
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (yearFilter) params.set('academicYearId', yearFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/academic-terms?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.termsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.termsSubtitle}</p>
      </header>
      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-3"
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
          <span className="block font-medium text-ink">{labels.fields.academicYear}</span>
          <select
            name="academicYearId"
            defaultValue={yearFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allYears}</option>
            {yearOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-3">
          <button type="submit" className="rounded-lg border border-ink/15 px-3 py-2 text-sm">
            {labels.actions.apply}
          </button>
          <Link href={`/${locale}/admin/academic-terms`} className="text-sm text-brand">
            {labels.actions.clear}
          </Link>
        </div>
      </form>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">
          {editing ? labels.actions.edit : labels.actions.create}
        </h3>
        <AcademicForm
          key={editing?.id ?? 'create'}
          endpoint={
            editing ? `/api/v1/admin/academic/terms/${editing.id}` : '/api/v1/admin/academic/terms'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={editing ? editFields : createFields}
          initial={editing}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/academic-terms`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/academic-terms`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.academicYear}</th>
              <th className="px-4 py-3">{labels.fields.code}</th>
              <th className="px-4 py-3">{labels.fields.nameEn}</th>
              <th className="px-4 py-3">{labels.fields.nameAr}</th>
              <th className="px-4 py-3">{labels.fields.startDate}</th>
              <th className="px-4 py-3">{labels.fields.endDate}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {result.items.map((term) => (
              <tr key={term.id}>
                <td className="px-4 py-3">{term.academicYearName}</td>
                <td className="px-4 py-3 font-medium text-ink">{term.code}</td>
                <td className="px-4 py-3">{term.nameEn}</td>
                <td className="px-4 py-3">{term.nameAr}</td>
                <td className="px-4 py-3">{term.startsOn.slice(0, 10)}</td>
                <td className="px-4 py-3">{term.endsOn.slice(0, 10)}</td>
                <td className="px-4 py-3">
                  {term.isActive ? labels.messages.active : labels.messages.inactive}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/${locale}/admin/academic-terms?edit=${term.id}`}
                      className="text-brand"
                    >
                      {labels.actions.edit}
                    </Link>
                    {term.isActive && hasPermission(context, 'academic.term.archive') ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/academic/terms/${term.id}/archive`}
                        csrfToken={csrfToken}
                        label={labels.actions.archiveTerm}
                        confirmMessage={labels.messages.confirmArchive}
                        variant="danger"
                      />
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-ink/50">
                  {labels.messages.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
      <div className="flex items-center justify-between text-sm text-ink/65">
        <span>
          {labels.messages.showing} {result.items.length} {labels.messages.of} {result.total}
        </span>
        <div className="flex gap-3">
          {result.page > 1 ? (
            <Link href={pageHref(result.page - 1)} className="text-brand">
              {labels.actions.previous}
            </Link>
          ) : null}
          {result.page < result.totalPages ? (
            <Link href={pageHref(result.page + 1)} className="text-brand">
              {labels.actions.next}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
