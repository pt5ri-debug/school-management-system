import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getStudentResultHistory } from '@/lib/exams/results';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function StudentAcademicResultsPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.result.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const batches = await getStudentResultHistory(context, id);
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.resultsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.resultsSubtitle}</p>
      </header>
      {batches.length === 0 ? (
        <p className="rounded-2xl border border-ink/10 bg-card p-6 text-sm text-ink/55">
          {ui.messages.noPublishedResults}
        </p>
      ) : (
        batches.map((batch) => (
          <section
            key={batch.id}
            className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-ink">{batch.code}</h3>
                <p className="text-sm text-ink/60">{batch.nameEn}</p>
              </div>
              <span className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink/65">
                {(ui.statuses as Record<string, string>)[batch.status] ?? batch.status}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
                  <tr>
                    <th className="px-3 py-2 text-start">{ui.fields.subject}</th>
                    <th className="px-3 py-2 text-start">{ui.fields.score}</th>
                    <th className="px-3 py-2 text-start">{ui.fields.percentage}</th>
                    <th className="px-3 py-2 text-start">{ui.fields.grade}</th>
                    <th className="px-3 py-2 text-start">{ui.fields.missing}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {batch.students.flatMap((student) =>
                    student.subjects.map((subject) => (
                      <tr key={`${student.studentId}:${subject.subjectId}`}>
                        <td className="px-3 py-2">{subject.subjectCode}</td>
                        <td className="px-3 py-2">
                          {(subject.totalScoreCenti / 100).toFixed(2)} /{' '}
                          {(subject.totalMaxCenti / 100).toFixed(2)}
                        </td>
                        <td className="px-3 py-2">
                          {subject.weightedPercentageBasisPoints === null
                            ? '—'
                            : `${(subject.weightedPercentageBasisPoints / 100).toFixed(2)}%`}
                        </td>
                        <td className="px-3 py-2">{subject.gradeLabelEn ?? '—'}</td>
                        <td className="px-3 py-2">{subject.missingComponentCount}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
