import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { StudentActions } from '@/components/admissions/student-actions';
import { getStudent, listGuardians } from '@/lib/admissions/people';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function StudentDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'student.profile.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const student = await getStudent(context, id);
  const guardianResult = hasPermission(context, 'guardian.view')
    ? await listGuardians(context, { pageSize: 100 })
    : { items: [] };
  const linkedGuardianIds = new Set(student.guardians.map((guardian) => guardian.guardianId));
  const guardianOptions = guardianResult.items
    .filter((guardian) => !linkedGuardianIds.has(guardian.id))
    .map((guardian) => ({
      value: guardian.id,
      label: `${guardian.guardianNumber} — ${guardian.nameEn}${guardian.phone ? ` · ${guardian.phone}` : ''}`,
    }));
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
            {labels.studentDetailTitle}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-ink">{student.studentNumber}</h2>
          <p className="mt-1 text-sm text-ink/60">
            {locale === 'ar' ? student.nameAr : student.nameEn} ·{' '}
            {locale === 'ar' ? student.branchNameAr : student.branchNameEn}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-brand/10 px-3 py-1.5 text-sm font-semibold text-brand">
            {labels.statuses[student.status as keyof typeof labels.statuses] ?? student.status}
          </span>
          {hasPermission(context, 'student-affairs.record.view') ? (
            <Link
              href={`/${locale}/admin/student-affairs/records/${student.id}`}
              className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm font-semibold text-ink/75"
            >
              {dictionary.admin.studentAffairs.detailTitle}
            </Link>
          ) : null}
          {hasPermission(context, 'exam.result.view') ? (
            <Link
              href={`/${locale}/admin/students/${student.id}/academic-results`}
              className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm font-semibold text-ink/75"
            >
              {dictionary.admin.exams.management.resultsTitle}
            </Link>
          ) : null}
        </div>
      </header>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {field(labels.fields.studentNameEn, student.nameEn)}
          {field(labels.fields.studentNameAr, student.nameAr)}
          {field(labels.fields.dateOfBirth, student.dateOfBirth.slice(0, 10))}
          {field(
            labels.fields.gender,
            labels.genders[student.gender as keyof typeof labels.genders] ?? student.gender,
          )}
          {field(labels.fields.placeOfBirth, student.placeOfBirth)}
          {field(labels.fields.nationality, student.nationality)}
          {field(labels.fields.phone, student.phone)}
          {field(labels.fields.email, student.email)}
          {field(labels.fields.address, student.address)}
          {field(labels.fields.previousSchool, student.previousSchool)}
          {field(
            labels.fields.currentEnrollment,
            student.currentEnrollment
              ? `${student.currentEnrollment.gradeNameEn} · ${student.currentEnrollment.sectionNameEn}`
              : null,
          )}
          {field(labels.fields.createdAt, student.dateOfBirth.slice(0, 10))}
        </dl>
      </section>

      <StudentActions
        locale={locale}
        student={student}
        csrfToken={await getServerCsrfToken()}
        labels={labels}
        guardianOptions={guardianOptions}
        canUpdate={hasPermission(context, 'student.profile.update')}
        canArchive={hasPermission(context, 'student.profile.archive')}
        canManageGuardians={hasPermission(context, 'guardian.manage')}
      />

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.enrollmentType}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {student.enrollments.map((enrollment) => (
              <li key={enrollment.id} className="rounded-lg bg-white p-3">
                <div className="font-medium text-ink">
                  {enrollment.academicYearName} · {enrollment.gradeNameEn} ·{' '}
                  {enrollment.sectionNameEn}
                </div>
                <div className="text-xs text-ink/50">
                  {labels.enrollmentTypes[
                    enrollment.enrollmentType as keyof typeof labels.enrollmentTypes
                  ] ?? enrollment.enrollmentType}{' '}
                  ·{' '}
                  {labels.statuses[enrollment.status as keyof typeof labels.statuses] ??
                    enrollment.status}{' '}
                  · {enrollment.enrollmentDate.slice(0, 10)}
                </div>
              </li>
            ))}
            {student.enrollments.length === 0 ? (
              <li className="text-ink/55">{labels.messages.noEnrollments}</li>
            ) : null}
          </ul>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.applicationsTitle}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {student.applications.map((application) => (
              <li key={application.id} className="rounded-lg bg-white p-3">
                <Link
                  className="font-medium text-brand"
                  href={`/${locale}/admin/admissions/${application.id}`}
                >
                  {application.applicationNumber}
                </Link>
                <div className="text-xs text-ink/50">
                  {application.academicYearName} · {application.gradeNameEn} ·{' '}
                  {labels.statuses[application.status as keyof typeof labels.statuses] ??
                    application.status}
                </div>
              </li>
            ))}
            {student.applications.length === 0 ? (
              <li className="text-ink/55">{labels.messages.noData}</li>
            ) : null}
          </ul>
        </div>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{labels.fields.documentCategory}</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-ink/50">
              <tr>
                <th className="px-2 py-2 text-start">{labels.fields.applicationNumber}</th>
                <th className="px-2 py-2 text-start">{labels.fields.documentCategory}</th>
                <th className="px-2 py-2 text-start">{labels.fields.originalName}</th>
                <th className="px-2 py-2 text-start">{labels.fields.documentVersion}</th>
                <th className="px-2 py-2 text-start">{labels.fields.documentReviewStatus}</th>
                <th className="px-2 py-2 text-start">{labels.fields.actions}</th>
              </tr>
            </thead>
            <tbody>
              {student.documents.map((document) => (
                <tr key={document.id} className="border-t border-ink/5">
                  <td className="px-2 py-2">{document.applicationNumber}</td>
                  <td className="px-2 py-2">{document.categoryNameEn}</td>
                  <td className="px-2 py-2">{document.originalName}</td>
                  <td className="px-2 py-2">
                    {document.version}
                    {document.isCurrent ? ' ✓' : ''}
                  </td>
                  <td className="px-2 py-2">
                    {labels.documentStatuses[
                      document.reviewStatus as keyof typeof labels.documentStatuses
                    ] ?? document.reviewStatus}
                  </td>
                  <td className="px-2 py-2">
                    {hasPermission(context, 'student.document.view') ? (
                      <a
                        className="rounded border border-ink/15 px-2 py-1 text-xs"
                        href={`/api/v1/admin/admissions/${document.applicationId}/documents/${document.id}/download`}
                      >
                        {labels.actions.download}
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
              {student.documents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-2 py-6 text-center text-ink/55">
                    {labels.messages.noDocuments}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.status}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {student.statusHistory.map((history) => (
              <li key={history.id} className="rounded-lg bg-white p-3">
                <div className="font-medium text-ink">
                  {history.fromStatus ?? '—'} → {history.toStatus}
                </div>
                <div className="text-xs text-ink/50">
                  {history.createdAt.slice(0, 10)}
                  {history.reason ? ` · ${history.reason}` : ''}
                </div>
              </li>
            ))}
            {student.statusHistory.length === 0 ? (
              <li className="text-ink/55">{labels.messages.noData}</li>
            ) : null}
          </ul>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.fields.actions}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {student.activity.map((event) => (
              <li key={event.id} className="rounded-lg bg-white p-3">
                <div className="font-medium text-ink">{event.action}</div>
                <div className="text-xs text-ink/50">
                  {event.entityType} · {event.createdAt.slice(0, 16).replace('T', ' ')}
                </div>
              </li>
            ))}
            {student.activity.length === 0 ? (
              <li className="text-ink/55">{labels.messages.noData}</li>
            ) : null}
          </ul>
        </div>
      </section>
    </div>
  );
}
