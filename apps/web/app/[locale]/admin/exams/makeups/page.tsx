import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listExams } from '@/lib/exams/service';
import { listMakeupCandidates, listMakeups } from '@/lib/exams/workflow';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function MakeupExamsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.makeup.manage')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const [makeups, candidates, exams] = await Promise.all([
    listMakeups(context),
    listMakeupCandidates(context),
    listExams(context),
  ]);
  const csrfToken = await getServerCsrfToken();
  const formLabels = {
    save: ui.actions.save,
    saved: ui.actions.saved,
    actionFailed: ui.actions.actionFailed,
    select: ui.actions.select,
    none: ui.actions.none,
  };
  const requestFields: AcademicFormField[] = [
    {
      name: 'markId',
      label: ui.fields.student,
      type: 'select',
      required: true,
      options: candidates.map((candidate) => ({
        value: candidate.markId,
        label: `${candidate.studentNumber} · ${candidate.nameEn} · ${candidate.subjectCode} · ${candidate.examCode}`,
      })),
    },
    { name: 'reason', label: ui.fields.reason, type: 'textarea', required: true },
  ];
  const makeupExams = exams.filter((exam) => exam.assessmentType.toLowerCase().includes('makeup'));
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.makeupsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.makeupsSubtitle}</p>
      </header>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">{ui.actions.requestMakeup}</h3>
        <AcademicForm
          endpoint="/api/v1/admin/exams/makeups"
          fields={requestFields}
          csrfToken={csrfToken}
          labels={formLabels}
        />
      </section>
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{ui.fields.student}</th>
              <th className="px-4 py-3 text-start">{ui.fields.subject}</th>
              <th className="px-4 py-3 text-start">{ui.fields.exam}</th>
              <th className="px-4 py-3 text-start">{ui.fields.makeupStatus}</th>
              <th className="px-4 py-3 text-start">{ui.actions.select}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {makeups.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/55" colSpan={5}>
                  {ui.messages.noMakeups}
                </td>
              </tr>
            ) : (
              makeups.map((makeup) => (
                <tr key={makeup.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium">{makeup.nameEn}</div>
                    <div className="text-xs text-ink/55">{makeup.studentNumber}</div>
                  </td>
                  <td className="px-4 py-3">{makeup.subjectNameEn}</td>
                  <td className="px-4 py-3">{makeup.examCode}</td>
                  <td className="px-4 py-3">
                    {(ui.statuses as Record<string, string>)[makeup.status] ?? makeup.status}
                    {makeup.includeInResult ? (
                      <div className="text-xs text-emerald-700">✓</div>
                    ) : null}
                  </td>
                  <td className="space-y-2 px-4 py-3">
                    {makeup.status === 'REQUESTED' ? (
                      <>
                        <AcademicActionButton
                          endpoint={`/api/v1/admin/exams/makeups/${makeup.id}/action`}
                          csrfToken={csrfToken}
                          label={ui.actions.approveMakeup}
                          body={{ action: 'APPROVE' }}
                        />
                        <AcademicForm
                          endpoint={`/api/v1/admin/exams/makeups/${makeup.id}/action`}
                          fields={[
                            {
                              name: 'action',
                              label: ui.fields.status,
                              type: 'select',
                              required: true,
                              options: [{ value: 'CANCEL', label: ui.actions.cancelPeriod }],
                            },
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
                      </>
                    ) : null}
                    {makeup.status === 'APPROVED' ? (
                      <AcademicForm
                        endpoint={`/api/v1/admin/exams/makeups/${makeup.id}/action`}
                        fields={[
                          {
                            name: 'action',
                            label: ui.fields.status,
                            type: 'select',
                            required: true,
                            options: [{ value: 'SCHEDULE', label: ui.actions.scheduleMakeup }],
                          },
                          {
                            name: 'makeupExamId',
                            label: ui.fields.exam,
                            type: 'select',
                            required: true,
                            options: makeupExams.map((exam) => ({
                              value: exam.id,
                              label: exam.code,
                            })),
                          },
                          { name: 'reason', label: ui.fields.reason, type: 'textarea' },
                        ]}
                        csrfToken={csrfToken}
                        labels={formLabels}
                      />
                    ) : null}
                    {makeup.status === 'SCHEDULED' ? (
                      <AcademicForm
                        endpoint={`/api/v1/admin/exams/makeups/${makeup.id}/action`}
                        fields={[
                          {
                            name: 'action',
                            label: ui.fields.status,
                            type: 'select',
                            required: true,
                            options: [{ value: 'COMPLETE', label: ui.actions.completeMakeup }],
                          },
                          {
                            name: 'makeupMarkId',
                            label: ui.fields.score,
                            type: 'text',
                            required: true,
                          },
                          {
                            name: 'includeInResult',
                            label: ui.fields.includeInResult,
                            type: 'checkbox',
                          },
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
