import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listGradingScales, listSubjects } from '@/lib/exams/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function ExamSettingsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.exams;
  if (!hasPermission(context, 'exam.settings.manage')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const [subjects, scales] = await Promise.all([listSubjects(context), listGradingScales(context)]);
  const csrfToken = await getServerCsrfToken();
  const formLabels = {
    save: labels.actions.save,
    saved: labels.actions.saved,
    actionFailed: labels.actions.actionFailed,
    select: labels.actions.select,
    none: labels.actions.none,
  };
  const subjectFields: AcademicFormField[] = [
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
  ];
  const scaleFields = subjectFields;
  const bandFields: AcademicFormField[] = [
    {
      name: 'gradingScaleId',
      label: labels.fields.scale,
      type: 'select',
      required: true,
      options: scales.map((scale) => ({
        value: scale.id,
        label: `${scale.code} · ${scale.nameEn}`,
      })),
    },
    { name: 'labelEn', label: labels.fields.labelEn, type: 'text', required: true },
    { name: 'labelAr', label: labels.fields.labelAr, type: 'text', required: true },
    {
      name: 'minBasisPoints',
      label: labels.fields.minPercentage,
      type: 'number',
      required: true,
      min: 0,
      max: 10000,
      hint: '0–10000 (basis points)',
    },
    {
      name: 'maxBasisPoints',
      label: labels.fields.maxPercentage,
      type: 'number',
      required: true,
      min: 0,
      max: 10000,
      hint: '0–10000 (basis points)',
    },
    { name: 'displayOrder', label: labels.fields.displayOrder, type: 'number' },
  ];
  return (
    <div className="space-y-10">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.settingsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.settingsSubtitle}</p>
      </header>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold text-ink">{labels.fields.subject}</h3>
        <AcademicForm
          endpoint="/api/v1/admin/exams/settings/subjects"
          method="POST"
          csrfToken={csrfToken}
          fields={subjectFields}
          labels={formLabels}
          submitLabel={labels.actions.createSubject}
          onDoneHref={`/${locale}/admin/exams/settings`}
        />
        <div className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-4 py-3">{labels.fields.code}</th>
                <th className="px-4 py-3">{labels.fields.nameEn}</th>
                <th className="px-4 py-3">{labels.fields.nameAr}</th>
                <th className="px-4 py-3">{labels.fields.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {subjects.map((subject) => (
                <tr key={subject.id}>
                  <td className="px-4 py-3 font-medium text-ink">{subject.code}</td>
                  <td className="px-4 py-3">{subject.nameEn}</td>
                  <td className="px-4 py-3">{subject.nameAr}</td>
                  <td className="px-4 py-3">
                    <AcademicActionButton
                      endpoint={`/api/v1/admin/exams/settings/subjects/${subject.id}`}
                      method="PATCH"
                      body={{ isActive: !subject.isActive }}
                      csrfToken={csrfToken}
                      label={subject.isActive ? labels.actions.deactivate : labels.actions.activate}
                    />
                  </td>
                </tr>
              ))}
              {subjects.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-ink/50">
                    {labels.messages.noSubjects}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold text-ink">{labels.fields.scale}</h3>
        <AcademicForm
          endpoint="/api/v1/admin/exams/settings/grading-scales"
          method="POST"
          csrfToken={csrfToken}
          fields={scaleFields}
          labels={formLabels}
          submitLabel={labels.actions.createScale}
          onDoneHref={`/${locale}/admin/exams/settings`}
        />
        <div className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-4 py-3">{labels.fields.code}</th>
                <th className="px-4 py-3">{labels.fields.nameEn}</th>
                <th className="px-4 py-3">{labels.fields.bands}</th>
                <th className="px-4 py-3">{labels.fields.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {scales.map((scale) => (
                <tr key={scale.id}>
                  <td className="px-4 py-3 font-medium text-ink">{scale.code}</td>
                  <td className="px-4 py-3">{scale.nameEn}</td>
                  <td className="px-4 py-3">
                    {scale.bands.length === 0 ? (
                      <span className="text-ink/50">{labels.messages.noBands}</span>
                    ) : (
                      <ul className="space-y-1">
                        {scale.bands.map((band) => (
                          <li key={band.id}>
                            {band.labelEn} · {(band.minBasisPoints / 100).toFixed(2)}%–
                            {(band.maxBasisPoints / 100).toFixed(2)}%
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <AcademicActionButton
                      endpoint={`/api/v1/admin/exams/settings/grading-scales/${scale.id}`}
                      method="PATCH"
                      body={{ isActive: !scale.isActive }}
                      csrfToken={csrfToken}
                      label={scale.isActive ? labels.actions.deactivate : labels.actions.activate}
                    />
                  </td>
                </tr>
              ))}
              {scales.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-ink/50">
                    {labels.messages.noScales}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <h4 className="text-base font-semibold text-ink">{labels.actions.addBand}</h4>
        <AcademicForm
          endpoint="/api/v1/admin/exams/settings/grading-bands"
          method="POST"
          csrfToken={csrfToken}
          fields={bandFields}
          labels={formLabels}
          submitLabel={labels.actions.addBand}
          onDoneHref={`/${locale}/admin/exams/settings`}
        />
        <p className="text-xs text-ink/50">
          Percentage inputs use basis points: 8500 = 85.00%. Bands must not overlap.
        </p>
      </section>
    </div>
  );
}
