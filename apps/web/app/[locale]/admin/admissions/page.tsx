import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listApplications } from '@/lib/admissions/applications';
import {
  listAcademicYears,
  listBranches,
  listEducationalStages,
  listGrades,
} from '@/lib/academic/service';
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

export default async function AdmissionsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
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
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const branchFilter = first(query.branchId) ?? '';
  const statusFilter = first(query.status) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;

  const [branches, years, stages, gradeResult, result] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    hasPermission(context, 'academic.year.view') ? listAcademicYears(context) : Promise.resolve([]),
    hasPermission(context, 'academic.stage.view')
      ? listEducationalStages(context)
      : Promise.resolve([]),
    hasPermission(context, 'academic.grade.view')
      ? listGrades(context, { pageSize: 100 })
      : Promise.resolve({ items: [] }),
    listApplications(context, {
      search,
      branchId: branchFilter || undefined,
      status: statusFilter || undefined,
      page,
      pageSize: 25,
    }),
  ]);

  const branchOptions = branches.map((branch) => ({
    value: branch.id,
    label: `${locale === 'ar' ? branch.nameAr : branch.nameEn} (${branch.code})`,
  }));
  const yearOptions = years.map((year) => ({ value: year.id, label: year.name }));
  const stageOptions = stages.map((stage) => ({
    value: stage.id,
    label: locale === 'ar' ? stage.nameAr : stage.nameEn,
  }));
  const gradeOptions = gradeResult.items.map((grade) => ({
    value: grade.id,
    label: `${locale === 'ar' ? grade.stageNameAr : grade.stageNameEn} / ${
      locale === 'ar' ? grade.nameAr : grade.nameEn
    }`,
  }));
  const createFields: AcademicFormField[] = [
    {
      name: 'branchId',
      label: labels.fields.branch,
      type: 'select',
      required: true,
      options: branchOptions,
    },
    {
      name: 'academicYearId',
      label: labels.fields.academicYear,
      type: 'select',
      required: true,
      options: yearOptions,
    },
    {
      name: 'stageId',
      label: labels.fields.stage,
      type: 'select',
      required: true,
      options: stageOptions,
    },
    {
      name: 'gradeId',
      label: labels.fields.grade,
      type: 'select',
      required: true,
      options: gradeOptions,
    },
    { name: 'applicationDate', label: labels.fields.applicationDate, type: 'date' },
    { name: 'studentNameEn', label: labels.fields.studentNameEn, type: 'text', required: true },
    { name: 'studentNameAr', label: labels.fields.studentNameAr, type: 'text', required: true },
    { name: 'dateOfBirth', label: labels.fields.dateOfBirth, type: 'date', required: true },
    { name: 'placeOfBirth', label: labels.fields.placeOfBirth, type: 'text', nullable: true },
    {
      name: 'gender',
      label: labels.fields.gender,
      type: 'select',
      required: true,
      options: Object.entries(labels.genders).map(([value, label]) => ({ value, label })),
    },
    { name: 'nationality', label: labels.fields.nationality, type: 'text', nullable: true },
    { name: 'address', label: labels.fields.address, type: 'textarea', nullable: true },
    { name: 'phone', label: labels.fields.phone, type: 'text', nullable: true },
    { name: 'email', label: labels.fields.email, type: 'text', nullable: true },
    { name: 'previousSchool', label: labels.fields.previousSchool, type: 'text', nullable: true },
    { name: 'guardianNameEn', label: labels.fields.guardianNameEn, type: 'text', required: true },
    { name: 'guardianNameAr', label: labels.fields.guardianNameAr, type: 'text', nullable: true },
    { name: 'guardianPhone', label: labels.fields.guardianPhone, type: 'text', required: true },
    { name: 'guardianEmail', label: labels.fields.guardianEmail, type: 'text', nullable: true },
    {
      name: 'guardianRelationship',
      label: labels.fields.guardianRelationship,
      type: 'text',
      nullable: true,
    },
    { name: 'notes', label: labels.fields.notes, type: 'textarea', nullable: true },
  ];
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (branchFilter) params.set('branchId', branchFilter);
    if (statusFilter) params.set('status', statusFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/admissions?${params.toString()}`;
  };
  const canCreate = hasPermission(context, 'admission.application.create');
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.applicationsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.applicationsSubtitle}</p>
      </header>

      {canCreate &&
      branchOptions.length > 0 &&
      yearOptions.length > 0 &&
      stageOptions.length > 0 &&
      gradeOptions.length > 0 ? (
        <details className="rounded-2xl border border-ink/10 bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold text-brand">
            {labels.actions.create}
          </summary>
          <div className="mt-4">
            <AcademicForm
              endpoint="/api/v1/admin/admissions"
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
              submitLabel={labels.actions.create}
            />
          </div>
        </details>
      ) : null}

      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-2 lg:grid-cols-5"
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
          <span className="block font-medium text-ink">{labels.fields.branch}</span>
          <select
            name="branchId"
            defaultValue={branchFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allBranches}</option>
            {branchOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.status}</span>
          <select
            name="status"
            defaultValue={statusFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allStatuses}</option>
            {Object.entries(labels.statuses)
              .filter(([value]) =>
                [
                  'DRAFT',
                  'SUBMITTED',
                  'UNDER_REVIEW',
                  'DOCUMENTS_PENDING',
                  'WAITLISTED',
                  'APPROVED',
                  'REJECTED',
                  'WITHDRAWN',
                  'ENROLLED',
                ].includes(value),
              )
              .map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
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
            href={`/${locale}/admin/admissions`}
            className="rounded-lg border border-ink/15 px-4 py-2 text-sm text-ink/70"
          >
            {labels.actions.clear}
          </Link>
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-start text-xs uppercase tracking-wide text-ink/60">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.applicationNumber}</th>
              <th className="px-4 py-3 text-start">{labels.fields.student}</th>
              <th className="px-4 py-3 text-start">{labels.fields.branch}</th>
              <th className="px-4 py-3 text-start">{labels.fields.grade}</th>
              <th className="px-4 py-3 text-start">{labels.fields.status}</th>
              <th className="px-4 py-3 text-start">{labels.fields.applicationDate}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((application) => (
              <tr key={application.id} className="border-t border-ink/5">
                <td className="px-4 py-3 font-medium text-brand">
                  <Link href={`/${locale}/admin/admissions/${application.id}`}>
                    {application.applicationNumber}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">
                    {locale === 'ar' ? application.studentNameAr : application.studentNameEn}
                  </div>
                  <div className="text-xs text-ink/50">{application.guardianPhone}</div>
                </td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? application.branchNameAr : application.branchNameEn}
                </td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? application.gradeNameAr : application.gradeNameEn}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">
                    {labels.statuses[application.status as keyof typeof labels.statuses] ??
                      application.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink/65">
                  {application.applicationDate.slice(0, 10)}
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-ink/55">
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
