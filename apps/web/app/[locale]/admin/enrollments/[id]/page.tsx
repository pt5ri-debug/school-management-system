import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { getEnrollment } from '@/lib/admissions/enrollments';
import { listSections } from '@/lib/academic/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function EnrollmentDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'enrollment.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const enrollment = await getEnrollment(context, id);
  const sections = hasPermission(context, 'academic.section.view')
    ? await listSections(context, { status: 'ACTIVE', pageSize: 100 })
    : { items: [] };
  const sectionOptions = sections.items
    .filter((section) => section.id !== enrollment.sectionId)
    .map((section) => ({
      value: section.id,
      label: `${section.branchNameEn} / ${section.academicYearName} / ${section.gradeNameEn} / ${section.nameEn} (${section.enrolledCount}/${section.capacity})`,
    }));
  const transferFields: AcademicFormField[] = [
    {
      name: 'targetSectionId',
      label: labels.fields.section,
      type: 'select',
      required: true,
      options: sectionOptions,
    },
    { name: 'effectiveDate', label: labels.fields.enrollmentDate, type: 'date', required: true },
    { name: 'reason', label: labels.fields.reason, type: 'textarea', nullable: true },
  ];
  const withdrawFields: AcademicFormField[] = [
    { name: 'reason', label: labels.fields.reason, type: 'textarea', nullable: true },
  ];
  const csrfToken = await getServerCsrfToken();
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
            {labels.fields.enrollmentType}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-ink">{enrollment.studentNumber}</h2>
          <p className="mt-1 text-sm text-ink/60">
            <Link className="text-brand" href={`/${locale}/admin/students/${enrollment.studentId}`}>
              {locale === 'ar' ? enrollment.studentNameAr : enrollment.studentNameEn}
            </Link>
          </p>
        </div>
        <span className="rounded-full bg-brand/10 px-3 py-1.5 text-sm font-semibold text-brand">
          {labels.statuses[enrollment.status as keyof typeof labels.statuses] ?? enrollment.status}
        </span>
      </header>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {field(
            labels.fields.branch,
            locale === 'ar' ? enrollment.branchNameAr : enrollment.branchNameEn,
          )}
          {field(labels.fields.academicYear, enrollment.academicYearName)}
          {field(
            labels.fields.grade,
            locale === 'ar' ? enrollment.gradeNameAr : enrollment.gradeNameEn,
          )}
          {field(
            labels.fields.section,
            locale === 'ar' ? enrollment.sectionNameAr : enrollment.sectionNameEn,
          )}
          {field(labels.fields.enrollmentDate, enrollment.enrollmentDate.slice(0, 10))}
          {field(
            labels.fields.enrollmentType,
            labels.enrollmentTypes[
              enrollment.enrollmentType as keyof typeof labels.enrollmentTypes
            ] ?? enrollment.enrollmentType,
          )}
          {field(
            labels.fields.status,
            labels.statuses[enrollment.status as keyof typeof labels.statuses] ?? enrollment.status,
          )}
          {field(labels.fields.notes, enrollment.notes)}
        </dl>
      </section>

      {enrollment.status === 'ACTIVE' ? (
        <section className="grid gap-6 lg:grid-cols-2">
          {hasPermission(context, 'enrollment.transfer') ? (
            <div>
              <h3 className="mb-3 text-lg font-semibold text-ink">{labels.actions.transfer}</h3>
              <AcademicForm
                endpoint={`/api/v1/admin/enrollments/${enrollment.id}/transfer`}
                method="POST"
                csrfToken={csrfToken}
                fields={transferFields}
                labels={{
                  save: labels.actions.save,
                  saved: labels.messages.saved,
                  actionFailed: labels.messages.actionFailed,
                  select: labels.fields.section,
                  none: labels.fields.allSections,
                }}
                submitLabel={labels.actions.transfer}
              />
            </div>
          ) : null}
          {hasPermission(context, 'enrollment.withdraw') ? (
            <div>
              <h3 className="mb-3 text-lg font-semibold text-ink">{labels.actions.withdraw}</h3>
              <AcademicForm
                endpoint={`/api/v1/admin/enrollments/${enrollment.id}/withdraw`}
                method="POST"
                csrfToken={csrfToken}
                fields={withdrawFields}
                labels={{
                  save: labels.actions.save,
                  saved: labels.messages.saved,
                  actionFailed: labels.messages.actionFailed,
                  select: labels.fields.reason,
                  none: labels.fields.allStatuses,
                }}
                submitLabel={labels.actions.withdraw}
              />
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{labels.actions.transfer}</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {enrollment.transfers.map((transfer) => (
            <li key={transfer.id} className="rounded-lg bg-white p-3">
              <div className="font-medium text-ink">
                {transfer.transferType} · {transfer.effectiveDate.slice(0, 10)}
              </div>
              <div className="text-xs text-ink/50">
                {transfer.fromSectionNameEn} → {transfer.toSectionNameEn}
                {transfer.reason ? ` · ${transfer.reason}` : ''}
              </div>
            </li>
          ))}
          {enrollment.transfers.length === 0 ? (
            <li className="text-ink/55">{labels.messages.noData}</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
