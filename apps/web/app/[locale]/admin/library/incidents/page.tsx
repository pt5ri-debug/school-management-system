import { listCopies } from '@/lib/library/copies';
import { listIncidents } from '@/lib/library/incidents';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import {
  displayBorrower,
  displayTitle,
  first,
  formatDate,
  statusTone,
} from '@/lib/library/page-utils';
import { LibraryActionButton, LibraryActionForm } from '@/components/library/library-client';
import {
  LibraryHeader,
  LibraryPageHeader,
  LibraryTable,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryIncidentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.incidentsView]);
  if (!auth.allowed)
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.library.messages.forbidden}
      </p>
    );
  const { locale, context, dictionary, csrfToken } = auth;
  const t = dictionary.admin.library;
  const query = await searchParams;
  const options = await getLibraryPageOptions(context);
  const branchId = first(query.branchId) ?? options.branches[0]?.id;
  if (!branchId) return <p className="p-6 text-sm text-slate-600">{t.messages.selectBranch}</p>;
  const [result, copies] = await Promise.all([
    listIncidents(context, {
      branchId,
      status: first(query.status),
      type: first(query.type),
      pageSize: 100,
    }),
    listCopies(context, { branchId, pageSize: 200 }),
  ]);
  const libraries = options.libraries.filter((library) => library.branchId === branchId);
  const borrowers = options.borrowers.filter((borrower) => borrower.branchId === branchId);

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="incidents" />
      <LibraryPageHeader title={t.incidentsTitle} subtitle={t.incidentsSubtitle} />
      <form
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4"
      >
        <label className="text-xs font-medium text-slate-600">
          {t.labels.branch}
          <select
            name="branchId"
            defaultValue={branchId}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {locale === 'ar' ? branch.nameAr : branch.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.labels.status}
          <select
            name="status"
            defaultValue={first(query.status) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {Object.entries(t.statuses.incident).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
          {t.actions.search}
        </button>
      </form>
      <LibraryActionForm
        endpoint="/api/v1/admin/library/incidents"
        csrfToken={csrfToken ?? ''}
        submitLabel={t.actions.reportIncident}
        successMessage={t.messages.incidentSuccess}
        hidden={{ branchId }}
        columns={3}
        fields={[
          {
            name: 'libraryId',
            label: t.labels.library,
            type: 'select',
            required: true,
            options: libraries.map((library) => ({
              value: library.id,
              label: locale === 'ar' ? library.nameAr : library.nameEn,
            })),
          },
          {
            name: 'copyId',
            label: t.labels.copy,
            type: 'select',
            required: true,
            options: copies.items.map((copy) => ({
              value: copy.id,
              label: `${copy.barcode} — ${displayTitle(copy.title, locale)}`,
            })),
          },
          {
            name: 'borrowerId',
            label: t.labels.borrower,
            type: 'select',
            options: borrowers.map((borrower) => ({
              value: borrower.id,
              label: displayBorrower(borrower, locale),
            })),
          },
          {
            name: 'type',
            label: t.labels.type,
            type: 'select',
            required: true,
            defaultValue: 'DAMAGED',
            options: [
              { value: 'LOST', label: t.statuses.copy.LOST },
              { value: 'DAMAGED', label: t.statuses.copy.DAMAGED },
              { value: 'OVERDUE', label: t.statuses.loan.OVERDUE },
              { value: 'OTHER', label: t.labels.other },
            ],
          },
          { name: 'description', label: t.labels.notes, type: 'textarea', required: true },
          { name: 'chargeAmountMinor', label: t.labels.chargeAmountMinor, type: 'number' },
          { name: 'createCharge', label: t.labels.charge, type: 'checkbox' },
        ]}
      />
      <LibraryTable
        columns={[
          t.labels.incident,
          t.labels.title,
          t.labels.borrower,
          t.labels.type,
          t.labels.status,
          t.labels.date,
          t.actions.resolve,
          t.actions.waive,
        ]}
        rows={result.items.map((incident) => [
          <span key="id" className="font-mono text-xs">
            {incident.id.slice(0, 8)}
          </span>,
          displayTitle(incident.copy.title, locale),
          incident.borrower ? displayBorrower(incident.borrower, locale) : '—',
          incident.type,
          <StatusPill
            key="status"
            label={
              t.statuses.incident[incident.status as keyof typeof t.statuses.incident] ??
              incident.status
            }
            tone={statusTone(incident.status)}
          />,
          formatDate(incident.reportedAt),
          ['OPEN', 'INVESTIGATING'].includes(incident.status) ? (
            <LibraryActionButton
              key="resolve"
              endpoint={`/api/v1/admin/library/incidents/${incident.id}`}
              label={t.actions.resolve}
              csrfToken={csrfToken ?? ''}
              body={{ action: 'RESOLVE', resolution: 'Resolved by library staff' }}
              tone="green"
              successMessage={t.messages.incidentSuccess}
            />
          ) : (
            '—'
          ),
          ['OPEN', 'INVESTIGATING'].includes(incident.status) ? (
            <LibraryActionButton
              key="waive"
              endpoint={`/api/v1/admin/library/incidents/${incident.id}`}
              label={t.actions.waive}
              csrfToken={csrfToken ?? ''}
              body={{ action: 'WAIVE', resolution: 'Waived by library staff' }}
              tone="amber"
              successMessage={t.messages.incidentSuccess}
            />
          ) : (
            '—'
          ),
        ])}
        empty={t.messages.noIncidents}
      />
    </section>
  );
}
