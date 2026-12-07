import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getExaminationReport } from '@/lib/exams/results';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const REPORT_TYPES = [
  'SCHEDULE',
  'MISSING_MARKS',
  'ABSENCE_MAKEUP',
  'SUBJECT_STATISTICS',
  'PASS_FAIL',
  'STUDENT_RESULTS',
];

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function ExamReportsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.report.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const query = await searchParams;
  const type = REPORT_TYPES.includes(first(query.type)) ? first(query.type) : 'SCHEDULE';
  const report = await getExaminationReport(context, {
    type,
    branchId: first(query.branchId) || undefined,
    academicYearId: first(query.academicYearId) || undefined,
    termId: first(query.termId) || undefined,
    sectionId: first(query.sectionId) || undefined,
    examId: first(query.examId) || undefined,
    subjectId: first(query.subjectId) || undefined,
    examPeriodId: first(query.examPeriodId) || undefined,
    studentId: first(query.studentId) || undefined,
  });
  const headers = report.rows.length > 0 ? Object.keys(report.rows[0]!) : [];
  const exportQuery = new URLSearchParams({ type });
  for (const [key, value] of Object.entries(query)) {
    if (key !== 'type' && typeof value === 'string' && value) exportQuery.set(key, value);
  }
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.reportsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.reportsSubtitle}</p>
      </header>
      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink/10 bg-card p-5">
        <label className="text-sm">
          <span className="block text-xs uppercase tracking-wide text-ink/55">
            {ui.fields.reportType}
          </span>
          <select
            name="type"
            defaultValue={type}
            className="mt-1 rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            {REPORT_TYPES.map((reportType) => (
              <option key={reportType} value={reportType}>
                {reportType}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-xs uppercase tracking-wide text-ink/55">
            {ui.fields.branch}
          </span>
          <input
            name="branchId"
            defaultValue={first(query.branchId)}
            className="mt-1 rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="block text-xs uppercase tracking-wide text-ink/55">
            {ui.fields.section}
          </span>
          <input
            name="sectionId"
            defaultValue={first(query.sectionId)}
            className="mt-1 rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-sm text-white">
          {ui.actions.select}
        </button>
        <Link
          href={`/api/v1/admin/exams/reports/export?${exportQuery.toString()}`}
          className="text-sm text-brand underline"
        >
          {ui.actions.export}
        </Link>
      </form>
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              {headers.map((header) => (
                <th key={header} className="px-4 py-3 text-start">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {report.rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/55" colSpan={Math.max(headers.length, 1)}>
                  {ui.messages.noBatches}
                </td>
              </tr>
            ) : (
              report.rows.map((row, index) => (
                <tr key={index}>
                  {headers.map((header) => (
                    <td key={header} className="px-4 py-3">
                      {typeof row[header] === 'object'
                        ? JSON.stringify(row[header])
                        : String(row[header] ?? '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
