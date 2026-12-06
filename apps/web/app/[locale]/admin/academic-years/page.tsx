import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listAcademicYears } from '@/lib/academic/service';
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

export default async function AcademicYearsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'academic.year.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const years = await listAcademicYears(context);
  const editing = first(query.edit)
    ? years.find((year) => year.id === first(query.edit))
    : undefined;
  const createFields: AcademicFormField[] = [
    { name: 'name', label: labels.fields.academicYear, type: 'text', required: true },
    { name: 'startsOn', label: labels.fields.startDate, type: 'date', required: true },
    { name: 'endsOn', label: labels.fields.endDate, type: 'date', required: true },
  ];
  const editFields = createFields;
  const csrfToken = await getServerCsrfToken();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.yearsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.yearsSubtitle}</p>
      </header>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">
          {editing ? labels.actions.edit : labels.actions.create}
        </h3>
        <AcademicForm
          key={editing?.id ?? 'create'}
          endpoint={
            editing ? `/api/v1/admin/academic/years/${editing.id}` : '/api/v1/admin/academic/years'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={editing ? editFields : createFields}
          initial={editing}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/academic-years`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/academic-years`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.academicYear}</th>
              <th className="px-4 py-3">{labels.fields.startDate}</th>
              <th className="px-4 py-3">{labels.fields.endDate}</th>
              <th className="px-4 py-3">{labels.fields.terms}</th>
              <th className="px-4 py-3">{labels.fields.sectionsCount}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {years.map((year) => (
              <tr key={year.id}>
                <td className="px-4 py-3 font-medium text-ink">{year.name}</td>
                <td className="px-4 py-3">{year.startsOn.slice(0, 10)}</td>
                <td className="px-4 py-3">{year.endsOn.slice(0, 10)}</td>
                <td className="px-4 py-3">{year.termCount}</td>
                <td className="px-4 py-3">{year.sectionCount}</td>
                <td className="px-4 py-3">
                  {year.isActive ? labels.messages.active : labels.messages.inactive}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/${locale}/admin/academic-years?edit=${year.id}`}
                      className="text-brand"
                    >
                      {labels.actions.edit}
                    </Link>
                    {!year.isActive && hasPermission(context, 'academic.year.activate') ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/academic/years/${year.id}/activate`}
                        csrfToken={csrfToken}
                        label={labels.actions.activateYear}
                      />
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {years.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-ink/50">
                  {labels.messages.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
