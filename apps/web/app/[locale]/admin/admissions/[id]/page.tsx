import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { ApplicationActions } from '@/components/admissions/application-actions';
import { ApplicationDocuments } from '@/components/admissions/application-documents';
import { getApplication } from '@/lib/admissions/applications';
import { listDocumentCategories } from '@/lib/admissions/documents';
import { listSections } from '@/lib/academic/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function ApplicationDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'admission.application.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const application = await getApplication(context, id);
  const [categories, sectionsResult] = await Promise.all([
    hasPermission(context, 'student.document.upload') ||
    hasPermission(context, 'student.document.view')
      ? listDocumentCategories(context)
      : Promise.resolve([]),
    hasPermission(context, 'academic.section.view')
      ? listSections(context, {
          branchId: application.branchId,
          academicYearId: application.academicYearId,
          gradeId: application.gradeId,
          status: 'ACTIVE',
          pageSize: 100,
        })
      : Promise.resolve({ items: [] }),
  ]);
  const sectionOptions = sectionsResult.items.map((section) => ({
    id: section.id,
    label: `${section.nameEn} / ${section.nameAr} (${section.enrolledCount}/${section.capacity})`,
  }));
  const statusLabel =
    labels.statuses[application.status as keyof typeof labels.statuses] ?? application.status;
  const field = (label: string, value: string | null | undefined) => (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink/45">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{value || '—'}</dd>
    </div>
  );
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {labels.applicationDetailTitle}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-ink">{application.applicationNumber}</h2>
          <p className="mt-1 text-sm text-ink/60">
            {locale === 'ar' ? application.studentNameAr : application.studentNameEn} ·{' '}
            {locale === 'ar' ? application.branchNameAr : application.branchNameEn}
          </p>
        </div>
        <span className="rounded-full bg-brand/10 px-3 py-1.5 text-sm font-semibold text-brand">
          {statusLabel}
        </span>
      </header>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {field(labels.fields.applicationDate, application.applicationDate.slice(0, 10))}
          {field(labels.fields.academicYear, application.academicYearName)}
          {field(
            labels.fields.stage,
            locale === 'ar' ? application.stageNameAr : application.stageNameEn,
          )}
          {field(
            labels.fields.grade,
            locale === 'ar' ? application.gradeNameAr : application.gradeNameEn,
          )}
          {field(labels.fields.studentNameEn, application.studentNameEn)}
          {field(labels.fields.studentNameAr, application.studentNameAr)}
          {field(labels.fields.dateOfBirth, application.dateOfBirth.slice(0, 10))}
          {field(
            labels.fields.gender,
            labels.genders[application.gender as keyof typeof labels.genders] ?? application.gender,
          )}
          {field(labels.fields.placeOfBirth, application.placeOfBirth)}
          {field(labels.fields.nationality, application.nationality)}
          {field(labels.fields.phone, application.phone)}
          {field(labels.fields.email, application.email)}
          {field(labels.fields.address, application.address)}
          {field(labels.fields.previousSchool, application.previousSchool)}
          {field(labels.fields.guardianNameEn, application.guardianNameEn)}
          {field(labels.fields.guardianNameAr, application.guardianNameAr)}
          {field(labels.fields.guardianPhone, application.guardianPhone)}
          {field(labels.fields.guardianEmail, application.guardianEmail)}
          {field(labels.fields.guardianRelationship, application.guardianRelationship)}
          {field(labels.fields.studentNumber, application.studentNumber)}
        </dl>
        {application.notes ? (
          <div className="mt-5 rounded-xl bg-ink/5 p-3 text-sm text-ink/75">
            <span className="font-semibold">{labels.fields.notes}: </span>
            {application.notes}
          </div>
        ) : null}
        {application.enrollmentPending ? (
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {labels.messages.enrollmentPending}
          </p>
        ) : null}
        {application.studentId ? (
          <p className="mt-4 text-sm">
            <Link
              className="font-semibold text-brand"
              href={`/${locale}/admin/students/${application.studentId}`}
            >
              {labels.studentDetailTitle}
            </Link>
          </p>
        ) : null}
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-ink">
          {labels.actions.approve} / {labels.actions.review}
        </h3>
        <ApplicationActions
          applicationId={application.id}
          status={application.status}
          csrfToken={await getServerCsrfToken()}
          sections={sectionOptions}
          labels={labels}
          canSubmit={hasPermission(context, 'admission.application.submit')}
          canReview={hasPermission(context, 'admission.application.review')}
          canApprove={hasPermission(context, 'admission.application.approve')}
          canReject={hasPermission(context, 'admission.application.reject')}
          canWithdraw={hasPermission(context, 'admission.application.withdraw')}
          canNote={
            hasPermission(context, 'admission.application.review') ||
            hasPermission(context, 'admission.application.update')
          }
        />
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-ink">{labels.fields.documentCategory}</h3>
        <ApplicationDocuments
          applicationId={application.id}
          documents={application.documents}
          categories={categories.map((category) => ({
            id: category.id,
            nameEn: category.nameEn,
            nameAr: category.nameAr,
            isRequired: category.isRequired,
          }))}
          csrfToken={await getServerCsrfToken()}
          labels={labels}
          canUpload={hasPermission(context, 'student.document.upload')}
          canReview={hasPermission(context, 'student.document.review')}
          canDownload={hasPermission(context, 'student.document.view')}
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.comment}</h3>
          <ol className="mt-4 space-y-3">
            {application.events.map((event) => (
              <li key={event.id} className="border-s-2 border-brand/30 ps-3 text-sm">
                <div className="font-medium text-ink">{event.eventType}</div>
                <div className="text-xs text-ink/50">
                  {event.actorNameEn} · {event.createdAt.slice(0, 16).replace('T', ' ')}
                </div>
                {event.comment ? <div className="mt-1 text-ink/70">{event.comment}</div> : null}
              </li>
            ))}
            {application.events.length === 0 ? (
              <li className="text-sm text-ink/55">{labels.messages.noData}</li>
            ) : null}
          </ol>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.reason}</h3>
          <ol className="mt-4 space-y-3">
            {application.decisions.map((decision) => (
              <li key={decision.id} className="border-s-2 border-green-300 ps-3 text-sm">
                <div className="font-medium text-ink">{decision.decision}</div>
                <div className="text-xs text-ink/50">
                  {decision.decidedByNameEn} · {decision.decidedAt.slice(0, 10)}
                </div>
                {decision.reason ? <div className="mt-1 text-ink/70">{decision.reason}</div> : null}
              </li>
            ))}
            {application.decisions.length === 0 ? (
              <li className="text-sm text-ink/55">{labels.messages.noData}</li>
            ) : null}
          </ol>
        </div>
      </section>
    </div>
  );
}
