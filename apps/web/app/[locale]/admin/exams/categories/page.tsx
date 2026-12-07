import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listAssessmentCategories } from '@/lib/exams/management';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function AssessmentCategoriesPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const canManage = hasPermission(context, 'exam.category.manage');
  const categories = await listAssessmentCategories(context);
  const csrfToken = await getServerCsrfToken();
  const fields: AcademicFormField[] = [
    { name: 'code', label: ui.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: ui.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: ui.fields.nameAr, type: 'text', required: true },
  ];
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.categoriesTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.categoriesSubtitle}</p>
      </header>
      {canManage ? (
        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-ink">{ui.actions.createCategory}</h3>
          <AcademicForm
            endpoint="/api/v1/admin/exams/settings/assessment-categories"
            fields={fields}
            csrfToken={csrfToken}
            labels={{
              save: ui.actions.save,
              saved: ui.actions.saved,
              actionFailed: ui.actions.actionFailed,
              select: ui.actions.select,
              none: ui.actions.none,
            }}
          />
        </section>
      ) : null}
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{ui.fields.code}</th>
              <th className="px-4 py-3 text-start">{ui.fields.nameEn}</th>
              <th className="px-4 py-3 text-start">{ui.fields.nameAr}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {categories.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/55" colSpan={3}>
                  {ui.messages.noCategories}
                </td>
              </tr>
            ) : (
              categories.map((category) => (
                <tr key={category.id}>
                  <td className="px-4 py-3 font-medium">{category.code}</td>
                  <td className="px-4 py-3">{category.nameEn}</td>
                  <td className="px-4 py-3">{category.nameAr}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
