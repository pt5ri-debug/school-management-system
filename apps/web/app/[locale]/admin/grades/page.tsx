import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listEducationalStages, listGrades } from '@/lib/academic/service';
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

export default async function GradesPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'academic.grade.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const stageFilter = first(query.stageId) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const stages = hasPermission(context, 'academic.stage.view')
    ? await listEducationalStages(context)
    : [];
  const result = await listGrades(context, {
    search,
    stageId: stageFilter || undefined,
    page,
    pageSize: 25,
  });
  const editing = first(query.edit)
    ? result.items.find((grade) => grade.id === first(query.edit))
    : undefined;
  const stageOptions = stages.map((stage) => ({
    value: stage.id,
    label: `${locale === 'ar' ? stage.nameAr : stage.nameEn} (${stage.code})`,
  }));
  const fields: AcademicFormField[] = [
    {
      name: 'stageId',
      label: labels.fields.stage,
      type: 'select',
      required: true,
      options: stageOptions,
    },
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    { name: 'displayOrder', label: labels.fields.displayOrder, type: 'number', min: 0 },
    { name: 'isActive', label: labels.messages.active, type: 'checkbox' },
  ];
  const csrfToken = await getServerCsrfToken();
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (stageFilter) params.set('stageId', stageFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/grades?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.gradesTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.gradesSubtitle}</p>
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
          <span className="block font-medium text-ink">{labels.fields.stage}</span>
          <select
            name="stageId"
            defaultValue={stageFilter}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">{labels.fields.allStages}</option>
            {stageOptions.map((option) => (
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
          <Link href={`/${locale}/admin/grades`} className="text-sm text-brand">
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
              ? `/api/v1/admin/academic/grades/${editing.id}`
              : '/api/v1/admin/academic/grades'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={fields}
          initial={editing}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/grades`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/grades`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.stage}</th>
              <th className="px-4 py-3">{labels.fields.code}</th>
              <th className="px-4 py-3">{labels.fields.nameEn}</th>
              <th className="px-4 py-3">{labels.fields.nameAr}</th>
              <th className="px-4 py-3">{labels.fields.displayOrder}</th>
              <th className="px-4 py-3">{labels.fields.sectionsCount}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {result.items.map((grade) => (
              <tr key={grade.id}>
                <td className="px-4 py-3">
                  {locale === 'ar' ? grade.stageNameAr : grade.stageNameEn}
                </td>
                <td className="px-4 py-3 font-medium text-ink">{grade.code}</td>
                <td className="px-4 py-3">{grade.nameEn}</td>
                <td className="px-4 py-3">{grade.nameAr}</td>
                <td className="px-4 py-3">{grade.displayOrder}</td>
                <td className="px-4 py-3">{grade.sectionCount}</td>
                <td className="px-4 py-3">
                  {grade.isActive ? labels.messages.active : labels.messages.inactive}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/${locale}/admin/grades?edit=${grade.id}`} className="text-brand">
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
