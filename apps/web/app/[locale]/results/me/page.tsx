import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listLinkedStudents } from '@/lib/attendance/visibility';
import { getMyStudentResults } from '@/lib/exams/results';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function MyResultsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  const students = await listLinkedStudents(context);
  const query = await searchParams;
  const studentId = first(query.studentId);
  const batches = studentId ? await getMyStudentResults(context, studentId) : [];
  const selected = students.find((student) => student.studentId === studentId);
  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">{ui.parentTitle}</h1>
        <p className="mt-1 text-sm text-ink/65">{ui.parentSubtitle}</p>
      </header>
      {students.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-ink/10 bg-card p-6 text-sm text-ink/55">
          {ui.messages.noPublishedResults}
        </p>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {students.map((student) => (
            <Link
              key={student.studentId}
              href={`/${locale}/results/me?studentId=${student.studentId}`}
              className="rounded-2xl border border-ink/10 bg-card p-5 transition hover:border-brand/30"
            >
              <h2 className="font-semibold text-ink">
                {locale === 'ar' ? student.nameAr || student.nameEn : student.nameEn}
              </h2>
              <p className="mt-1 text-xs text-ink/55">{student.studentNumber}</p>
            </Link>
          ))}
        </div>
      )}
      {selected ? (
        <div className="mt-8 space-y-4">
          <h2 className="text-lg font-semibold text-ink">
            {locale === 'ar' ? selected.nameAr || selected.nameEn : selected.nameEn}
          </h2>
          {batches.length === 0 ? (
            <p className="rounded-2xl border border-ink/10 bg-card p-6 text-sm text-ink/55">
              {ui.messages.noPublishedResults}
            </p>
          ) : (
            batches.map((batch) => (
              <section key={batch.id} className="rounded-2xl border border-ink/10 bg-card p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-ink">{batch.code}</h3>
                    <p className="text-sm text-ink/60">{batch.nameEn}</p>
                  </div>
                  <span className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink/65">
                    {(ui.statuses as Record<string, string>)[batch.status] ?? batch.status}
                  </span>
                </div>
                {batch.students.map((student) => (
                  <div key={student.studentId} className="mt-4">
                    <dl className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-ink/45">
                          {ui.fields.percentage}
                        </dt>
                        <dd className="mt-1 text-lg font-semibold">
                          {student.percentageBasisPoints === null
                            ? '—'
                            : `${(student.percentageBasisPoints / 100).toFixed(2)}%`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-ink/45">
                          {ui.fields.grade}
                        </dt>
                        <dd className="mt-1 text-lg font-semibold">
                          {locale === 'ar' ? student.gradeLabelAr : student.gradeLabelEn}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-ink/45">
                          {ui.fields.passStatus}
                        </dt>
                        <dd className="mt-1 text-lg font-semibold">
                          {student.isPass === null
                            ? ui.statuses.UNDETERMINED
                            : student.isPass
                              ? ui.statuses.PASS
                              : ui.statuses.FAIL}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
                          <tr>
                            <th className="px-3 py-2 text-start">{ui.fields.subject}</th>
                            <th className="px-3 py-2 text-start">{ui.fields.percentage}</th>
                            <th className="px-3 py-2 text-start">{ui.fields.grade}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ink/5">
                          {student.subjects.map((subject) => (
                            <tr key={subject.subjectId}>
                              <td className="px-3 py-2">
                                {locale === 'ar' ? subject.subjectNameAr : subject.subjectNameEn}
                              </td>
                              <td className="px-3 py-2">
                                {subject.weightedPercentageBasisPoints === null
                                  ? '—'
                                  : `${(subject.weightedPercentageBasisPoints / 100).toFixed(2)}%`}
                              </td>
                              <td className="px-3 py-2">
                                {locale === 'ar' ? subject.gradeLabelAr : subject.gradeLabelEn}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </section>
            ))
          )}
        </div>
      ) : null}
    </section>
  );
}
