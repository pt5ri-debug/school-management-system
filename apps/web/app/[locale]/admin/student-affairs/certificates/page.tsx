import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listStudents } from '@/lib/admissions/people';
import { listDocumentTemplates, listDocuments } from '@/lib/student-affairs/documents';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { AffairsDownloadButton, AffairsForm } from '@/components/student-affairs/affairs-client';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function StudentAffairsCertificatesPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.document.issue')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const [result, templates, students] = await Promise.all([
    listDocuments(context, { pageSize: 50 }),
    listDocumentTemplates(context),
    hasPermission(context, 'student.profile.view')
      ? listStudents(context, { pageSize: 100 })
      : Promise.resolve({ items: [] }),
  ]);
  const csrfToken = await getServerCsrfToken();
  const statusLabel = (value: string) =>
    labels.statuses[value as keyof typeof labels.statuses] ?? value;
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.certificatesTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.certificatesSubtitle}</p>
      </header>
      {templates.length > 0 && students.items.length > 0 ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.actions.issueDocument}</h3>
          <div className="mt-3">
            <AffairsForm
              endpoint="/api/v1/admin/student-affairs/certificates"
              csrfToken={csrfToken}
              submitLabel={labels.actions.issueDocument}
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
                  name: 'templateId',
                  label: labels.fields.documentType,
                  type: 'select',
                  required: true,
                  options: templates.map((template) => ({
                    value: template.id,
                    label: locale === 'ar' ? template.nameAr : template.nameEn,
                  })),
                },
                { name: 'recipient', label: labels.fields.recipient, type: 'text' },
                { name: 'destination', label: labels.fields.destination, type: 'text' },
              ]}
            />
          </div>
        </section>
      ) : null}
      <div className="space-y-3">
        {result.items.map((document) => (
          <div key={document.id} className="rounded-2xl border border-ink/10 bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">
                  {document.documentNumber} · {document.documentType}
                </p>
                <p className="text-xs text-ink/55">
                  {document.studentNumber} ·{' '}
                  {locale === 'ar'
                    ? document.studentNameAr || document.studentNameEn
                    : document.studentNameEn}{' '}
                  · {statusLabel(document.status)} · {document.issueDate.slice(0, 10)}
                </p>
                <p className="mt-1 text-xs text-ink/45">
                  {document.verificationCode} · reprints {document.reprintCount}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/${locale}/admin/student-affairs/records/${document.studentId}`}
                  className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75"
                >
                  {labels.actions.viewRecord}
                </Link>
                <a
                  href={`/api/v1/admin/student-affairs/certificates/${document.id}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75"
                >
                  {labels.actions.downloadPdf}
                </a>
                <AffairsDownloadButton
                  endpoint={`/api/v1/admin/student-affairs/certificates/${document.id}/pdf`}
                  label={labels.actions.reprint}
                  csrfToken={csrfToken}
                />
              </div>
            </div>
            {hasPermission(context, 'student-affairs.document.revoke') &&
            document.status === 'ISSUED' ? (
              <div className="mt-3 border-t border-ink/10 pt-3">
                <AffairsForm
                  compact
                  endpoint={`/api/v1/admin/student-affairs/certificates/${document.id}/revoke`}
                  csrfToken={csrfToken}
                  submitLabel={labels.actions.revoke}
                  successMessage={labels.messages.saved}
                  fields={[
                    { name: 'reason', label: labels.fields.reason, type: 'text', required: true },
                  ]}
                />
              </div>
            ) : null}
          </div>
        ))}
        {result.items.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-card p-5 text-sm text-ink/55">
            {labels.fields.noData}
          </p>
        ) : null}
      </div>
    </div>
  );
}
