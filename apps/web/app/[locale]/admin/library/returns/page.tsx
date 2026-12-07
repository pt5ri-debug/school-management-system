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
import { LibraryActionButton } from '@/components/library/library-client';
import {
  LibraryHeader,
  LibraryPageHeader,
  LibraryTable,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryReturnsPage({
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
  const result = await listLoans(context, { branchId, status: 'ACTIVE', pageSize: 100 });

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="returns" />
      <LibraryPageHeader title={t.returnsTitle} subtitle={t.returnsSubtitle} />
      <form method="get" className="flex items-end gap-2">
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
        <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
          {t.actions.search}
        </button>
      </form>
      <LibraryTable
        columns={[
          t.labels.loan,
          t.labels.title,
          t.labels.borrower,
          t.labels.dueAt,
          t.labels.status,
          t.actions.return,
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
          <LibraryActionButton
            key="return"
            endpoint={`/api/v1/admin/library/loans/${loan.id}/return`}
            label={t.actions.return}
            csrfToken={csrfToken ?? ''}
            body={{ condition: 'GOOD' }}
            tone="green"
            confirmText={t.messages.confirmReturn}
            successMessage={t.messages.returnSuccess}
          />,
        ])}
        empty={t.messages.noLoans}
      />
    </section>
  );
}
