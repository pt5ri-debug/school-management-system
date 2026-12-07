import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getRequest } from '@/lib/student-affairs/requests';
import { STUDENT_AFFAIRS_REQUEST_TRANSITIONS } from '@/lib/student-affairs/constants';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { AffairsForm } from '@/components/student-affairs/affairs-client';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function StudentAffairsRequestPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.request.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const request = await getRequest(context, id);
  const csrfToken = await getServerCsrfToken();
  const allowed =
    STUDENT_AFFAIRS_REQUEST_TRANSITIONS[
      request.status as keyof typeof STUDENT_AFFAIRS_REQUEST_TRANSITIONS
    ] ?? [];
  const statusLabel = (value: string) =>
    labels.statuses[value as keyof typeof labels.statuses] ?? value;
  const canAct =
    hasPermission(context, 'student-affairs.request.create') ||
    hasPermission(context, 'student-affairs.request.review') ||
    hasPermission(context, 'student-affairs.request.approve') ||
    hasPermission(context, 'student-affairs.request.reject');
  const field = (label: string, value: string | null | undefined) => (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink/45">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{value || '—'}</dd>
    </div>
  );
  return (
    <div className="space-y-8">
      <header>
        <Link
          href={`/${locale}/admin/student-affairs/requests`}
          className="text-xs font-semibold text-brand"
        >
          ← {labels.requestsTitle}
        </Link>
        <h2 className="mt-3 text-2xl font-semibold text-ink">{request.requestNumber}</h2>
        <p className="mt-1 text-sm text-ink/60">
          {request.studentNumber} ·{' '}
          {locale === 'ar' ? request.studentNameAr || request.studentNameEn : request.studentNameEn}{' '}
          · {locale === 'ar' ? request.typeNameAr : request.typeNameEn}
        </p>
        <p className="mt-1 text-sm font-semibold text-brand">{statusLabel(request.status)}</p>
      </header>
      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {field(labels.fields.student, request.studentNameEn)}
          {field(
            labels.fields.branch,
            locale === 'ar' ? request.branchNameAr : request.branchNameEn,
          )}
          {field(
            labels.fields.requestType,
            locale === 'ar' ? request.typeNameAr : request.typeNameEn,
          )}
          {field(labels.fields.priority, request.priority)}
          {field(labels.fields.submittedAt, request.submittedAt?.slice(0, 10))}
          {field(labels.fields.dueDate, request.dueDate?.slice(0, 10))}
          {field(labels.fields.assignedTo, request.assignedToId)}
          {field(labels.fields.description, request.description)}
          {field(labels.fields.comment, request.reviewComments)}
          {field(labels.fields.reason, request.rejectionReason)}
        </dl>
      </section>
      {canAct && allowed.length > 0 ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.status}</h3>
          <div className="mt-3">
            <AffairsForm
              endpoint={`/api/v1/admin/student-affairs/requests/${request.id}/transition`}
              csrfToken={csrfToken}
              submitLabel={labels.actions.save}
              successMessage={labels.messages.saved}
              fields={[
                {
                  name: 'status',
                  label: labels.fields.status,
                  type: 'select',
                  required: true,
                  options: allowed.map((status) => ({ value: status, label: statusLabel(status) })),
                },
                { name: 'comment', label: labels.fields.comment, type: 'textarea' },
                { name: 'rejectionReason', label: labels.fields.reason, type: 'text' },
              ]}
            />
          </div>
        </section>
      ) : null}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">
            {dictionary.admin.admissions.fields.documentCategory}
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {request.documents.map((document) => (
              <li key={document.id} className="rounded-lg bg-white p-3">
                <p className="font-medium text-ink">{document.originalName}</p>
                <p className="text-xs text-ink/55">
                  {document.mimeType} · {document.sizeBytes} bytes
                </p>
              </li>
            ))}
            {request.documents.length === 0 ? (
              <li className="text-ink/55">{labels.fields.noData}</li>
            ) : null}
          </ul>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.status}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {request.history.map((entry) => (
              <li key={entry.id} className="rounded-lg bg-white p-3">
                <p className="font-medium text-ink">
                  {entry.fromStatus ?? '—'} → {entry.toStatus}
                </p>
                <p className="text-xs text-ink/55">
                  {entry.createdAt.slice(0, 10)} · {entry.comment ?? '—'}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
