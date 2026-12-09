import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { getOwnerOversight } from '@/lib/owner/oversight';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ fiscalYear?: string }>;
};

export default async function OwnerOversightPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access || !access.permissions.oversightView) return <OwnerAccessDenied locale={locale} />;
  const query = await searchParams;
  const data = await getOwnerOversight(
    context,
    query.fiscalYear ? Number(query.fiscalYear) : undefined,
  );
  const labels = ownerLabels(locale);
  const cards = [
    [labels.pending, data.approvals.pending],
    [labels.approved, data.approvals.approved],
    [labels.rejected, data.approvals.rejected],
    [labels.delayed, data.approvals.delayed],
    [labels.inExecution, data.approvals.inExecution],
    [labels.completed, data.approvals.completed],
  ] as const;
  return (
    <OwnerShell locale={locale} title={labels.oversight} subtitle={labels.subtitle}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" className="flex items-end gap-2 text-sm">
          <label>
            {labels.fiscalYear}
            <input
              name="fiscalYear"
              type="number"
              defaultValue={data.fiscalYear}
              className="mt-1 block w-32 rounded-lg border border-ink/15 px-3 py-2"
            />
          </label>
          <button type="submit" className="rounded-xl border border-ink/15 px-4 py-2 font-semibold">
            {labels.filter}
          </button>
        </form>
        {access.permissions.reportView ? (
          <a
            href={`/api/v1/admin/owner/reports/oversight/export?fiscalYear=${data.fiscalYear}`}
            className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold"
          >
            {labels.export}
          </a>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
            <p className="text-sm text-ink/55">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value.toLocaleString(locale)}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
          <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
            {labels.recentPending}
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {data.approvals.recentPending.map((request) => (
              <li key={request.id} className="flex items-center justify-between gap-2">
                <Link
                  href={`/${locale}/admin/owner/approvals/${request.id}`}
                  className="font-medium text-brand underline"
                >
                  {request.reference}
                </Link>
                <span className="text-ink/55">
                  {locale === 'ar' ? request.category.nameAr : request.category.nameEn}
                </span>
                <OwnerStatusPill status={request.status} />
              </li>
            ))}
            {data.approvals.recentPending.length === 0 ? (
              <li className="text-ink/50">{labels.noRecords}</li>
            ) : null}
          </ul>
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
          <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
            {labels.oversightSummary}
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-ink/50">{labels.byModule}</dt>
              <dd className="font-medium">
                {Object.entries(data.approvals.byModule)
                  .map(([key, value]) => `${key}: ${value}`)
                  .join(' · ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.completionRate}</dt>
              <dd className="font-medium">{data.decisions.completionRate}%</dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.overdue}</dt>
              <dd className="font-medium">{data.decisions.overdue}</dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.activeDelegations}</dt>
              <dd className="font-medium">{data.delegations.active}</dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.operationalExceptions}</dt>
              <dd className="font-medium">{data.operationalExceptions}</dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.available}</dt>
              <dd className="font-medium">{data.budgets.availableMinor.toLocaleString(locale)}</dd>
            </div>
          </dl>
        </section>
      </div>
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.branch}</th>
              <th className="px-4 py-3 text-end">{labels.approved}</th>
              <th className="px-4 py-3 text-end">{labels.committed}</th>
              <th className="px-4 py-3 text-end">{labels.actual}</th>
              <th className="px-4 py-3 text-end">{labels.available}</th>
            </tr>
          </thead>
          <tbody>
            {data.budgets.byBranch.map((row) => (
              <tr key={row.branch.id} className="border-t border-ink/5">
                <td className="px-4 py-3">
                  {locale === 'ar' ? row.branch.nameAr : row.branch.nameEn}
                </td>
                <td className="px-4 py-3 text-end">{row.approvedMinor.toLocaleString(locale)}</td>
                <td className="px-4 py-3 text-end">{row.committedMinor.toLocaleString(locale)}</td>
                <td className="px-4 py-3 text-end">{row.actualMinor.toLocaleString(locale)}</td>
                <td className="px-4 py-3 text-end">{row.availableMinor.toLocaleString(locale)}</td>
              </tr>
            ))}
            {data.budgets.byBranch.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink/50">
                  {labels.noRecords}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </OwnerShell>
  );
}
