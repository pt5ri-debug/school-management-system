import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listReAdmissions } from '@/lib/student-affairs/readmissions';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function StudentAffairsReAdmissionsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.record.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const result = await listReAdmissions(context, { pageSize: 50 });
  const statusLabel = (value: string) =>
    labels.statuses[value as keyof typeof labels.statuses] ?? value;
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.readmissionsTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.readmissionsSubtitle}</p>
      </header>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-left text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.student}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.effectiveDate}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {result.items.map((entry) => (
              <tr key={entry.id}>
                <td className="px-4 py-3 font-medium text-ink">
                  {locale === 'ar'
                    ? entry.studentNameAr || entry.studentNameEn
                    : entry.studentNameEn}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">
                    {statusLabel(entry.status)}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink/70">{entry.effectiveDate.slice(0, 10)}</td>
                <td className="px-4 py-3">
                  <Link
                    href={`/${locale}/admin/student-affairs/records/${entry.studentId}`}
                    className="font-semibold text-brand"
                  >
                    {labels.actions.viewRecord}
                  </Link>
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-ink/55">
                  {labels.fields.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
        Create re-admissions from a student record after a completed withdrawal.
      </p>
    </div>
  );
}
