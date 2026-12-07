import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listSections } from '@/lib/academic/service';
import { listStudents } from '@/lib/admissions/people';
import { listTransfers } from '@/lib/student-affairs/transfers';
import { STUDENT_TRANSFER_TYPES } from '@/lib/student-affairs/constants';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { AffairsForm } from '@/components/student-affairs/affairs-client';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function StudentAffairsTransfersPage({ params }: PageProps) {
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
  const [result, students, sections] = await Promise.all([
    listTransfers(context, { pageSize: 50 }),
    hasPermission(context, 'student.profile.view')
      ? listStudents(context, { pageSize: 100, status: 'ACTIVE' })
      : Promise.resolve({ items: [] }),
    hasPermission(context, 'academic.section.view')
      ? listSections(context, { pageSize: 100, status: 'ACTIVE' })
      : Promise.resolve({ items: [] }),
  ]);
  const csrfToken = await getServerCsrfToken();
  const statusLabel = (value: string) =>
    labels.statuses[value as keyof typeof labels.statuses] ?? value;
  const sectionOptions = sections.items.map((section) => ({
    value: section.id,
    label: `${locale === 'ar' ? section.branchNameAr : section.branchNameEn} · ${section.code} · ${section.nameEn} (${section.enrolledCount}/${section.capacity})`,
  }));
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.transfersTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.transfersSubtitle}</p>
      </header>
      {hasPermission(context, 'student-affairs.transfer.manage') &&
      students.items.length > 0 &&
      sectionOptions.length > 0 ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.actions.createTransfer}</h3>
          <div className="mt-3">
            <AffairsForm
              endpoint="/api/v1/admin/student-affairs/transfers"
              csrfToken={csrfToken}
              submitLabel={labels.actions.createTransfer}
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
                  name: 'transferType',
                  label: labels.fields.transferType,
                  type: 'select',
                  required: true,
                  options: STUDENT_TRANSFER_TYPES.filter((value) => value !== 'EXTERNAL').map(
                    (value) => ({ value, label: value }),
                  ),
                },
                {
                  name: 'toSectionId',
                  label: dictionary.admin.admissions.fields.section,
                  type: 'select',
                  required: true,
                  options: sectionOptions,
                },
                {
                  name: 'effectiveDate',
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
              <th className="px-4 py-3">{labels.fields.transferType}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.effectiveDate}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {result.items.map((transfer) => (
              <tr key={transfer.id}>
                <td className="px-4 py-3 font-medium text-ink">
                  {locale === 'ar'
                    ? transfer.studentNameAr || transfer.studentNameEn
                    : transfer.studentNameEn}
                </td>
                <td className="px-4 py-3 text-ink/70">{transfer.transferType}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">
                    {statusLabel(transfer.status)}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink/70">{transfer.effectiveDate.slice(0, 10)}</td>
                <td className="px-4 py-3">
                  <Link
                    href={`/${locale}/admin/student-affairs/records/${transfer.studentId}`}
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
