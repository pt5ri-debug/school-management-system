import { listLoans } from '@/lib/library/circulation';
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

export default async function LibraryLoansPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.loansView]);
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
  const result = await listLoans(context, {
    branchId,
    status: first(query.status),
    q: first(query.q),
    pageSize: 100,
  });
  const libraries = options.libraries.filter((library) => library.branchId === branchId);
  const borrowers = options.borrowers.filter((borrower) => borrower.branchId === branchId);
  const copies = options.copies.filter((copy) => copy.branchId === branchId);

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="loans" />
      <LibraryPageHeader title={t.loansTitle} subtitle={t.loansSubtitle} />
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
          {t.labels.q}
          <input
            name="q"
            defaultValue={first(query.q) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.labels.status}
          <select
            name="status"
            defaultValue={first(query.status) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {Object.entries(t.statuses.loan).map(([status, label]) => (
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
        endpoint="/api/v1/admin/library/loans"
        csrfToken={csrfToken ?? ''}
        submitLabel={t.actions.checkout}
        successMessage={t.messages.checkoutSuccess}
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
            name: 'borrowerId',
            label: t.labels.borrower,
            type: 'select',
            required: true,
            options: borrowers.map((borrower) => ({
              value: borrower.id,
              label: displayBorrower(borrower, locale),
            })),
          },
          {
            name: 'copyId',
            label: t.labels.copy,
            type: 'select',
            required: true,
            options: copies.map((copy) => ({
              value: copy.id,
              label: `${copy.barcode} — ${displayTitle(copy.title, locale)}`,
            })),
          },
          { name: 'dueAt', label: t.labels.dueAt, type: 'date' },
          { name: 'notes', label: t.labels.notes, type: 'textarea' },
        ]}
      />
      <LibraryTable
        columns={[
          t.labels.loan,
          t.labels.title,
          t.labels.borrower,
          t.labels.dueAt,
          t.labels.status,
          t.actions.return,
          t.actions.renew,
        ]}
        rows={result.items.map((loan) => [
          <span key="loan" className="font-mono text-xs">
            {loan.loanNumber}
          </span>,
          displayTitle(loan.copy.title, locale),
          displayBorrower(loan.borrower, locale),
          formatDate(loan.dueAt),
          <StatusPill
            key="status"
            label={
              loan.isOverdue
                ? t.statuses.loan.OVERDUE
                : (t.statuses.loan[loan.status as keyof typeof t.statuses.loan] ?? loan.status)
            }
            tone={loan.isOverdue ? 'red' : statusTone(loan.status)}
          />,
          loan.status === 'ACTIVE' ? (
            <LibraryActionButton
              key="return"
              endpoint={`/api/v1/admin/library/loans/${loan.id}/return`}
              label={t.actions.return}
              csrfToken={csrfToken ?? ''}
              body={{ condition: 'GOOD' }}
              tone="green"
              confirmText={t.messages.confirmReturn}
              successMessage={t.messages.returnSuccess}
            />
          ) : (
            '—'
          ),
          loan.status === 'ACTIVE' ? (
            <LibraryActionButton
              key="renew"
              endpoint={`/api/v1/admin/library/loans/${loan.id}/renew`}
              label={t.actions.renew}
              csrfToken={csrfToken ?? ''}
              body={{}}
              tone="amber"
              successMessage={t.messages.renewSuccess}
            />
          ) : (
            '—'
          ),
        ])}
        empty={t.messages.noLoans}
      />
    </section>
  );
}
