import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listBranches, listEducationalStages } from '@/lib/academic/service';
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

export default async function BranchesPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'branch.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const branches = await listBranches(context);
  const stages = hasPermission(context, 'academic.stage.view')
    ? await listEducationalStages(context)
    : [];
  const search = (first(query.search) ?? '').trim().toLowerCase();
  const filtered = branches.filter(
    (branch) =>
      !search ||
      branch.code.toLowerCase().includes(search) ||
      branch.nameEn.toLowerCase().includes(search) ||
      branch.nameAr.toLowerCase().includes(search),
  );
  const editId = first(query.edit);
  const editing = editId ? branches.find((branch) => branch.id === editId) : undefined;
  const stageOptions = stages.map((stage) => ({
    value: stage.id,
    label: `${locale === 'ar' ? stage.nameAr : stage.nameEn} (${stage.code})`,
  }));
  const baseFields: AcademicFormField[] = [
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    {
      name: 'timeZone',
      label: labels.fields.timeZone,
      type: 'text',
      nullable: true,
      hint: labels.messages.timeZoneHint,
    },
    { name: 'phone', label: labels.fields.phone, type: 'text', nullable: true },
    { name: 'email', label: labels.fields.email, type: 'text', nullable: true },
    { name: 'addressEn', label: labels.fields.addressEn, type: 'text', nullable: true },
    { name: 'addressAr', label: labels.fields.addressAr, type: 'text', nullable: true },
    {
      name: 'stageIds',
      label: labels.fields.stages,
      type: 'multiselect',
      options: stageOptions,
      hint: labels.messages.branchStagesHint,
    },
  ];
  const editFields: AcademicFormField[] = [
    ...baseFields,
    { name: 'isActive', label: labels.messages.active, type: 'checkbox' },
  ];
  const csrfToken = await getServerCsrfToken();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.branchesTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.branchesSubtitle}</p>
      </header>
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink/10 bg-card p-4"
      >
        <label className="flex-1 space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.search}</span>
          <input
            name="search"
            defaultValue={search}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <button type="submit" className="rounded-lg border border-ink/15 px-3 py-2 text-sm">
          {labels.actions.apply}
        </button>
        {search ? (
          <Link href={`/${locale}/admin/branches`} className="text-sm text-brand">
            {labels.actions.clear}
          </Link>
        ) : null}
      </form>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">
          {editing ? labels.actions.edit : labels.actions.create}
        </h3>
        <AcademicForm
          key={editing?.id ?? 'create'}
          endpoint={
            editing
              ? `/api/v1/admin/academic/branches/${editing.id}`
              : '/api/v1/admin/academic/branches'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={editing ? editFields : baseFields}
          initial={
            editing ? { ...editing, stageIds: editing.stages.map((stage) => stage.id) } : undefined
          }
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/branches`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/branches`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.code}</th>
              <th className="px-4 py-3">{labels.fields.nameEn}</th>
              <th className="px-4 py-3">{labels.fields.nameAr}</th>
              <th className="px-4 py-3">{labels.fields.timeZone}</th>
              <th className="px-4 py-3">{labels.fields.stages}</th>
              <th className="px-4 py-3">{labels.fields.sectionsCount}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {filtered.map((branch) => (
              <tr key={branch.id}>
                <td className="px-4 py-3 font-medium text-ink">{branch.code}</td>
                <td className="px-4 py-3">{branch.nameEn}</td>
                <td className="px-4 py-3">{branch.nameAr}</td>
                <td className="px-4 py-3">{branch.timeZone ?? labels.actions.none}</td>
                <td className="px-4 py-3">
                  {branch.stages
                    .map((stage) => (locale === 'ar' ? stage.nameAr : stage.nameEn))
                    .join(', ') || labels.actions.none}
                </td>
                <td className="px-4 py-3">{branch.sectionCount}</td>
                <td className="px-4 py-3">
                  {branch.isActive ? labels.messages.active : labels.messages.inactive}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/${locale}/admin/branches?edit=${branch.id}`} className="text-brand">
                    {labels.actions.edit}
                  </Link>
                </td>
              </tr>
            ))}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-ink/50">
                  {labels.messages.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
