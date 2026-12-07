import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listEnrollments } from '@/lib/admissions/enrollments';
import { listStudents } from '@/lib/admissions/people';
import { listSections } from '@/lib/academic/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function EnrollmentsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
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
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const statusFilter = first(query.status) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const [students, sectionsResult, result] = await Promise.all([
    hasPermission(context, 'student.profile.view')
      ? listStudents(context, { pageSize: 100 })
      : Promise.resolve({ items: [] }),
    hasPermission(context, 'academic.section.view')
      ? listSections(context, { status: 'ACTIVE', pageSize: 100 })
      : Promise.resolve({ items: [] }),
    listEnrollments(context, { search, status: statusFilter || undefined, page, pageSize: 25 }),
  ]);
  const studentOptions = students.items.map((student) => ({
    value: student.id,
    label: `${student.studentNumber} — ${locale === 'ar' ? student.nameAr : student.nameEn}`,
  }));
  const sectionOptions = sectionsResult.items.map((section) => ({
    value: section.id,
    label: `${section.branchNameEn} / ${section.academicYearName} / ${section.gradeNameEn} / ${section.nameEn} (${section.enrolledCount}/${section.capacity})`,
  }));
  const createFields: AcademicFormField[] = [
    {
      name: 'studentId',
      label: labels.fields.student,
      type: 'select',
      required: true,
      options: studentOptions,
    },
    {
      name: 'sectionId',
      label: labels.fields.section,
      type: 'select',
      required: true,
      options: sectionOptions,
    },
    { name: 'enrollmentDate', label: labels.fields.enrollmentDate, type: 'date', required: true },
    {
      name: 'enrollmentType',
      label: labels.fields.enrollmentType,
      type: 'select',
      required: true,
      options: Object.entries(labels.enrollmentTypes).map(([value, label]) => ({ value, label })),
    },
    { name: 'notes', label: labels.fields.notes, type: 'textarea', nullable: true },
  ];
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (statusFilter) params.set('status', statusFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/enrollments?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-ink">{labels.enrollmentsTitle}</h2>
          <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.enrollmentsSubtitle}</p>
        </div>
        {hasPermission(context, 'student.profile.create') &&
        hasPermission(context, 'enrollment.create') &&
        hasPermission(context, 'guardian.manage') ? (
          <Link
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            href={`/${locale}/admin/students/new`}
          >
            {labels.actions.registerStudent}
          </Link>
        ) : null}
      </header>
      {hasPermission(context, 'enrollment.create') ||
      hasPermission(context, 'enrollment.readmit') ? (
        <details className="rounded-2xl border border-ink/10 bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold text-brand">
            {labels.actions.createEnrollment}
          </summary>
          <div className="mt-4">
            <AcademicForm
              endpoint="/api/v1/admin/enrollments"
              method="POST"
              csrfToken={await getServerCsrfToken()}
              fields={createFields}
              labels={{
                save: labels.actions.save,
                saved: labels.messages.saved,
                actionFailed: labels.messages.actionFailed,
                select: labels.fields.status,
                none: labels.fields.allStatuses,
              }}
              submitLabel={labels.actions.createEnrollment}
            />
          </div>
        </details>
      ) : null}
      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.search}</span>
          <input
            name="search"
            defaultValue={search}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.status}</span>
          <select
            name="status"
            defaultValue={statusFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allStatuses}</option>
            {['ACTIVE', 'COMPLETED', 'TRANSFERRED', 'WITHDRAWN', 'CANCELLED'].map((value) => (
              <option key={value} value={value}>
                {labels.statuses[value as keyof typeof labels.statuses]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.actions.apply}
          </button>
          <Link
            href={`/${locale}/admin/enrollments`}
            className="rounded-lg border border-ink/15 px-4 py-2 text-sm text-ink/70"
          >
            {labels.actions.clear}
          </Link>
        </div>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/60">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.student}</th>
              <th className="px-4 py-3 text-start">{labels.fields.academicYear}</th>
              <th className="px-4 py-3 text-start">{labels.fields.grade}</th>
              <th className="px-4 py-3 text-start">{labels.fields.section}</th>
              <th className="px-4 py-3 text-start">{labels.fields.enrollmentType}</th>
              <th className="px-4 py-3 text-start">{labels.fields.status}</th>
              <th className="px-4 py-3 text-start">{labels.fields.enrollmentDate}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((enrollment) => (
              <tr key={enrollment.id} className="border-t border-ink/5">
                <td className="px-4 py-3">
                  <Link
                    className="font-medium text-brand"
                    href={`/${locale}/admin/enrollments/${enrollment.id}`}
                  >
                    {enrollment.studentNumber}
                  </Link>
                  <div className="text-xs text-ink/50">
                    {locale === 'ar' ? enrollment.studentNameAr : enrollment.studentNameEn}
                  </div>
                </td>
                <td className="px-4 py-3">{enrollment.academicYearName}</td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? enrollment.gradeNameAr : enrollment.gradeNameEn}
                </td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? enrollment.sectionNameAr : enrollment.sectionNameEn}
                </td>
                <td className="px-4 py-3">
                  {labels.enrollmentTypes[
                    enrollment.enrollmentType as keyof typeof labels.enrollmentTypes
                  ] ?? enrollment.enrollmentType}
                </td>
                <td className="px-4 py-3">
                  {labels.statuses[enrollment.status as keyof typeof labels.statuses] ??
                    enrollment.status}
                </td>
                <td className="px-4 py-3">{enrollment.enrollmentDate.slice(0, 10)}</td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-ink/55">
                  {labels.messages.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm text-ink/60">
        <span>{result.total}</span>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link className="rounded-lg border border-ink/15 px-3 py-1.5" href={pageHref(page - 1)}>
              {labels.actions.previous}
            </Link>
          ) : null}
          {page < result.totalPages ? (
            <Link className="rounded-lg border border-ink/15 px-3 py-1.5" href={pageHref(page + 1)}>
              {labels.actions.next}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
