import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { getAdmissionSettings } from '@/lib/admissions/settings';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function AdmissionSettingsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'admission.settings.manage')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const { settings, categories } = await getAdmissionSettings(context);
  const csrfToken = await getServerCsrfToken();
  const settingsFields: AcademicFormField[] = [
    {
      name: 'applicationPrefix',
      label: labels.fields.applicationPrefix,
      type: 'text',
      required: true,
    },
    { name: 'studentPrefix', label: labels.fields.studentPrefix, type: 'text', required: true },
    { name: 'guardianPrefix', label: labels.fields.guardianPrefix, type: 'text', required: true },
    {
      name: 'requireDocumentsForApproval',
      label: labels.fields.requireDocuments,
      type: 'checkbox',
    },
    {
      name: 'duplicateNameDobWarning',
      label: labels.fields.duplicateWarningEnabled,
      type: 'checkbox',
    },
  ];
  const categoryCreateFields: AcademicFormField[] = [
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    { name: 'isRequired', label: labels.fields.required, type: 'checkbox' },
    { name: 'isActive', label: labels.fields.active, type: 'checkbox' },
    { name: 'displayOrder', label: labels.fields.displayOrder, type: 'number' },
  ];
  const categoryEditFields: AcademicFormField[] = [
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    { name: 'isRequired', label: labels.fields.required, type: 'checkbox' },
    { name: 'isActive', label: labels.fields.active, type: 'checkbox' },
    { name: 'displayOrder', label: labels.fields.displayOrder, type: 'number' },
  ];
  const formLabels = {
    save: labels.actions.save,
    saved: labels.messages.saved,
    actionFailed: labels.messages.actionFailed,
    select: labels.fields.status,
    none: labels.fields.allStatuses,
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.settingsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.settingsSubtitle}</p>
      </header>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-ink">{labels.settingsTitle}</h3>
        <AcademicForm
          endpoint="/api/v1/admin/admission-settings"
          method="PATCH"
          csrfToken={csrfToken}
          fields={settingsFields}
          initial={settings}
          labels={formLabels}
          submitLabel={labels.actions.save}
        />
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-ink">{labels.fields.documentCategory}</h3>
        <div className="space-y-3">
          {categories.map((category) => (
            <details key={category.id} className="rounded-xl border border-ink/10 bg-card p-4">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-ink">{category.nameEn}</span>
                <span className="text-ink/50">{category.nameAr}</span>
                {category.isRequired ? (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">
                    {labels.fields.required}
                  </span>
                ) : null}
                {!category.isActive ? (
                  <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-900">
                    {labels.statuses.INACTIVE}
                  </span>
                ) : null}
              </summary>
              <div className="mt-4">
                <AcademicForm
                  endpoint={`/api/v1/admin/admission-document-categories/${category.id}`}
                  method="PATCH"
                  csrfToken={csrfToken}
                  fields={categoryEditFields}
                  initial={category}
                  labels={formLabels}
                  submitLabel={labels.actions.save}
                />
              </div>
            </details>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-ink">{labels.actions.create}</h3>
        <AcademicForm
          endpoint="/api/v1/admin/admission-document-categories"
          method="POST"
          csrfToken={csrfToken}
          fields={categoryCreateFields}
          labels={formLabels}
          submitLabel={labels.actions.create}
        />
      </section>
    </div>
  );
}
