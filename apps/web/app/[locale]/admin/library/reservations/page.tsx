import { listReservations } from '@/lib/library/reservations';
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

export default async function LibraryReservationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.reservationsView]);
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
  const result = await listReservations(context, {
    branchId,
    status: first(query.status),
    pageSize: 100,
  });
  const libraries = options.libraries.filter((library) => library.branchId === branchId);
  const borrowers = options.borrowers.filter((borrower) => borrower.branchId === branchId);

  return (
    <section className="space-y-6">
      <LibraryHeader
        locale={locale}
        dictionary={dictionary}
        context={context}
        active="reservations"
      />
      <LibraryPageHeader title={t.reservationsTitle} subtitle={t.reservationsSubtitle} />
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
            {Object.entries(t.statuses.reservation).map(([status, label]) => (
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
        endpoint="/api/v1/admin/library/reservations"
        csrfToken={csrfToken ?? ''}
        submitLabel={t.actions.reserve}
        successMessage={t.messages.reservationSuccess}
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
            name: 'titleId',
            label: t.labels.title,
            type: 'select',
            required: true,
            options: options.titles.map((title) => ({
              value: title.id,
              label: displayTitle(title, locale),
            })),
          },
          {
            name: 'borrowerId',
            label: t.labels.borrower,
            type: 'select',
            required: true,
            options: borrowers.map((borrower) => ({
              value: borrower.id,
              label: displayBorrower(borrower, locale),
            })),
          },
          { name: 'notes', label: t.labels.notes, type: 'textarea' },
        ]}
      />
      <LibraryTable
        columns={[
          t.labels.title,
          t.labels.borrower,
          t.labels.status,
          t.labels.date,
          t.labels.value,
          t.actions.fulfill,
          t.actions.cancel,
        ]}
        rows={result.items.map((reservation) => [
          displayTitle(reservation.title, locale),
          displayBorrower(reservation.borrower, locale),
          <StatusPill
            key="status"
            label={
              reservation.isExpired
                ? t.statuses.reservation.EXPIRED
                : (t.statuses.reservation[
                    reservation.status as keyof typeof t.statuses.reservation
                  ] ?? reservation.status)
            }
            tone={reservation.isExpired ? 'red' : statusTone(reservation.status)}
          />,
          formatDate(reservation.reservedAt),
          reservation.copy?.barcode ?? '—',
          ['WAITING', 'READY'].includes(reservation.status) ? (
            <LibraryActionButton
              key="fulfill"
              endpoint={`/api/v1/admin/library/reservations/${reservation.id}`}
              label={t.actions.fulfill}
              csrfToken={csrfToken ?? ''}
              body={{ action: 'FULFILL' }}
              tone="green"
              successMessage={t.messages.checkoutSuccess}
            />
          ) : (
            '—'
          ),
          ['WAITING', 'READY'].includes(reservation.status) ? (
            <LibraryActionButton
              key="cancel"
              endpoint={`/api/v1/admin/library/reservations/${reservation.id}`}
              label={t.actions.cancel}
              csrfToken={csrfToken ?? ''}
              body={{ action: 'CANCEL', reason: 'Cancelled by library staff' }}
              tone="red"
              confirmText={t.messages.confirmCancel}
              successMessage={t.messages.saved}
            />
          ) : (
            '—'
          ),
        ])}
        empty={t.messages.noReservations}
      />
    </section>
  );
}
