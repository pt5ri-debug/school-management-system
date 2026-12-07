import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listAcademicTerms, listAcademicYears, listBranches } from '@/lib/academic/service';
import { listExamPeriods } from '@/lib/exams/management';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function ExamPeriodsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.exams;
  const ui = labels.management;
  if (!hasPermission(context, 'exam.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const canManage = hasPermission(context, 'exam.period.manage');
  const canPublish = hasPermission(context, 'exam.schedule.publish');
  const canReadAcademic =
    hasPermission(context, 'academic.branch.view') &&
    hasPermission(context, 'academic.year.view') &&
    hasPermission(context, 'academic.term.view');
  const [periods, branches, years, termsPage] = await Promise.all([
    listExamPeriods(context),
    canManage && canReadAcademic ? listBranches(context) : Promise.resolve([]),
    canManage && canReadAcademic ? listAcademicYears(context) : Promise.resolve([]),
    canManage && canReadAcademic ? listAcademicTerms(context) : Promise.resolve({ items: [] }),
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
      name: 'branchId',
      label: ui.fields.branch,
      type: 'select',
      required: true,
      options: branches.map((branch) => ({
        value: branch.id,
        label: `${branch.code} · ${branch.nameEn}`,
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
    { name: 'code', label: ui.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: ui.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: ui.fields.nameAr, type: 'text', required: true },
    { name: 'startsOn', label: ui.fields.from, type: 'date', required: true },
    { name: 'endsOn', label: ui.fields.to, type: 'date', required: true },
  ];
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.periodsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.periodsSubtitle}</p>
      </header>
      {canManage ? (
        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-ink">{ui.actions.createPeriod}</h3>
          <AcademicForm
            endpoint="/api/v1/admin/exams/periods"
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
              <th className="px-4 py-3 text-start">{ui.fields.branch}</th>
              <th className="px-4 py-3 text-start">{ui.fields.from}</th>
              <th className="px-4 py-3 text-start">{ui.fields.to}</th>
              <th className="px-4 py-3 text-start">{ui.fields.status}</th>
              <th className="px-4 py-3 text-start">{ui.actions.select}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {periods.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/55" colSpan={6}>
                  {ui.messages.noPeriods}
                </td>
              </tr>
            ) : (
              periods.map((period) => (
                <tr key={period.id}>
                  <td className="px-4 py-3 font-medium">{period.code}</td>
                  <td className="px-4 py-3">
                    {branches.find((branch) => branch.id === period.branchId)?.nameEn ??
                      period.branchId}
                  </td>
                  <td className="px-4 py-3">{period.startsOn.toISOString().slice(0, 10)}</td>
                  <td className="px-4 py-3">{period.endsOn.toISOString().slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    {(ui.statuses as Record<string, string>)[period.status] ?? period.status}
                  </td>
                  <td className="space-y-2 px-4 py-3">
                    {canPublish && period.status === 'DRAFT' ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/exams/periods/${period.id}/publish`}
                        csrfToken={csrfToken}
                        label={ui.actions.publishPeriod}
                      />
                    ) : null}
                    {canPublish && period.status !== 'CANCELLED' ? (
                      <details>
                        <summary className="cursor-pointer text-xs text-brand">
                          {ui.actions.cancelPeriod}
                        </summary>
                        <div className="mt-2">
                          <AcademicForm
                            endpoint={`/api/v1/admin/exams/periods/${period.id}/cancel`}
                            fields={[
                              {
                                name: 'reason',
                                label: ui.fields.reason,
                                type: 'textarea',
                                required: true,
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
