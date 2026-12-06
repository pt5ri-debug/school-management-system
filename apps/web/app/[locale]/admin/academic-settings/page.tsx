import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { getAcademicSettings, listBranches } from '@/lib/academic/service';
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

export default async function AcademicSettingsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (
    !hasPermission(context, 'academic.settings.manage') ||
    !hasPermission(context, 'academic.calendar.view') ||
    !hasPermission(context, 'branch.view')
  ) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const branches = await listBranches(context);
  if (branches.length === 0) {
    return (
      <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">{labels.messages.noData}</p>
    );
  }
  const requestedBranchId = first(query.branchId);
  const selectedBranch = branches.find((branch) => branch.id === requestedBranchId) ?? branches[0]!;
  const settings = await getAcademicSettings(context, selectedBranch.id);
  const branchOptions = branches.map((branch) => ({
    value: branch.id,
    label: `${locale === 'ar' ? branch.nameAr : branch.nameEn} (${branch.code})`,
  }));
  const dayOptions = Object.entries(labels.days).map(([value, label]) => ({ value, label }));
  const fields: AcademicFormField[] = [
    {
      name: 'branchId',
      label: labels.fields.branch,
      type: 'select',
      required: true,
      options: branchOptions,
    },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', nullable: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', nullable: true },
    {
      name: 'workingDays',
      label: labels.fields.workingDays,
      type: 'multiselect',
      options: dayOptions,
      hint: labels.messages.workingDaysHint,
    },
  ];
  const csrfToken = await getServerCsrfToken();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.settingsTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.settingsSubtitle}</p>
      </header>
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink/10 bg-card p-4"
      >
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.fields.branch}</span>
          <select
            name="branchId"
            defaultValue={selectedBranch.id}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            {branchOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-lg border border-ink/15 px-3 py-2 text-sm">
          {labels.actions.apply}
        </button>
        <span className="text-sm text-ink/60">
          {settings.configured ? labels.messages.configured : labels.messages.notConfigured}
        </span>
      </form>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">
          {selectedBranch.nameEn} / {selectedBranch.nameAr}
        </h3>
        <AcademicForm
          key={selectedBranch.id}
          endpoint="/api/v1/admin/academic/settings"
          method="PUT"
          csrfToken={csrfToken}
          fields={fields}
          initial={{
            branchId: selectedBranch.id,
            nameEn: settings.calendarNameEn,
            nameAr: settings.calendarNameAr,
            workingDays: settings.workingDays.map(String),
          }}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={labels.actions.save}
          onDoneHref={`/${locale}/admin/academic-settings?branchId=${selectedBranch.id}`}
        />
      </section>
    </div>
  );
}
