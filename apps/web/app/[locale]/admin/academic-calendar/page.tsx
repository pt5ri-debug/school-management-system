import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicActionButton } from '@/components/academic/academic-action-button';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listAcademicYears, listBranches, listCalendarEvents } from '@/lib/academic/service';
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

export default async function AcademicCalendarPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'academic.calendar.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const search = first(query.search) ?? '';
  const branchFilter = first(query.branchId) ?? '';
  const yearFilter = first(query.academicYearId) ?? '';
  const page = Number(first(query.page) ?? '1') || 1;
  const [branches, years] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    hasPermission(context, 'academic.year.view') ? listAcademicYears(context) : Promise.resolve([]),
  ]);
  const result = await listCalendarEvents(context, {
    search,
    branchId: branchFilter || undefined,
    academicYearId: yearFilter || undefined,
    page,
    pageSize: 25,
  });
  const editing = first(query.edit)
    ? result.items.find((event) => event.id === first(query.edit))
    : undefined;
  const branchOptions = branches.map((branch) => ({
    value: branch.id,
    label: `${locale === 'ar' ? branch.nameAr : branch.nameEn} (${branch.code})`,
  }));
  const yearOptions = years.map((year) => ({ value: year.id, label: year.name }));
  const eventTypeOptions = Object.entries(labels.eventTypes).map(([value, label]) => ({
    value,
    label,
  }));
  const fields: AcademicFormField[] = [
    {
      name: 'branchId',
      label: labels.fields.branch,
      type: 'select',
      nullable: true,
      options: branchOptions,
      hint: labels.fields.organizationWide,
    },
    {
      name: 'academicYearId',
      label: labels.fields.academicYear,
      type: 'select',
      nullable: true,
      options: yearOptions,
    },
    { name: 'titleEn', label: labels.fields.titleEn, type: 'text', required: true },
    { name: 'titleAr', label: labels.fields.titleAr, type: 'text', required: true },
    {
      name: 'eventType',
      label: labels.fields.eventType,
      type: 'select',
      required: true,
      options: eventTypeOptions,
    },
    { name: 'startsOn', label: labels.fields.startDate, type: 'date', required: true },
    { name: 'endsOn', label: labels.fields.endDate, type: 'date', required: true },
    { name: 'descriptionEn', label: labels.fields.descriptionEn, type: 'textarea', nullable: true },
    { name: 'descriptionAr', label: labels.fields.descriptionAr, type: 'textarea', nullable: true },
    { name: 'isActive', label: labels.messages.active, type: 'checkbox' },
  ];
  const csrfToken = await getServerCsrfToken();
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (branchFilter) params.set('branchId', branchFilter);
    if (yearFilter) params.set('academicYearId', yearFilter);
    params.set('page', String(nextPage));
    return `/${locale}/admin/academic-calendar?${params.toString()}`;
  };
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.calendarTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.calendarSubtitle}</p>
      </header>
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
        <div className="flex items-end gap-3">
          <button type="submit" className="rounded-lg border border-ink/15 px-3 py-2 text-sm">
            {labels.actions.apply}
          </button>
          <Link href={`/${locale}/admin/academic-calendar`} className="text-sm text-brand">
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
              ? `/api/v1/admin/academic/calendar/${editing.id}`
              : '/api/v1/admin/academic/calendar'
          }
          method={editing ? 'PATCH' : 'POST'}
          csrfToken={csrfToken}
          fields={fields}
          initial={editing}
          labels={{ ...labels.actions, ...labels.messages }}
          submitLabel={editing ? labels.actions.save : labels.actions.create}
          onDoneHref={`/${locale}/admin/academic-calendar`}
        />
        {editing ? (
          <Link href={`/${locale}/admin/academic-calendar`} className="text-sm text-brand">
            {labels.actions.cancel}
          </Link>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.scope}</th>
              <th className="px-4 py-3">{labels.fields.titleEn}</th>
              <th className="px-4 py-3">{labels.fields.titleAr}</th>
              <th className="px-4 py-3">{labels.fields.eventType}</th>
              <th className="px-4 py-3">{labels.fields.startDate}</th>
              <th className="px-4 py-3">{labels.fields.endDate}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {result.items.map((event) => (
              <tr key={event.id}>
                <td className="px-4 py-3">
                  {event.branchNameEn
                    ? locale === 'ar'
                      ? event.branchNameAr
                      : event.branchNameEn
                    : labels.fields.organizationWide}
                </td>
                <td className="px-4 py-3 font-medium text-ink">{event.titleEn}</td>
                <td className="px-4 py-3">{event.titleAr}</td>
                <td className="px-4 py-3">
                  {labels.eventTypes[event.eventType as keyof typeof labels.eventTypes] ??
                    event.eventType}
                </td>
                <td className="px-4 py-3">{event.startsOn.slice(0, 10)}</td>
                <td className="px-4 py-3">{event.endsOn.slice(0, 10)}</td>
                <td className="px-4 py-3">
                  {event.isActive ? labels.messages.active : labels.messages.inactive}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/${locale}/admin/academic-calendar?edit=${event.id}`}
                      className="text-brand"
                    >
                      {labels.actions.edit}
                    </Link>
                    {event.isActive && hasPermission(context, 'academic.calendar.archive') ? (
                      <AcademicActionButton
                        endpoint={`/api/v1/admin/academic/calendar/${event.id}/archive`}
                        csrfToken={csrfToken}
                        label={labels.actions.archiveEvent}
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
