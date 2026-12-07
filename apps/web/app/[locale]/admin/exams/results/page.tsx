import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listAcademicTerms, listAcademicYears, listSections } from '@/lib/academic/service';
import { listExamPeriods } from '@/lib/exams/management';
import { listResultBatches } from '@/lib/exams/results';
import { listGradingScales } from '@/lib/exams/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function ExamResultsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.result.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const canCalculate = hasPermission(context, 'exam.result.calculate');
  const canApprove = hasPermission(context, 'exam.result.approve');
  const canPublish = hasPermission(context, 'exam.result.publish');
  const canLock = hasPermission(context, 'exam.result.publish');
  const canRevoke = hasPermission(context, 'exam.result.revoke');
  const canReadAcademic =
    hasPermission(context, 'academic.section.view') &&
    hasPermission(context, 'academic.year.view') &&
    hasPermission(context, 'academic.term.view');
  const [batches, sectionsPage, years, termsPage, periods, scales] = await Promise.all([
    listResultBatches(context),
    canCalculate && canReadAcademic ? listSections(context) : Promise.resolve({ items: [] }),
    canCalculate && canReadAcademic ? listAcademicYears(context) : Promise.resolve([]),
    canCalculate && canReadAcademic ? listAcademicTerms(context) : Promise.resolve({ items: [] }),
    listExamPeriods(context),
    canCalculate ? listGradingScales(context) : Promise.resolve([]),
  ]);
  const csrfToken = await getServerCsrfToken();
  const formLabels = {
    save: ui.actions.save,
    saved: ui.actions.saved,
    actionFailed: ui.actions.actionFailed,
    select: ui.actions.select,
    none: ui.actions.none,
  };
  const fields: AcademicFormField[] = [
    {
      name: 'sectionId',
      label: ui.fields.section,
      type: 'select',
      required: true,
      options: sectionsPage.items.map((section) => ({
        value: section.id,
        label: `${section.branchNameEn} · ${section.gradeNameEn} · ${section.nameEn}`,
      })),
    },
    {
      name: 'academicYearId',
      label: ui.fields.academicYear,
      type: 'select',
      required: true,
      options: years.map((year) => ({ value: year.id, label: year.name })),
    },
    {
      name: 'termId',
      label: ui.fields.term,
      type: 'select',
      nullable: true,
      options: termsPage.items.map((term) => ({
        value: term.id,
        label: `${term.academicYearName} · ${term.nameEn}`,
      })),
    },
    {
      name: 'examPeriodId',
      label: ui.fields.period,
      type: 'select',
      nullable: true,
      options: periods.map((period) => ({ value: period.id, label: period.code })),
    },
    {
      name: 'gradingScaleId',
      label: ui.fields.gradingScale,
      type: 'select',
      nullable: true,
      options: scales.map((scale) => ({
        value: scale.id,
        label: `${scale.code} · ${scale.nameEn}`,
      })),
    },
    { name: 'code', label: ui.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: ui.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: ui.fields.nameAr, type: 'text', required: true },
    {
      name: 'subjectWeighting',
      label: ui.fields.weight,
      type: 'select',
      options: [
        { value: 'EQUAL', label: 'EQUAL' },
        { value: 'SCORE', label: 'SCORE' },
      ],
    },
    {
      name: 'supersedesBatchId',
      label: ui.fields.batch,
      type: 'select',
      nullable: true,
      options: batches
        .filter((batch) => ['APPROVED', 'PUBLISHED', 'LOCKED'].includes(batch.status))
        .map((batch) => ({ value: batch.id, label: `${batch.code} · ${batch.nameEn}` })),
    },
    { name: 'reason', label: ui.fields.reason, type: 'textarea' },
  ];
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.resultsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.resultsSubtitle}</p>
      </header>
      {canCalculate ? (
        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-ink">{ui.actions.calculateResults}</h3>
          <AcademicForm
            endpoint="/api/v1/admin/exams/results"
            fields={fields}
            csrfToken={csrfToken}
            labels={formLabels}
          />
        </section>
      ) : null}
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{ui.fields.code}</th>
              <th className="px-4 py-3 text-start">{ui.fields.student}</th>
              <th className="px-4 py-3 text-start">{ui.fields.percentage}</th>
              <th className="px-4 py-3 text-start">{ui.fields.grade}</th>
              <th className="px-4 py-3 text-start">{ui.fields.status}</th>
              <th className="px-4 py-3 text-start">{ui.actions.select}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {batches.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/55" colSpan={6}>
                  {ui.messages.noBatches}
                </td>
              </tr>
            ) : (
              batches.map((batch) => (
                <tr key={batch.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium">{batch.code}</div>
                    <div className="text-xs text-ink/55">{batch.nameEn}</div>
                  </td>
                  <td className="px-4 py-3">{batch.students.length}</td>
                  <td className="px-4 py-3">
                    {batch.students
                      .map((student) =>
                        student.percentageBasisPoints === null
                          ? '—'
                          : `${(student.percentageBasisPoints / 100).toFixed(2)}%`,
                      )
                      .join(' · ')}
                  </td>
                  <td className="px-4 py-3">
                    {batch.students.map((student) => student.gradeLabelEn ?? '—').join(' · ')}
                  </td>
                  <td className="px-4 py-3">
                    {(ui.statuses as Record<string, string>)[batch.status] ?? batch.status}
                  </td>
                  <td className="space-y-2 px-4 py-3">
                    <Link
                      href={`/api/v1/admin/exams/results/${batch.id}/export`}
                      className="block text-xs text-brand underline"
                    >
                      {ui.actions.export}
                    </Link>
                    {canApprove && batch.status === 'CALCULATED' ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/exams/results/${batch.id}/action`}
                        csrfToken={csrfToken}
                        label={ui.actions.approveResults}
                        body={{ action: 'APPROVE', version: batch.version }}
                      />
                    ) : null}
                    {canPublish && batch.status === 'APPROVED' ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/exams/results/${batch.id}/action`}
                        csrfToken={csrfToken}
                        label={ui.actions.publishResults}
                        body={{ action: 'PUBLISH', version: batch.version }}
                      />
                    ) : null}
                    {canLock && batch.status === 'PUBLISHED' ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/exams/results/${batch.id}/action`}
                        csrfToken={csrfToken}
                        label={ui.actions.lockResults}
                        body={{ action: 'LOCK', version: batch.version }}
                      />
                    ) : null}
                    {canRevoke && ['CALCULATED', 'APPROVED', 'PUBLISHED'].includes(batch.status) ? (
                      <details>
                        <summary className="cursor-pointer text-xs text-brand">
                          {ui.actions.revokeResults}
                        </summary>
                        <div className="mt-2 min-w-64">
                          <AcademicForm
                            endpoint={`/api/v1/admin/exams/results/${batch.id}/action`}
                            fields={[
                              {
                                name: 'action',
                                label: ui.fields.status,
                                type: 'select',
                                required: true,
                                options: [{ value: 'REVOKE', label: ui.actions.revokeResults }],
                              },
                              {
                                name: 'reason',
                                label: ui.fields.reason,
                                type: 'textarea',
                                required: true,
                              },
                              {
                                name: 'version',
                                label: ui.fields.version,
                                type: 'number',
                                initial: batch.version,
                                required: true,
                                min: 1,
                              },
                            ]}
                            csrfToken={csrfToken}
                            labels={formLabels}
                          />
                        </div>
                      </details>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
