import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { ExamMarksForm } from '@/components/exams/exam-marks-form';
import { ExamWorkflowButtons } from '@/components/exams/exam-workflow-buttons';
import { getExam, getExamResults, listSubjects } from '@/lib/exams/service';
import { hasPermission } from '@/lib/security/authorization';
import { SecurityError } from '@/lib/security/errors';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

function centi(value: number | null): string {
  if (value === null) return '—';
  return `${Math.trunc(value / 100)}.${String(Math.abs(value % 100)).padStart(2, '0')}`;
}

export default async function ExamDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.exams;
  if (!hasPermission(context, 'exam.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  let exam;
  try {
    exam = await getExam(context, id);
  } catch (error) {
    if (error instanceof SecurityError && error.status === 404) notFound();
    throw error;
  }
  const canManage = hasPermission(context, 'exam.manage') && exam.status === 'DRAFT';
  const canPublish = hasPermission(context, 'exam.publish');
  const canCorrect = hasPermission(context, 'exam.correction');
  const canReport = hasPermission(context, 'exam.report.view');
  const [subjects, results] = await Promise.all([
    canManage ? listSubjects(context) : Promise.resolve([]),
    canReport ? getExamResults(context, id) : Promise.resolve(null),
  ]);
  const csrfToken = await getServerCsrfToken();
  const addSubjectFields: AcademicFormField[] = [
    {
      name: 'subjectId',
      label: labels.fields.subject,
      type: 'select',
      required: true,
      options: subjects
        .filter((subject) => subject.isActive)
        .map((subject) => ({ value: subject.id, label: `${subject.code} · ${subject.nameEn}` })),
    },
    { name: 'maxMark', label: labels.fields.maxMark, type: 'text', required: true },
    { name: 'passMark', label: labels.fields.passMark, type: 'text', nullable: true },
    { name: 'displayOrder', label: labels.fields.displayOrder, type: 'number' },
  ];
  const statusLabel = labels.statuses[exam.status as keyof typeof labels.statuses] ?? exam.status;
  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {labels.detailTitle}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-ink">
            {exam.nameEn} · {exam.nameAr}
          </h2>
          <p className="mt-1 text-sm text-ink/60">
            {exam.code} · {exam.gradeNameEn} · {exam.sectionNameEn} · {exam.academicYearName}
          </p>
          <p className="mt-1 text-sm text-ink/60">
            {labels.fields.assessmentType}: {exam.assessmentType} · {labels.fields.examDate}:{' '}
            {exam.examDate.toISOString().slice(0, 10)} · {labels.fields.status}: {statusLabel}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Link href={`/${locale}/admin/exams`} className="text-sm text-brand">
            ← {labels.listTitle}
          </Link>
          {canPublish || canCorrect ? (
            <ExamWorkflowButtons
              examId={exam.id}
              status={exam.status}
              csrfToken={csrfToken}
              labels={labels}
            />
          ) : null}
        </div>
      </header>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold text-ink">{labels.fields.subjectCount}</h3>
        {canManage ? (
          <AcademicForm
            endpoint={`/api/v1/admin/exams/${exam.id}/subjects`}
            method="POST"
            csrfToken={csrfToken}
            fields={addSubjectFields}
            labels={{
              save: labels.actions.save,
              saved: labels.actions.saved,
              actionFailed: labels.actions.actionFailed,
              select: labels.actions.select,
              none: labels.actions.none,
            }}
            submitLabel={labels.actions.addSubject}
            onDoneHref={`/${locale}/admin/exams/${exam.id}`}
          />
        ) : null}
        <div className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-4 py-3">{labels.fields.code}</th>
                <th className="px-4 py-3">{labels.fields.nameEn}</th>
                <th className="px-4 py-3">{labels.fields.maxMark}</th>
                <th className="px-4 py-3">{labels.fields.passMark}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {exam.subjects.map((subject) => (
                <tr key={subject.id}>
                  <td className="px-4 py-3 font-medium text-ink">{subject.code}</td>
                  <td className="px-4 py-3">{subject.nameEn}</td>
                  <td className="px-4 py-3">{centi(subject.maxMarkCenti)}</td>
                  <td className="px-4 py-3">{centi(subject.passMarkCenti)}</td>
                </tr>
              ))}
              {exam.subjects.length === 0 ? (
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
        <h3 className="text-lg font-semibold text-ink">{labels.fields.students}</h3>
        <ExamMarksForm
          examId={exam.id}
          status={exam.status}
          subjects={exam.subjects}
          students={exam.students}
          marks={exam.marks}
          csrfToken={csrfToken}
          labels={labels}
        />
      </section>

      {results ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-ink">{labels.title}</h3>
            <a
              href={`/api/v1/admin/exams/${exam.id}/results/export`}
              className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm font-medium text-ink/75"
            >
              {labels.actions.exportCsv}
            </a>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
                <tr>
                  <th className="px-3 py-3">{labels.fields.student}</th>
                  {exam.subjects.map((subject) => (
                    <th key={subject.id} className="px-3 py-3">
                      {subject.code}
                    </th>
                  ))}
                  <th className="px-3 py-3">{labels.fields.overall}</th>
                  <th className="px-3 py-3">{labels.fields.missingSubjects}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {results.results.map((student) => (
                  <tr key={student.studentId}>
                    <td className="px-3 py-2">
                      <span className="font-medium text-ink">{student.nameEn}</span>
                      <span className="block text-xs text-ink/50">{student.studentNumber}</span>
                    </td>
                    {student.subjects.map((subject) => (
                      <td key={subject.examSubjectId} className="px-3 py-2">
                        {subject.isAbsent
                          ? labels.fields.absent
                          : subject.isMissing
                            ? labels.fields.missing
                            : `${centi(subject.scoreCenti)} / ${centi(subject.maxMarkCenti)}`}
                        {subject.gradeLabelEn ? (
                          <span className="block text-xs text-ink/50">{subject.gradeLabelEn}</span>
                        ) : null}
                      </td>
                    ))}
                    <td className="px-3 py-2">
                      {centi(student.totalScoreCenti)} / {centi(student.totalMaxCenti)}
                      <span className="block text-xs text-ink/50">
                        {student.percentageBasisPoints === null
                          ? '—'
                          : `${(student.percentageBasisPoints / 100).toFixed(2)}%`}
                        {student.gradeLabelEn ? ` · ${student.gradeLabelEn}` : ''}
                      </span>
                    </td>
                    <td className="px-3 py-2">{student.missingSubjectCount}</td>
                  </tr>
                ))}
                {results.results.length === 0 ? (
                  <tr>
                    <td
                      colSpan={exam.subjects.length + 3}
                      className="px-4 py-6 text-center text-ink/50"
                    >
                      {labels.messages.noStudents}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">{labels.fields.history}</h3>
        <div className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-4 py-3">{labels.fields.fromStatus}</th>
                <th className="px-4 py-3">{labels.fields.toStatus}</th>
                <th className="px-4 py-3">{labels.fields.reason}</th>
                <th className="px-4 py-3">{labels.fields.actor}</th>
                <th className="px-4 py-3">{labels.fields.createdAt}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {exam.statusHistory.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-3">{entry.fromStatus ?? '—'}</td>
                  <td className="px-4 py-3">{entry.toStatus}</td>
                  <td className="px-4 py-3">{entry.reason ?? '—'}</td>
                  <td className="px-4 py-3">{entry.actorId}</td>
                  <td className="px-4 py-3">{entry.createdAt.toISOString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
