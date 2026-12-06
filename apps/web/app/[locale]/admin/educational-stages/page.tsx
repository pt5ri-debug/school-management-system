import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listEducationalStages } from '@/lib/academic/service';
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

export default async function EducationalStagesPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'academic.stage.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const stages = await listEducationalStages(context);
  const editing = first(query.edit)
    ? stages.find((stage) => stage.id === first(query.edit))
    : undefined;
  const fields: AcademicFormField[] = [
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    { name: 'displayOrder', label: labels.fields.displayOrder, type: 'number', min: 0 },
    { name: 'isActive', label: labels.messages.active, type: 'checkbox' },
  ];
  const csrfToken = await getServerCsrfToken();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.stagesTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.stagesSubtitle}</p>
      </header>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">
          {editing ? labels.actions.edit : labels.actions.create}
        </h3>
        <AcademicForm
          key={editing?.id ?? 'create'}
          endpoint={
            editing
              ? `/api/v1/admin/academic/stages/${editing.id}`
              : '/api/v1/admin/academic/stages'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={fields}
          initial={editing}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/educational-stages`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/educational-stages`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.code}</th>
              <th className="px-4 py-3">{labels.fields.nameEn}</th>
              <th className="px-4 py-3">{labels.fields.nameAr}</th>
              <th className="px-4 py-3">{labels.fields.displayOrder}</th>
              <th className="px-4 py-3">{labels.fields.branchesCount}</th>
              <th className="px-4 py-3">{labels.fields.gradesCount}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {stages.map((stage) => (
              <tr key={stage.id}>
                <td className="px-4 py-3 font-medium text-ink">{stage.code}</td>
                <td className="px-4 py-3">{stage.nameEn}</td>
                <td className="px-4 py-3">{stage.nameAr}</td>
                <td className="px-4 py-3">{stage.displayOrder}</td>
                <td className="px-4 py-3">{stage.branchCount}</td>
                <td className="px-4 py-3">{stage.gradeCount}</td>
                <td className="px-4 py-3">
                  {stage.isActive ? labels.messages.active : labels.messages.inactive}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/${locale}/admin/educational-stages?edit=${stage.id}`}
                    className="text-brand"
                  >
                    {labels.actions.edit}
                  </Link>
                </td>
              </tr>
            ))}
            {stages.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-ink/50">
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
