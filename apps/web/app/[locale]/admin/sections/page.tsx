import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import {
  listAcademicYears,
  listBranches,
  listClassrooms,
  listGrades,
  listSections,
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

export default async function SectionsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'academic.section.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const branchFilter = first(query.branchId) ?? '';
  const yearFilter = first(query.academicYearId) ?? '';
  const gradeFilter = first(query.gradeId) ?? '';
  const statusFilter = first(query.status) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const [branches, years] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    hasPermission(context, 'academic.year.view') ? listAcademicYears(context) : Promise.resolve([]),
  ]);
  const gradeResult = hasPermission(context, 'academic.grade.view')
    ? await listGrades(context, { pageSize: 100 })
    : { items: [] };
  const classroomResult = hasPermission(context, 'academic.classroom.view')
    ? await listClassrooms(context, { pageSize: 100 })
    : { items: [] };
  const result = await listSections(context, {
    search,
    branchId: branchFilter || undefined,
    academicYearId: yearFilter || undefined,
    gradeId: gradeFilter || undefined,
    status: statusFilter || undefined,
    page,
    pageSize: 25,
  });
  const editing = first(query.edit)
    ? result.items.find((section) => section.id === first(query.edit))
    : undefined;
  const branchOptions = branches.map((branch) => ({
    value: branch.id,
    label: `${locale === 'ar' ? branch.nameAr : branch.nameEn} (${branch.code})`,
  }));
  const yearOptions = years.map((year) => ({ value: year.id, label: year.name }));
  const gradeOptions = gradeResult.items.map((grade) => ({
    value: grade.id,
    label: `${locale === 'ar' ? grade.stageNameAr : grade.stageNameEn} / ${locale === 'ar' ? grade.nameAr : grade.nameEn}`,
  }));
  const classroomOptions = classroomResult.items.map((room) => ({
    value: room.id,
    label: `${room.code} — ${locale === 'ar' ? room.nameAr : room.nameEn}`,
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
      name: 'gradeId',
      label: labels.fields.grade,
      type: 'select',
      required: true,
      options: gradeOptions,
    },
    {
      name: 'classroomId',
      label: labels.fields.classroom,
      type: 'select',
      nullable: true,
      options: classroomOptions,
    },
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    {
      name: 'capacity',
      label: labels.fields.capacity,
      type: 'number',
      required: true,
      min: 1,
      hint: labels.messages.capacityHint,
    },
  ];
  const editFields: AcademicFormField[] = [
    ...createFields.filter(
      (field) => !['branchId', 'academicYearId', 'gradeId'].includes(field.name),
    ),
    {
      name: 'status',
      label: labels.fields.status,
      type: 'select',
      options: [
        { value: 'ACTIVE', label: labels.messages.active },
        { value: 'INACTIVE', label: labels.messages.inactive },
        { value: 'CLOSED', label: labels.messages.closed },
      ],
    },
  ];
  const csrfToken = await getServerCsrfToken();
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (branchFilter) params.set('branchId', branchFilter);
    if (yearFilter) params.set('academicYearId', yearFilter);
    if (gradeFilter) params.set('gradeId', gradeFilter);
    if (statusFilter) params.set('status', statusFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/sections?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.sectionsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.sectionsSubtitle}</p>
      </header>
      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-2 lg:grid-cols-6"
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
          <span className="block font-medium text-ink">{labels.fields.academicYear}</span>
          <select
            name="academicYearId"
            defaultValue={yearFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allYears}</option>
            {yearOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.grade}</span>
          <select
            name="gradeId"
            defaultValue={gradeFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allGrades}</option>
            {gradeOptions.map((option) => (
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
            <option value="ACTIVE">{labels.messages.active}</option>
            <option value="INACTIVE">{labels.messages.inactive}</option>
            <option value="CLOSED">{labels.messages.closed}</option>
          </select>
        </label>
        <div className="flex items-end gap-3">
          <button type="submit" className="rounded-lg border border-ink/15 px-3 py-2 text-sm">
            {labels.actions.apply}
          </button>
          <Link href={`/${locale}/admin/sections`} className="text-sm text-brand">
            {labels.actions.clear}
          </Link>
        </div>
      </form>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">
          {editing ? labels.actions.edit : labels.actions.create}
        </h3>
        <AcademicForm
          key={editing?.id ?? 'create'}
          endpoint={
            editing
              ? `/api/v1/admin/academic/sections/${editing.id}`
              : '/api/v1/admin/academic/sections'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={editing ? editFields : createFields}
          initial={editing}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/sections`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/sections`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.branch}</th>
              <th className="px-4 py-3">{labels.fields.academicYear}</th>
              <th className="px-4 py-3">{labels.fields.stage}</th>
              <th className="px-4 py-3">{labels.fields.grade}</th>
              <th className="px-4 py-3">{labels.fields.code}</th>
              <th className="px-4 py-3">{labels.fields.nameEn}</th>
              <th className="px-4 py-3">{labels.fields.nameAr}</th>
              <th className="px-4 py-3">{labels.fields.capacity}</th>
              <th className="px-4 py-3">{labels.fields.enrolled}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {result.items.map((section) => (
              <tr key={section.id}>
                <td className="px-4 py-3">
                  {locale === 'ar' ? section.branchNameAr : section.branchNameEn}
                </td>
                <td className="px-4 py-3">{section.academicYearName}</td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? section.stageNameAr : section.stageNameEn}
                </td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? section.gradeNameAr : section.gradeNameEn}
                </td>
                <td className="px-4 py-3 font-medium text-ink">{section.code}</td>
                <td className="px-4 py-3">{section.nameEn}</td>
                <td className="px-4 py-3">{section.nameAr}</td>
                <td className="px-4 py-3">{section.capacity}</td>
                <td className="px-4 py-3">{section.enrolledCount}</td>
                <td className="px-4 py-3">{section.status}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/${locale}/admin/sections?edit=${section.id}`}
                      className="text-brand"
                    >
                      {labels.actions.edit}
                    </Link>
                    {section.status !== 'CLOSED' &&
                    hasPermission(context, 'academic.section.archive') ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/academic/sections/${section.id}/archive`}
                        csrfToken={csrfToken}
                        label={labels.actions.archiveSection}
                        confirmMessage={labels.messages.confirmArchive}
                        variant="danger"
                      />
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-6 text-center text-ink/50">
                  {labels.messages.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
      <div className="flex items-center justify-between text-sm text-ink/65">
        <span>
          {labels.messages.showing} {result.items.length} {labels.messages.of} {result.total}
        </span>
        <div className="flex gap-3">
          {result.page > 1 ? (
            <Link href={pageHref(result.page - 1)} className="text-brand">
              {labels.actions.previous}
            </Link>
          ) : null}
          {result.page < result.totalPages ? (
            <Link href={pageHref(result.page + 1)} className="text-brand">
              {labels.actions.next}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
