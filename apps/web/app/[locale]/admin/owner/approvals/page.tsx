import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { listApprovalRequests } from '@/lib/owner/approvals';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; status?: string; q?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).dashboard.ownerTitle };
}

export default async function OwnerApprovalsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  const query = await searchParams;
  const page = Math.max(1, Number(query.page ?? '1') || 1);
  const result = await listApprovalRequests(context, {
    page,
    pageSize: 25,
    status: query.status || undefined,
    q: query.q || undefined,
  });
  const baseQuery = new URLSearchParams();
  if (query.status) baseQuery.set('status', query.status);
  if (query.q) baseQuery.set('q', query.q);
  const pageHref = (target: number) => {
    const next = new URLSearchParams(baseQuery);
    next.set('page', String(target));
    return `/${locale}/admin/owner/approvals?${next.toString()}`;
  };
  return (
    <OwnerShell locale={locale} title={labels.title} subtitle={labels.subtitle}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
          <label>
            {labels.status}
            <select
              name="status"
              defaultValue={query.status ?? ''}
              className="mt-1 block rounded-lg border border-ink/15 px-3 py-2"
            >
              <option value="">{labels.all}</option>
              {[
                'DRAFT',
                'PENDING_OWNER',
                'APPROVED',
                'REJECTED',
                'RETURNED_FOR_CORRECTION',
                'IN_EXECUTION',
                'COMPLETED',
                'CANCELLED',
              ].map((status) => (
                <option key={status} value={status}>
                  {status.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label>
            {labels.search}
            <input
              name="q"
              defaultValue={query.q ?? ''}
              className="mt-1 block rounded-lg border border-ink/15 px-3 py-2"
            />
          </label>
          <button type="submit" className="rounded-xl border border-ink/15 px-4 py-2 font-semibold">
            {labels.filter}
          </button>
        </form>
        {access.permissions.approvalCreate ? (
          <Link
            href={`/${locale}/admin/owner/approvals/new`}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.addApproval}
          </Link>
        ) : null}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.reference}</th>
              <th className="px-4 py-3 text-start">{labels.category}</th>
              <th className="px-4 py-3 text-start">{labels.branch}</th>
              <th className="px-4 py-3 text-start">{labels.requester}</th>
              <th className="px-4 py-3 text-end">{labels.amount}</th>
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
              result.items.map((item) => (
                <tr key={item.id} className="border-t border-ink/5">
                  <td className="px-4 py-3">
                    <Link
                      href={`/${locale}/admin/owner/approvals/${item.id}`}
                      className="font-semibold text-brand underline"
                    >
                      {item.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {locale === 'ar' ? item.category.nameAr : item.category.nameEn}
                  </td>
                  <td className="px-4 py-3">
                    {locale === 'ar' ? item.branch.nameAr : item.branch.nameEn}
                  </td>
                  <td className="px-4 py-3">
                    {locale === 'ar' ? item.requestedByUser.nameAr : item.requestedByUser.nameEn}
                  </td>
                  <td className="px-4 py-3 text-end">
                    {item.amountMinor === null ? '—' : item.amountMinor.toLocaleString(locale)}
                  </td>
                  <td className="px-4 py-3">
                    <OwnerStatusPill status={item.status} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm text-ink/60">
        <span>
          {labels.page} {result.meta.page} {labels.of} {Math.max(1, result.meta.pageCount)}
        </span>
        <div className="flex gap-2">
          {result.meta.page > 1 ? (
            <Link
              href={pageHref(result.meta.page - 1)}
              className="rounded-lg border border-ink/15 px-3 py-1"
            >
              {labels.previous}
            </Link>
          ) : null}
          {result.meta.page < result.meta.pageCount ? (
            <Link
              href={pageHref(result.meta.page + 1)}
              className="rounded-lg border border-ink/15 px-3 py-1"
            >
              {labels.next}
            </Link>
          ) : null}
        </div>
      </div>
    </OwnerShell>
  );
}
