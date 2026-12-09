import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { listBudgets } from '@/lib/owner/budgets';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; status?: string; fiscalYear?: string }>;
};

export default async function OwnerBudgetsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  const query = await searchParams;
  const page = Math.max(1, Number(query.page ?? '1') || 1);
  const result = await listBudgets(context, {
    page,
    pageSize: 25,
    status: query.status || undefined,
    fiscalYear: query.fiscalYear ? Number(query.fiscalYear) : undefined,
  });
  return (
    <OwnerShell locale={locale} title={labels.budgets} subtitle={labels.subtitle}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
          <label>
            {labels.fiscalYear}
            <input
              name="fiscalYear"
              type="number"
              defaultValue={query.fiscalYear ?? ''}
              className="mt-1 block w-32 rounded-lg border border-ink/15 px-3 py-2"
            />
          </label>
          <label>
            {labels.status}
            <select
              name="status"
              defaultValue={query.status ?? ''}
              className="mt-1 block rounded-lg border border-ink/15 px-3 py-2"
            >
              <option value="">{labels.all}</option>
              {['DRAFT', 'PENDING_OWNER', 'APPROVED', 'SUPERSEDED', 'CANCELLED'].map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-xl border border-ink/15 px-4 py-2 font-semibold">
            {labels.filter}
          </button>
        </form>
        {access.permissions.budgetManage ? (
          <Link
            href={`/${locale}/admin/owner/budgets/new`}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.addBudget}
          </Link>
        ) : null}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fiscalYear}</th>
              <th className="px-4 py-3 text-start">{labels.branch}</th>
              <th className="px-4 py-3 text-start">{labels.version}</th>
              <th className="px-4 py-3 text-end">{labels.total}</th>
              <th className="px-4 py-3 text-start">{labels.currency}</th>
              <th className="px-4 py-3 text-start">{labels.status}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ink/50">
                  {labels.noRecords}
                </td>
              </tr>
            ) : (
              result.items.map((budget) => (
                <tr key={budget.id} className="border-t border-ink/5">
                  <td className="px-4 py-3">
                    <Link
                      href={`/${locale}/admin/owner/budgets/${budget.id}`}
                      className="font-semibold text-brand underline"
                    >
                      {budget.fiscalYear}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {locale === 'ar' ? budget.branch.nameAr : budget.branch.nameEn}
                  </td>
                  <td className="px-4 py-3">v{budget.version}</td>
                  <td className="px-4 py-3 text-end">
                    {budget.totalAmountMinor.toLocaleString(locale)}
                  </td>
                  <td className="px-4 py-3">{budget.currencyCode}</td>
                  <td className="px-4 py-3">
                    <OwnerStatusPill status={budget.status} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </OwnerShell>
  );
}
