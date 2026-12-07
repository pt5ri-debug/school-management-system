import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getLinkedStudentAttendance, listLinkedStudents } from '@/lib/attendance/visibility';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function MyAttendancePage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.attendance;
  const statusLabel = (status: string) =>
    (labels.statuses as Record<string, string>)[status] ?? status;
  const categoryLabel = (category: string) =>
    (labels.categories as Record<string, string>)[category] ?? category;
  const students = await listLinkedStudents(context);
  const query = await searchParams;
  const studentId = first(query.studentId);
  const attendance = studentId
    ? await getLinkedStudentAttendance(
        context,
        studentId,
        first(query.from) || undefined,
        first(query.to) || undefined,
      )
    : null;
  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">{labels.parentTitle}</h1>
        <p className="mt-1 text-sm text-ink/65">{labels.parentSubtitle}</p>
        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {labels.fields.parentNote} {labels.messages.parentVisibility}
        </p>
        <Link
          href={`/${locale}/results/me`}
          className="mt-3 inline-block rounded-lg border border-ink/15 px-3 py-1.5 text-sm font-semibold text-ink/75"
        >
          {dictionary.admin.exams.management.parentTitle}
        </Link>
      </header>

      {students.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-ink/10 bg-card p-6 text-sm text-ink/55">
          {labels.fields.noData}
        </p>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {students.map((student) => (
            <Link
              key={student.studentId}
              href={`/${locale}/attendance/me?studentId=${student.studentId}`}
              className="rounded-2xl border border-ink/10 bg-card p-5 transition hover:border-brand/30"
            >
              <h2 className="font-semibold text-ink">
                {locale === 'ar' ? student.nameAr || student.nameEn : student.nameEn}
              </h2>
              <p className="mt-1 text-xs text-ink/55">
                {student.studentNumber} ·{' '}
                {locale === 'ar' ? student.branchNameAr : student.branchNameEn}
                {student.sectionNameEn
                  ? ` · ${locale === 'ar' ? student.sectionNameAr : student.sectionNameEn}`
                  : ''}
              </p>
            </Link>
          ))}
        </div>
      )}

      {attendance ? (
        <div className="mt-8 space-y-6">
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <h2 className="text-lg font-semibold text-ink">
              {locale === 'ar'
                ? attendance.student.nameAr || attendance.student.nameEn
                : attendance.student.nameEn}
            </h2>
            {attendance.summary ? (
              <dl className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  [labels.fields.expectedDays, attendance.summary.expectedDays],
                  [labels.fields.presentDays, attendance.summary.presentDays],
                  [labels.fields.lateDays, attendance.summary.lateDays],
                  [labels.fields.earlyLeaveDays, attendance.summary.earlyLeaveDays],
                  [labels.fields.excusedAbsenceDays, attendance.summary.excusedAbsenceDays],
                  [labels.fields.unexcusedAbsenceDays, attendance.summary.unexcusedAbsenceDays],
                  [labels.fields.unrecordedDays, attendance.summary.unrecordedDays],
                  [labels.fields.attendanceRate, attendance.summary.attendanceRate ?? '—'],
                ].map(([label, value]) => (
                  <div key={String(label)}>
                    <dt className="text-xs uppercase tracking-wide text-ink/45">{label}</dt>
                    <dd className="mt-1 text-lg font-semibold text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
            <table className="min-w-full text-sm">
              <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
                <tr>
                  <th className="px-4 py-3 text-start">{labels.fields.date}</th>
                  <th className="px-4 py-3 text-start">{labels.fields.status}</th>
                  <th className="px-4 py-3 text-start">{labels.fields.arrivalTime}</th>
                  <th className="px-4 py-3 text-start">{labels.fields.earlyDepartureTime}</th>
                  <th className="px-4 py-3 text-start">{labels.fields.remarks}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {attendance.records.map((record) => (
                  <tr key={record.id}>
                    <td className="px-4 py-3">{record.attendanceDate}</td>
                    <td className="px-4 py-3">{statusLabel(record.status)}</td>
                    <td className="px-4 py-3">{record.arrivalTime ?? '—'}</td>
                    <td className="px-4 py-3">{record.earlyDepartureTime ?? '—'}</td>
                    <td className="px-4 py-3">{record.remarks ?? '—'}</td>
                  </tr>
                ))}
                {attendance.records.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-sm text-ink/55">
                      {labels.fields.noData}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {attendance.excuses.length > 0 ? (
            <div className="rounded-2xl border border-ink/10 bg-card p-5">
              <h3 className="text-lg font-semibold text-ink">{labels.excusesTitle}</h3>
              <ul className="mt-3 divide-y divide-ink/5 text-sm">
                {attendance.excuses.map((excuse) => (
                  <li key={excuse.id} className="py-2">
                    {excuse.dateFrom} → {excuse.dateTo} · {statusLabel(excuse.status)} ·{' '}
                    {categoryLabel(excuse.category)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
