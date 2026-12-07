import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listStudents } from '@/lib/admissions/people';
import { listWithdrawals } from '@/lib/student-affairs/withdrawals';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { AffairsForm } from '@/components/student-affairs/affairs-client';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function StudentAffairsWithdrawalsPage({ params }: PageProps) {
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
  const [result, students] = await Promise.all([
    listWithdrawals(context, { pageSize: 50 }),
    hasPermission(context, 'student.profile.view')
      ? listStudents(context, { pageSize: 100, status: 'ACTIVE' })
      : Promise.resolve({ items: [] }),
  ]);
  const csrfToken = await getServerCsrfToken();
  const statusLabel = (value: string) =>
    labels.statuses[value as keyof typeof labels.statuses] ?? value;
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.withdrawalsTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.withdrawalsSubtitle}</p>
      </header>
      {hasPermission(context, 'student-affairs.withdrawal.manage') && students.items.length > 0 ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.actions.createWithdrawal}</h3>
          <div className="mt-3">
            <AffairsForm
              endpoint="/api/v1/admin/student-affairs/withdrawals"
              csrfToken={csrfToken}
              submitLabel={labels.actions.createWithdrawal}
              successMessage={labels.messages.saved}
              fields={[
                {
                  name: 'studentId',
                  label: labels.fields.student,
                  type: 'select',
                  required: true,
                  options: students.items.map((student) => ({
                    value: student.id,
                    label: `${student.studentNumber} · ${student.nameEn}`,
                  })),
                },
                {
                  name: 'requestedEffectiveDate',
                  label: labels.fields.effectiveDate,
                  type: 'date',
                  required: true,
                },
                { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
              ]}
            />
          </div>
        </section>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-left text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.student}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.clearance}</th>
              <th className="px-4 py-3">{labels.fields.effectiveDate}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {result.items.map((withdrawal) => (
              <tr key={withdrawal.id}>
                <td className="px-4 py-3 font-medium text-ink">
                  {locale === 'ar'
                    ? withdrawal.studentNameAr || withdrawal.studentNameEn
                    : withdrawal.studentNameEn}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">
                    {statusLabel(withdrawal.status)}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink/70">
                  {withdrawal.clearance ? statusLabel(withdrawal.clearance.status) : '—'}
                </td>
                <td className="px-4 py-3 text-ink/70">
                  {withdrawal.requestedEffectiveDate.slice(0, 10)}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/${locale}/admin/student-affairs/records/${withdrawal.studentId}`}
                    className="font-semibold text-brand"
                  >
                    {labels.actions.viewRecord}
                  </Link>
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink/55">
                  {labels.fields.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
