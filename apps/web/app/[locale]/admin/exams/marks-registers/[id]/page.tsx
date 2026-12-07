import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { ExamRegisterEntry } from '@/components/exams/exam-register-entry';
import { getMarkRegister } from '@/lib/exams/workflow';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function MarkRegisterDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const register = await getMarkRegister(context, id);
  const csrfToken = await getServerCsrfToken();
  const editable =
    (register.status === 'DRAFT' || register.status === 'RETURNED') &&
    (hasPermission(context, 'exam.mark.create') || hasPermission(context, 'exam.mark.update'));
  const canSubmit =
    (register.status === 'DRAFT' || register.status === 'RETURNED') &&
    hasPermission(context, 'exam.mark.submit');
  const canReview = register.status === 'SUBMITTED' && hasPermission(context, 'exam.mark.review');
  const canApprove = register.status === 'SUBMITTED' && hasPermission(context, 'exam.mark.approve');
  const canLock = register.status === 'APPROVED' && hasPermission(context, 'exam.mark.approve');
  const canReopen =
    (register.status === 'APPROVED' || register.status === 'LOCKED') &&
    hasPermission(context, 'exam.mark.reopen');
  const actionFields: AcademicFormField[] = [
    {
      name: 'action',
      label: ui.fields.status,
      type: 'select',
      required: true,
      options: [
        ...(canReview ? [{ value: 'RETURN', label: ui.actions.return }] : []),
        ...(canReopen ? [{ value: 'REOPEN', label: ui.actions.reopen }] : []),
      ],
    },
    { name: 'reason', label: ui.fields.reason, type: 'textarea', required: true },
    {
      name: 'version',
      label: ui.fields.version,
      type: 'number',
      initial: register.version,
      required: true,
      min: 1,
    },
  ];
  const formLabels = {
    save: ui.actions.save,
    saved: ui.actions.saved,
    actionFailed: ui.actions.actionFailed,
    select: ui.actions.select,
    none: ui.actions.none,
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.marksEntryTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">
          {register.examCode} · {register.subjectNameEn} · {register.sectionNameEn}
        </p>
        <p className="mt-2 text-sm text-ink/60">
          {ui.fields.registerStatus}:{' '}
          {(ui.statuses as Record<string, string>)[register.status] ?? register.status} ·{' '}
          {ui.fields.entered}: {register.enteredCount}/{register.expectedCount}
        </p>
      </header>

      <ExamRegisterEntry
        examId={register.examId}
        examSubjectId={register.examSubjectId}
        marks={register.marks}
        csrfToken={csrfToken}
        labels={ui}
        readOnly={!editable}
      />

      <section className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{ui.marksReviewTitle}</h3>
        <div className="flex flex-wrap gap-3">
          {canSubmit ? (
            <AcademicActionButton
              endpoint={`/api/v1/admin/exams/marks-registers/${register.id}/action`}
              csrfToken={csrfToken}
              label={ui.actions.submit}
              body={{ action: 'SUBMIT', version: register.version }}
            />
          ) : null}
          {canApprove ? (
            <AcademicActionButton
              endpoint={`/api/v1/admin/exams/marks-registers/${register.id}/action`}
              csrfToken={csrfToken}
              label={ui.actions.approve}
              body={{ action: 'APPROVE', version: register.version }}
            />
          ) : null}
          {canLock ? (
            <AcademicActionButton
              endpoint={`/api/v1/admin/exams/marks-registers/${register.id}/action`}
              csrfToken={csrfToken}
              label={ui.actions.lock}
              body={{ action: 'LOCK', version: register.version }}
            />
          ) : null}
        </div>
        {canReview || canReopen ? (
          <AcademicForm
            endpoint={`/api/v1/admin/exams/marks-registers/${register.id}/action`}
            fields={actionFields}
            csrfToken={csrfToken}
            labels={formLabels}
          />
        ) : null}
      </section>
    </div>
  );
}
