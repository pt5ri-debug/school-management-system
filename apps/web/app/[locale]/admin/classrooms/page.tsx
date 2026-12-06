import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listBranches, listClassrooms } from '@/lib/academic/service';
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

export default async function ClassroomsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'academic.classroom.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const branchFilter = first(query.branchId) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const branches = hasPermission(context, 'branch.view') ? await listBranches(context) : [];
  const result = await listClassrooms(context, {
    search,
    branchId: branchFilter || undefined,
    page,
    pageSize: 25,
  });
  const editing = first(query.edit)
    ? result.items.find((room) => room.id === first(query.edit))
    : undefined;
  const branchOptions = branches.map((branch) => ({
    value: branch.id,
    label: `${locale === 'ar' ? branch.nameAr : branch.nameEn} (${branch.code})`,
  }));
  const createFields: AcademicFormField[] = [
    {
      name: 'branchId',
      label: labels.fields.branch,
      type: 'select',
      required: true,
      options: branchOptions,
    },
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    { name: 'capacity', label: labels.fields.capacity, type: 'number', min: 1, nullable: true },
  ];
  const editFields: AcademicFormField[] = [
    ...createFields.filter((field) => field.name !== 'branchId'),
    { name: 'isActive', label: labels.messages.active, type: 'checkbox' },
  ];
  const csrfToken = await getServerCsrfToken();
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (branchFilter) params.set('branchId', branchFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/classrooms?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.classroomsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.classroomsSubtitle}</p>
      </header>
      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 sm:grid-cols-3"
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
        <div className="flex items-end gap-3">
          <button type="submit" className="rounded-lg border border-ink/15 px-3 py-2 text-sm">
            {labels.actions.apply}
          </button>
          <Link href={`/${locale}/admin/classrooms`} className="text-sm text-brand">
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
              ? `/api/v1/admin/academic/classrooms/${editing.id}`
              : '/api/v1/admin/academic/classrooms'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={editing ? editFields : createFields}
          initial={editing}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/classrooms`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/classrooms`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.branch}</th>
              <th className="px-4 py-3">{labels.fields.code}</th>
              <th className="px-4 py-3">{labels.fields.nameEn}</th>
              <th className="px-4 py-3">{labels.fields.nameAr}</th>
              <th className="px-4 py-3">{labels.fields.capacity}</th>
              <th className="px-4 py-3">{labels.fields.sectionsCount}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {result.items.map((room) => (
              <tr key={room.id}>
                <td className="px-4 py-3">
                  {locale === 'ar' ? room.branchNameAr : room.branchNameEn}
                </td>
                <td className="px-4 py-3 font-medium text-ink">{room.code}</td>
                <td className="px-4 py-3">{room.nameEn}</td>
                <td className="px-4 py-3">{room.nameAr}</td>
                <td className="px-4 py-3">{room.capacity ?? labels.actions.none}</td>
                <td className="px-4 py-3">{room.sectionCount}</td>
                <td className="px-4 py-3">
                  {room.isActive ? labels.messages.active : labels.messages.inactive}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/${locale}/admin/classrooms?edit=${room.id}`} className="text-brand">
                    {labels.actions.edit}
                  </Link>
                </td>
              </tr>
            ))}
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-ink/50">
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
