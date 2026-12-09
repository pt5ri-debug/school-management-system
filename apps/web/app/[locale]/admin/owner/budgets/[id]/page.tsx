import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { getBudget } from '@/lib/owner/budgets';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerBudgetActions } from '@/components/owner/budget-actions';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function OwnerBudgetDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  const budget = await getBudget(context, id);
  const labels = ownerLabels(locale);
  return (
    <OwnerShell
      locale={locale}
      title={`${locale === 'ar' ? budget.nameAr : budget.nameEn} · ${budget.fiscalYear}`}
      subtitle={labels.budgetDetail}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <OwnerStatusPill status={budget.status} />
          <span className="text-sm text-ink/55">
            {locale === 'ar' ? budget.branch.nameAr : budget.branch.nameEn} · v{budget.version} ·{' '}
            {budget.currencyCode}
          </span>
        </div>
        <Link
          href={`/${locale}/admin/owner/budgets`}
          className="rounded-xl border border-ink/15 px-3 py-2 text-sm font-medium"
        >
          {labels.back}
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [labels.approved, budget.totals.approvedMinor],
          [labels.committed, budget.totals.committedMinor],
          [labels.actual, budget.totals.actualMinor],
          [labels.available, budget.totals.availableMinor],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
          >
            <p className="text-sm text-ink/55">{label}</p>
            <p className="mt-2 text-xl font-semibold">{Number(value).toLocaleString(locale)}</p>
          </div>
        ))}
      </div>
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.lineCode}</th>
              <th className="px-4 py-3 text-start">{labels.lineNameEn}</th>
              <th className="px-4 py-3 text-end">{labels.approved}</th>
              <th className="px-4 py-3 text-end">{labels.committed}</th>
              <th className="px-4 py-3 text-end">{labels.actual}</th>
              <th className="px-4 py-3 text-end">{labels.available}</th>
            </tr>
          </thead>
          <tbody>
            {budget.lines.map((line) => (
              <tr key={line.id} className="border-t border-ink/5">
                <td className="px-4 py-3 font-semibold">{line.code}</td>
                <td className="px-4 py-3">{locale === 'ar' ? line.nameAr : line.nameEn}</td>
                <td className="px-4 py-3 text-end">{line.amountMinor.toLocaleString(locale)}</td>
                <td className="px-4 py-3 text-end">{line.committedMinor.toLocaleString(locale)}</td>
                <td className="px-4 py-3 text-end">{line.actualMinor.toLocaleString(locale)}</td>
                <td className="px-4 py-3 text-end font-semibold">
                  {line.availableMinor.toLocaleString(locale)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {access.permissions.budgetManage ? (
        <OwnerBudgetActions
          budgetId={budget.id}
          status={budget.status}
          lines={budget.lines.map((line) => ({
            id: line.id,
            code: line.code,
            nameEn: line.nameEn,
            nameAr: line.nameAr,
            availableMinor: line.availableMinor,
          }))}
          csrfToken={await getServerCsrfToken()}
          labels={labels}
          locale={locale}
        />
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
          <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
            {labels.approvals}
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {budget.approvalRequests.map((request) => (
              <li key={request.id} className="flex items-center justify-between gap-2">
                <Link
                  href={`/${locale}/admin/owner/approvals/${request.id}`}
                  className="font-medium text-brand underline"
                >
                  {request.reference}
                </Link>
                <OwnerStatusPill status={request.status} />
              </li>
            ))}
            {budget.approvalRequests.length === 0 ? (
              <li className="text-ink/50">{labels.noRecords}</li>
            ) : null}
          </ul>
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
          <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
            {labels.transfer}
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {budget.transfers.map((transfer) => (
              <li key={transfer.id} className="flex items-center justify-between gap-2">
                <span>
                  {transfer.amountMinor.toLocaleString(locale)} · {transfer.reason}
                </span>
                <OwnerStatusPill status={transfer.status} />
              </li>
            ))}
            {budget.transfers.length === 0 ? (
              <li className="text-ink/50">{labels.noRecords}</li>
            ) : null}
          </ul>
        </section>
      </div>
    </OwnerShell>
  );
}
